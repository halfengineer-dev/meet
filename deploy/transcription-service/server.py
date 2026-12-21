#!/usr/bin/env python3
"""
Faceonn Streaming Speech-to-Text & Translation Adapter Server

Implements Jitsi Jigasi's exact WhisperWebsocket protocol:
- WebSocket server on WS_PORT (default 8000, paths /ws and /ws/<conn_id>)
- Expects binary frames:
    - 60-byte ASCII header: "<participant_id>|<lang_tag>" zero-padded to 60 bytes
    - Remaining bytes: 48 kHz, 16-bit signed little-endian mono PCM audio
    - 61-byte EOF frame (60-byte header + 1-byte [0]) signals participant disconnect
- Emits JSON text frames:
    {
      "participant_id": "<id>",
      "type": "interim" | "final",
      "text": "<transcript>",
      "variance": <float 0..1>,
      "language": "<iso-code>"
    }
- HTTP server on HTTP_PORT (default 8001):
    - GET  /health
    - POST /translate (smart source-language detection forwarding to LibreTranslate)
"""

import asyncio
from collections import deque
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
import json
import logging
import os
import re
import time
from typing import Dict, Optional, Tuple
import unicodedata

from aiohttp import ClientSession, ClientTimeout, web
from faster_whisper import WhisperModel
import numpy as np
from scipy.signal import resample_poly
from silero_vad import load_silero_vad
import torch
import websockets

logging.basicConfig(
    level=getattr(logging, os.environ.get("LOG_LEVEL", "INFO").upper(), logging.INFO),
    format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
)
logger = logging.getLogger("faceonn-stt")

WS_HOST = os.environ.get("WHISPER_WS_HOST", "0.0.0.0")
WS_PORT = int(os.environ.get("WHISPER_WS_PORT", "8000"))
HTTP_PORT = int(os.environ.get("WHISPER_HTTP_PORT", "8001"))

MODEL_SIZE = os.environ.get("WHISPER_MODEL_SIZE", "small")
INTERIM_MODEL_SIZE = os.environ.get("WHISPER_INTERIM_MODEL_SIZE", "base")
COMPUTE_TYPE = os.environ.get("WHISPER_COMPUTE_TYPE", "int8")
CPU_THREADS = int(os.environ.get("WHISPER_CPU_THREADS", "4"))
NUM_WORKERS = int(os.environ.get("WHISPER_NUM_WORKERS", "1"))

INPUT_SAMPLE_RATE = int(os.environ.get("INPUT_SAMPLE_RATE", "16000"))
TARGET_SAMPLE_RATE = 16000
VAD_WINDOW_SAMPLES = 512  # 32 ms at 16 kHz (required by Silero VAD v5)
VAD_THRESHOLD = float(os.environ.get("VAD_THRESHOLD", "0.30"))
PRE_ROLL_FRAMES = int(os.environ.get("PRE_ROLL_FRAMES", "15"))  # ~480 ms
PAUSE_END_MS = int(os.environ.get("PAUSE_END_MS", "600"))
INTERIM_INTERVAL_MS = int(os.environ.get("INTERIM_INTERVAL_MS", "1400"))
MAX_UTTERANCE_MS = int(os.environ.get("MAX_UTTERANCE_MS", "14000"))
MIN_SPEECH_MS = int(os.environ.get("MIN_SPEECH_MS", "240"))
FINAL_BEAM_SIZE = int(os.environ.get("WHISPER_FINAL_BEAM_SIZE", "1"))

LIBRETRANSLATE_URL = os.environ.get("LIBRETRANSLATE_URL", "http://libretranslate:5000/translate")
DEFAULT_HINT_PROMPT = os.environ.get(
    "WHISPER_INITIAL_PROMPT",
    "Hello, आज हम meeting में server, production, deploy, feature और live captions test कर रहे हैं।",
)

HEADER_BYTES = 60
HALLUCINATION_EXACT = {
    "thank you",
    "thank you.",
    "thanks for watching",
    "thanks for watching.",
    "you",
    ".",
    "...",
    "bye.",
}

DEVANAGARI_RE = re.compile(r"[\u0900-\u097F]")
GURMUKHI_RE = re.compile(r"[\u0A00-\u0A7F]")
ARABIC_RE = re.compile(r"[\u0600-\u06FF]")
CYRILLIC_RE = re.compile(r"[\u0400-\u04FF]")
JAPANESE_RE = re.compile(r"[\u3040-\u30FF\u4E00-\u9FFF]")


def normalize_lang_tag(raw_tag: str) -> Optional[str]:
    """Maps Jitsi BCP-47 tags (or 'auto') to Whisper ISO-639-1 codes, or None for auto-detect."""
    tag = (raw_tag or "").strip().lower()
    if not tag or tag in ("auto", "auto-detect", "detect", "default", "und"):
        return None
    primary = tag.replace("_", "-").split("-")[0]
    return primary if len(primary) in (2, 3) and primary.isalpha() else None


def clean_transcript_text(text: str) -> str:
    """Collapses whitespace and rejects common low-energy Whisper hallucination artifacts."""
    cleaned = " ".join((text or "").split()).strip()
    if not cleaned:
        return ""
    if cleaned.lower() in HALLUCINATION_EXACT:
        return ""
    if all(unicodedata.category(ch).startswith("P") or ch.isspace() for ch in cleaned):
        return ""
    return cleaned


def detect_text_script_lang(text: str) -> Optional[str]:
    """Detects obvious non-Latin scripts so LibreTranslate does not receive wrong source='en'."""
    if DEVANAGARI_RE.search(text):
        return "hi"
    if GURMUKHI_RE.search(text):
        return "pa"
    if ARABIC_RE.search(text):
        return "ar"
    if CYRILLIC_RE.search(text):
        return "ru"
    if JAPANESE_RE.search(text):
        return "ja"
    return None


@dataclass
class ParticipantSession:
    """Isolated audio, VAD, language hysteresis, and transcript state for one speaker."""

    participant_id: str
    lang_mode: Optional[str] = None  # None => auto-detect
    resample_tail: bytes = b""
    vad_pending_16k: np.ndarray = field(default_factory=lambda: np.zeros(0, dtype=np.float32))
    pre_roll: deque = field(default_factory=lambda: deque(maxlen=PRE_ROLL_FRAMES))
    utterance_chunks: list = field(default_factory=list)
    utterance_samples: int = 0
    voiced_samples: int = 0
    trailing_silence_ms: float = 0.0
    in_speech: bool = False
    last_interim_ms: float = 0.0
    last_interim_text: str = ""
    detected_lang: str = "en"
    lang_streak_code: str = "en"
    lang_streak_count: int = 0
    utterance_seq: int = 0
    frames_received: int = 0
    vad_model: object = field(default_factory=lambda: load_silero_vad(onnx=True))
    emit_lock: asyncio.Lock = field(default_factory=asyncio.Lock)
    interim_inflight: bool = False


class FaceonnSttEngine:
    """Thread-safe Whisper + per-participant Silero VAD inference engine."""

    def __init__(self) -> None:
        logger.info(
            "Loading WhisperModel final=%s interim=%s compute_type=%s cpu_threads=%d workers=%d",
            MODEL_SIZE,
            INTERIM_MODEL_SIZE or MODEL_SIZE,
            COMPUTE_TYPE,
            CPU_THREADS,
            NUM_WORKERS,
        )
        self.model = WhisperModel(
            MODEL_SIZE,
            device="cpu",
            compute_type=COMPUTE_TYPE,
            cpu_threads=CPU_THREADS,
            num_workers=NUM_WORKERS,
        )
        if INTERIM_MODEL_SIZE and INTERIM_MODEL_SIZE != MODEL_SIZE:
            self.interim_model = WhisperModel(
                INTERIM_MODEL_SIZE,
                device="cpu",
                compute_type=COMPUTE_TYPE,
                cpu_threads=CPU_THREADS,
                num_workers=NUM_WORKERS,
            )
        else:
            self.interim_model = self.model
        # Warm up ONNX model cache
        load_silero_vad(onnx=True)
        self.executor = ThreadPoolExecutor(max_workers=max(1, NUM_WORKERS))
        self.last_speaker_langs: Dict[str, str] = {}
        self.final_pending = 0
        logger.info("Whisper + Silero VAD models loaded and ready")

    @staticmethod
    def pcm_bytes_to_16k(pcm_bytes: bytes, prev_tail: bytes, input_sample_rate: int = INPUT_SAMPLE_RATE) -> Tuple[np.ndarray, bytes]:
        """Converts 16-bit LE mono PCM (16 kHz native Jigasi Whisper or 48 kHz) into 16 kHz float32."""
        buf = prev_tail + pcm_bytes
        decim = max(1, input_sample_rate // TARGET_SAMPLE_RATE)
        frame_bytes = 2 * decim
        aligned_bytes = (len(buf) // frame_bytes) * frame_bytes
        if aligned_bytes == 0:
            return np.zeros(0, dtype=np.float32), buf
        tail = buf[aligned_bytes:]
        pcm_int16 = np.frombuffer(buf[:aligned_bytes], dtype="<i2")
        audio = pcm_int16.astype(np.float32) / 32768.0
        if decim > 1:
            audio = resample_poly(audio, up=1, down=decim).astype(np.float32)
        return np.clip(audio, -1.0, 1.0), tail

    @staticmethod
    def decimate_48k_to_16k(pcm48_bytes: bytes, prev_tail: bytes) -> Tuple[np.ndarray, bytes]:
        """Backward-compatible wrapper for 48 kHz -> 16 kHz polyphase decimation."""
        return FaceonnSttEngine.pcm_bytes_to_16k(pcm48_bytes, prev_tail, input_sample_rate=48000)

    @staticmethod
    def run_vad_frame(frame_16k: np.ndarray, session: ParticipantSession) -> float:
        """Runs isolated Silero VAD on a 512-sample (32 ms) 16 kHz window."""
        tensor = torch.from_numpy(frame_16k).unsqueeze(0)
        return float(session.vad_model(tensor, TARGET_SAMPLE_RATE).item())

    def transcribe_sync(
        self,
        audio_16k: np.ndarray,
        explicit_lang: Optional[str],
        session_detected_lang: str,
        is_final: bool,
    ) -> Tuple[str, float, str, float]:
        """Runs faster-whisper inference synchronously inside worker thread."""
        t0 = time.monotonic()
        rms = float(np.sqrt(np.mean(np.square(audio_16k)))) if len(audio_16k) else 0.0
        if rms < 0.0012:
            return "", 0.0, session_detected_lang, 0.0

        beam_size = FINAL_BEAM_SIZE if is_final else 1
        active_model = self.model if is_final else self.interim_model
        # Select script-safe prompt: bilingual EN/HI technical glossary preserves both Hindi script
        # and English technical words in code-switching without triggering English translation.
        if explicit_lang == "en":
            prompt = "Natural conversation mentioning live captions, server, production, deploy, feature, meeting, WebSocket, API."
        elif explicit_lang == "pa":
            prompt = "Sat Sri Akal, aaj assi meeting vich server, production, deploy, live caption feature test kar rahe haan."
        else:
            prompt = DEFAULT_HINT_PROMPT or None
        segments, info = active_model.transcribe(
            audio_16k,
            language=explicit_lang,
            task="transcribe",
            beam_size=beam_size,
            best_of=1,
            temperature=0.0,
            vad_filter=False,
            condition_on_previous_text=False,
            compression_ratio_threshold=2.0,
            log_prob_threshold=-0.9,
            no_speech_threshold=0.6,
            repetition_penalty=1.15,
            no_repeat_ngram_size=3,
            initial_prompt=prompt,
            without_timestamps=True,
            word_timestamps=False,
        )

        texts = []
        avg_logprobs = []
        no_speech_probs = []
        for seg in segments:
            seg_text = (seg.text or "").strip()
            if seg_text:
                texts.append(seg_text)
            avg_logprobs.append(float(getattr(seg, "avg_logprob", -0.5)))
            no_speech_probs.append(float(getattr(seg, "no_speech_prob", 0.0)))

        raw_text = clean_transcript_text(" ".join(texts))
        detected_lang = explicit_lang or getattr(info, "language", session_detected_lang) or session_detected_lang
        elapsed = time.monotonic() - t0
        if not raw_text:
            return "", 0.0, detected_lang, elapsed

        mean_no_speech = sum(no_speech_probs) / len(no_speech_probs) if no_speech_probs else 0.0
        if mean_no_speech > 0.78 and rms < 0.01:
            return "", 0.0, detected_lang, elapsed

        mean_logprob = sum(avg_logprobs) / len(avg_logprobs) if avg_logprobs else -0.5
        confidence = float(np.clip(1.0 + mean_logprob * 0.45, 0.4, 0.99)) if is_final else 0.75
        lang_prob = float(getattr(info, "language_probability", 0.0) or 0.0)
        if lang_prob < 0.55 and not explicit_lang:
            detected_lang = session_detected_lang
        return raw_text, confidence, detected_lang, elapsed


engine: Optional[FaceonnSttEngine] = None


def parse_header(header_bytes: bytes) -> Tuple[str, Optional[str]]:
    """Parses Jigasi's 60-byte ASCII '<participant_id>|<lang_tag>' null-padded header."""
    raw = header_bytes.split(b"\x00", 1)[0].decode("utf-8", errors="replace").strip()
    if "|" in raw:
        participant_id, raw_lang = raw.split("|", 1)
    else:
        participant_id, raw_lang = raw, ""
    participant_id = participant_id.strip() or "unknown"
    explicit_auto_only = os.environ.get("EXPLICIT_AUTO_ONLY", "0") == "1"
    if not explicit_auto_only and raw_lang.strip().lower() in ("", "en-us", "auto"):
        return participant_id, None
    return participant_id, normalize_lang_tag(raw_lang)


async def emit_utterance(
    websocket,
    session: ParticipantSession,
    audio_16k: np.ndarray,
    expected_seq: int,
    is_final: bool,
) -> None:
    """Runs Whisper inference and emits JSON only if the utterance sequence is still current."""
    assert engine is not None
    if is_final:
        engine.final_pending += 1
    try:
        # Yield CPU immediately to pending finals and stale utterances
        if not is_final and (expected_seq != session.utterance_seq or engine.final_pending > 0):
            return

        loop = asyncio.get_running_loop()
        text, variance, detected_lang, elapsed = await loop.run_in_executor(
            engine.executor,
            engine.transcribe_sync,
            audio_16k,
            session.lang_mode,
            session.detected_lang,
            is_final,
        )
        if not text:
            return

        async with session.emit_lock:
            # Drop stale interim results if utterance already finalized during inference
            if not is_final and expected_seq != session.utterance_seq:
                return

            if detected_lang == session.lang_streak_code:
                session.lang_streak_count += 1
            else:
                session.lang_streak_code = detected_lang
                session.lang_streak_count = 1
            if session.lang_mode:
                session.detected_lang = session.lang_mode
            elif session.lang_streak_count >= 2 or is_final:
                session.detected_lang = detected_lang

            engine.last_speaker_langs[session.participant_id] = session.detected_lang

            if not is_final:
                if text == session.last_interim_text:
                    return
                session.last_interim_text = text

            payload = {
                "participant_id": session.participant_id,
                "type": "final" if is_final else "interim",
                "text": text,
                "variance": round(variance, 3),
                "language": session.detected_lang,
            }
            await websocket.send(json.dumps(payload, ensure_ascii=False))
            log_fn = logger.info if is_final else logger.debug
            log_fn(
                "[%s] %s (%s, %.2fs audio in %.2fs): %s",
                session.participant_id,
                payload["type"],
                session.detected_lang,
                len(audio_16k) / TARGET_SAMPLE_RATE,
                elapsed,
                text,
            )
    except websockets.ConnectionClosed:
        logger.debug("Client closed socket before %s for %s could be sent", "final" if is_final else "interim", session.participant_id)
    except Exception as exc:
        logger.exception("Error during transcription for %s: %s", session.participant_id, exc)
    finally:
        if is_final:
            engine.final_pending = max(0, engine.final_pending - 1)
        else:
            session.interim_inflight = False


def snapshot_and_reset_final(session: ParticipantSession) -> Optional[Tuple[np.ndarray, int]]:
    """Extracts utterance buffer for final inference and resets speaker state atomically."""
    if not session.utterance_chunks:
        return None
    audio_16k = np.concatenate(session.utterance_chunks)
    voiced_ms = (session.voiced_samples / TARGET_SAMPLE_RATE) * 1000.0
    seq = session.utterance_seq
    session.utterance_seq += 1
    session.utterance_chunks.clear()
    session.utterance_samples = 0
    session.voiced_samples = 0
    session.trailing_silence_ms = 0.0
    session.in_speech = False
    session.last_interim_text = ""
    session.last_interim_ms = 0.0
    if voiced_ms < MIN_SPEECH_MS:
        return None
    return audio_16k, seq


async def handle_ws(websocket) -> None:
    """Handles a Jigasi WhisperWebsocket connection multiplexing participants."""
    assert engine is not None
    sessions: Dict[str, ParticipantSession] = {}
    req_path = getattr(getattr(websocket, "request", None), "path", "/ws")
    logger.info("Jigasi WS client connected from %s path=%s", websocket.remote_address, req_path)
    frame_ms = (VAD_WINDOW_SAMPLES / TARGET_SAMPLE_RATE) * 1000.0

    try:
        async for message in websocket:
            if isinstance(message, str):
                continue
            if len(message) < HEADER_BYTES:
                continue

            header = message[:HEADER_BYTES]
            pcm_bytes = message[HEADER_BYTES:]
            participant_id, lang_mode = parse_header(header)

            session = sessions.get(participant_id)
            if session is None:
                session = ParticipantSession(participant_id=participant_id, lang_mode=lang_mode)
                sessions[participant_id] = session
                logger.info("Started participant STT session: %s (lang=%s)", participant_id, lang_mode or "auto")
            elif session.lang_mode != lang_mode:
                session.lang_mode = lang_mode

            if len(pcm_bytes) <= 2:
                logger.info("EOF received for participant %s, flushing utterance", participant_id)
                snap = snapshot_and_reset_final(session)
                if snap is not None:
                    audio_16k, seq = snap
                    await emit_utterance(websocket, session, audio_16k, seq, is_final=True)
                sessions.pop(participant_id, None)
                continue

            audio_16k, session.resample_tail = engine.pcm_bytes_to_16k(pcm_bytes, session.resample_tail, INPUT_SAMPLE_RATE)
            if len(audio_16k) == 0:
                continue
            session.frames_received += 1
            if session.frames_received in (1, 25):
                frame_rms = float(np.sqrt(np.mean(np.square(audio_16k))))
                logger.info(
                    "[%s] Audio telemetry frame=%d pcm_bytes=%d samples_16k=%d rms=%.5f",
                    participant_id,
                    session.frames_received,
                    len(pcm_bytes),
                    len(audio_16k),
                    frame_rms,
                )

            session.vad_pending_16k = np.concatenate([session.vad_pending_16k, audio_16k])
            while len(session.vad_pending_16k) >= VAD_WINDOW_SAMPLES:
                window = session.vad_pending_16k[:VAD_WINDOW_SAMPLES]
                session.vad_pending_16k = session.vad_pending_16k[VAD_WINDOW_SAMPLES:]
                speech_prob = engine.run_vad_frame(window, session)
                is_speech = speech_prob >= VAD_THRESHOLD

                if not session.in_speech:
                    session.pre_roll.append(window)
                    if is_speech:
                        session.in_speech = True
                        session.utterance_chunks.extend(list(session.pre_roll))
                        session.utterance_samples = sum(len(c) for c in session.utterance_chunks)
                        session.voiced_samples = VAD_WINDOW_SAMPLES
                        session.trailing_silence_ms = 0.0
                        session.last_interim_ms = 0.0
                else:
                    session.utterance_chunks.append(window)
                    session.utterance_samples += len(window)
                    if is_speech:
                        session.voiced_samples += len(window)
                        session.trailing_silence_ms = 0.0
                    else:
                        session.trailing_silence_ms += frame_ms

                    utterance_ms = (session.utterance_samples / TARGET_SAMPLE_RATE) * 1000.0
                    if session.trailing_silence_ms >= PAUSE_END_MS or utterance_ms >= MAX_UTTERANCE_MS:
                        snap = snapshot_and_reset_final(session)
                        if snap is not None:
                            utt_audio, seq = snap
                            asyncio.create_task(emit_utterance(websocket, session, utt_audio, seq, is_final=True))
                    elif (
                        not session.interim_inflight
                        and (utterance_ms - session.last_interim_ms) >= INTERIM_INTERVAL_MS
                        and utterance_ms >= 900
                    ):
                        session.last_interim_ms = utterance_ms
                        session.interim_inflight = True
                        utt_audio = np.concatenate(session.utterance_chunks)
                        asyncio.create_task(
                            emit_utterance(websocket, session, utt_audio, session.utterance_seq, is_final=False)
                        )

    except websockets.ConnectionClosed:
        logger.info("Jigasi WS client disconnected: %s", websocket.remote_address)
    finally:
        sessions.clear()


async def handle_health(_request: web.Request) -> web.Response:
    return web.json_response({"status": "ok", "model": MODEL_SIZE, "compute_type": COMPUTE_TYPE})


async def handle_translate(request: web.Request) -> web.Response:
    """
    Proxy adapter for Jigasi LibreTranslate calls.
    Fixes Jigasi sending source='en' when Whisper detected Hindi/Punjabi/etc.
    """
    try:
        body = await request.json()
    except Exception:
        return web.json_response({"error": "Invalid JSON"}, status=400)

    q = (body.get("q") or "").strip()
    source = (body.get("source") or "auto").strip().lower()
    target = (body.get("target") or "").strip().lower()
    if not q or not target:
        return web.json_response({"translatedText": ""})

    script_lang = detect_text_script_lang(q)
    if script_lang and source != script_lang:
        source = script_lang

    if source == target:
        return web.json_response({"translatedText": q})

    if target == "pa":
        return web.json_response({"translatedText": q})
    if source == "pa":
        source = "hi"

    payload = {
        "q": q,
        "source": source or "auto",
        "target": target,
        "format": body.get("format", "text"),
        "api_key": body.get("api_key", ""),
    }

    timeout = ClientTimeout(total=8)
    async with ClientSession(timeout=timeout) as http:
        async with http.post(LIBRETRANSLATE_URL, json=payload) as resp:
            raw = await resp.text()
            return web.Response(text=raw, status=resp.status, content_type="application/json")


async def main() -> None:
    global engine
    engine = FaceonnSttEngine()

    app = web.Application()
    app.router.add_get("/health", handle_health)
    app.router.add_post("/translate", handle_translate)
    runner = web.AppRunner(app)
    await runner.setup()
    site = web.TCPSite(runner, WS_HOST, HTTP_PORT)
    await site.start()
    logger.info("HTTP health/translation adapter listening on %s:%d", WS_HOST, HTTP_PORT)

    async with websockets.serve(handle_ws, WS_HOST, WS_PORT, max_size=8 * 1024 * 1024):
        logger.info("Whisper WebSocket server listening on ws://%s:%d/ws", WS_HOST, WS_PORT)
        await asyncio.Future()


if __name__ == "__main__":
    asyncio.run(main())
