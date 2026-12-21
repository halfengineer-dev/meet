#!/usr/bin/env python3
"""
Reproducible Speech-to-Text Benchmark & Protocol Regression Suite
Measures WER, CER, language detection accuracy, time-to-first-interim,
time-to-final, duplicate rate, and missing sentence rate against real 48 kHz
mono 16-bit PCM speech fixtures over WebSocket.
"""

import asyncio
import json
import os
from pathlib import Path
import time
import wave

import numpy as np
import websockets

HEADER_BYTES = 60


def normalize_words(text: str) -> list[str]:
    cleaned = "".join(ch.lower() if (ch.isalnum() or ch.isspace()) else " " for ch in text)
    return [w for w in cleaned.split() if w]


def levenshtein(seq_a, seq_b) -> int:
    n, m = len(seq_a), len(seq_b)
    dp = list(range(m + 1))
    for i in range(1, n + 1):
        prev, dp[0] = dp[0], i
        for j in range(1, m + 1):
            cur = dp[j]
            cost = 0 if seq_a[i - 1] == seq_b[j - 1] else 1
            dp[j] = min(dp[j] + 1, dp[j - 1] + 1, prev + cost)
            prev = cur
    return dp[m]


def compute_wer(ref: str, hyp: str) -> float:
    r = normalize_words(ref)
    h = normalize_words(hyp)
    if not r:
        return 0.0 if not h else 1.0
    return levenshtein(r, h) / len(r)


def compute_cer(ref: str, hyp: str) -> float:
    r = "".join(ref.lower().split())
    h = "".join(hyp.lower().split())
    if not r:
        return 0.0 if not h else 1.0
    return levenshtein(list(r), list(h)) / len(r)


def read_wav_pcm(path: Path) -> tuple[bytes, int]:
    with wave.open(str(path), "rb") as wf:
        assert wf.getnchannels() == 1, f"{path}: expected mono"
        assert wf.getsampwidth() == 2, f"{path}: expected 16-bit PCM"
        return wf.readframes(wf.getnframes()), wf.getframerate()


async def stream_whisper(ws_url: str, wav_bytes: bytes, sample_rate: int, participant_id: str, lang_tag: str, pace: bool = True):
    header = f"{participant_id}|{lang_tag}".encode("utf-8")[:HEADER_BYTES].ljust(HEADER_BYTES, b"\x00")
    chunk_bytes = sample_rate * 2 // 5  # 200 ms chunks
    interims = []
    finals = []
    t_start = time.monotonic()
    first_interim_s = None
    first_final_s = None
    eos_t = None
    last_msg_t = t_start
    done_event = asyncio.Event()

    async with websockets.connect(ws_url, max_size=8 * 1024 * 1024) as ws:
        async def reader():
            nonlocal first_interim_s, first_final_s, last_msg_t
            try:
                async for raw in ws:
                    msg = json.loads(raw)
                    now = time.monotonic()
                    last_msg_t = now
                    dt = now - t_start
                    if msg.get("type") == "interim":
                        if first_interim_s is None:
                            first_interim_s = dt
                        interims.append(msg)
                    elif msg.get("type") == "final":
                        if first_final_s is None:
                            first_final_s = dt
                        finals.append(msg)
                        if eos_t is not None:
                            done_event.set()
            except websockets.ConnectionClosed:
                pass

        read_task = asyncio.create_task(reader())
        for off in range(0, len(wav_bytes), chunk_bytes):
            await ws.send(header + wav_bytes[off : off + chunk_bytes])
            if pace:
                await asyncio.sleep(0.20)  # real-time 1x Jitsi cadence

        eos_t = time.monotonic()
        # Send 1.0s silence + Jigasi EOF frame to guarantee final flush
        silence = b"\x00" * (sample_rate * 2)
        for off in range(0, len(silence), chunk_bytes):
            await ws.send(header + silence[off : off + chunk_bytes])
            if pace:
                await asyncio.sleep(0.10)
        await ws.send(header + b"\x00")

        # Wait up to 14s for final inference task(s) to finish emitting
        deadline = time.monotonic() + 14.0
        while time.monotonic() < deadline:
            if finals and (time.monotonic() - last_msg_t) >= 0.8:
                break
            await asyncio.sleep(0.15)
        read_task.cancel()
        try:
            await read_task
        except asyncio.CancelledError:
            pass

    full_hyp = " ".join(m.get("text", "").strip() for m in finals if m.get("text"))
    detected_langs = [m.get("language") for m in finals if m.get("language")]
    final_texts = [m.get("text", "").strip() for m in finals if m.get("text")]
    dup_count = sum(1 for i in range(1, len(final_texts)) if final_texts[i].lower() == final_texts[i - 1].lower())
    post_eos_final_s = (t_start + first_final_s - eos_t) if (first_final_s is not None and eos_t is not None) else None
    return {
        "hyp": full_hyp,
        "interims": len(interims),
        "finals": len(finals),
        "detected_lang": detected_langs[-1] if detected_langs else None,
        "first_interim_s": first_interim_s,
        "first_final_s": first_final_s,
        "post_eos_final_s": post_eos_final_s,
        "duplicates": dup_count,
    }


async def stream_vosk(ws_url: str, wav_bytes: bytes):
    chunk_bytes = 48000 * 2 // 5
    finals = []
    t_start = time.monotonic()
    first_final_s = None
    async with websockets.connect(ws_url) as ws:
        await ws.send(json.dumps({"config": {"sample_rate": 48000.0}}))
        for off in range(0, len(wav_bytes), chunk_bytes):
            await ws.send(wav_bytes[off : off + chunk_bytes])
            res = json.loads(await ws.recv())
            if res.get("text"):
                if first_final_s is None:
                    first_final_s = time.monotonic() - t_start
                finals.append(res["text"])
        await ws.send('{"eof" : 1}')
        res = json.loads(await ws.recv())
        if res.get("text"):
            finals.append(res["text"])
    return {
        "hyp": " ".join(finals).strip(),
        "finals": len(finals),
        "first_final_s": first_final_s,
    }


async def verify_multi_speaker_reconnect(ws_url: str, pcm_a1: bytes, pcm_b: bytes, pcm_a2: bytes, sample_rate: int):
    """Verifies speaker isolation, EOF disconnect flush, and participant reconnect over 1 WS."""
    hdr_a = b"speaker-alpha|auto".ljust(HEADER_BYTES, b"\x00")
    hdr_b = b"speaker-beta|auto".ljust(HEADER_BYTES, b"\x00")
    chunk_bytes = sample_rate * 2 // 5
    silence = b"\x00" * (sample_rate * 2)
    by_speaker = {"speaker-alpha": [], "speaker-beta": []}

    async with websockets.connect(ws_url, max_size=8 * 1024 * 1024) as ws:
        async def reader():
            try:
                async for raw in ws:
                    msg = json.loads(raw)
                    if msg.get("type") == "final" and msg.get("text"):
                        by_speaker.setdefault(msg["participant_id"], []).append(msg["text"])
            except websockets.ConnectionClosed:
                pass

        read_task = asyncio.create_task(reader())
        # Turn 1: Alpha speaks, then disconnects via 61-byte EOF without trailing silence
        for off in range(0, len(pcm_a1), chunk_bytes):
            await ws.send(hdr_a + pcm_a1[off : off + chunk_bytes])
        await ws.send(hdr_a + b"\x00")

        # Turn 2: Beta speaks on the same connection
        for off in range(0, len(pcm_b), chunk_bytes):
            await ws.send(hdr_b + pcm_b[off : off + chunk_bytes])
        await ws.send(hdr_b + silence)
        await ws.send(hdr_b + b"\x00")

        # Turn 3: Alpha reconnects on the same WS and speaks again
        for off in range(0, len(pcm_a2), chunk_bytes):
            await ws.send(hdr_a + pcm_a2[off : off + chunk_bytes])
        await ws.send(hdr_a + silence)
        await ws.send(hdr_a + b"\x00")

        # Wait until all 3 turns finish emitting finals or timeout
        deadline = time.monotonic() + 20.0
        while time.monotonic() < deadline:
            if len(by_speaker.get("speaker-alpha", [])) >= 2 and len(by_speaker.get("speaker-beta", [])) >= 1:
                await asyncio.sleep(0.5)
                break
            await asyncio.sleep(0.2)
        read_task.cancel()
        try:
            await read_task
        except asyncio.CancelledError:
            pass

    return by_speaker


async def main():
    manifest_path = Path(os.environ.get("BENCH_MANIFEST", "/bench/manifest.json"))
    whisper_url = os.environ.get("WHISPER_URL", "ws://whisper:8000/ws")
    vosk_url = os.environ.get("VOSK_URL", "")

    cases = json.loads(manifest_path.read_text())
    results = []
    missing_sentences = 0

    for case in cases:
        wav_path = manifest_path.parent / case["file"]
        pcm, sr = read_wav_pcm(wav_path)
        w_res = await stream_whisper(
            whisper_url,
            pcm,
            sr,
            participant_id=case.get("participant_id", "speaker1"),
            lang_tag=case.get("lang_tag", "auto"),
        )
        if not w_res["hyp"].strip():
            missing_sentences += 1
        wer = compute_wer(case["ref"], w_res["hyp"])
        cer = compute_cer(case["ref"], w_res["hyp"])
        row = {
            "id": case["id"],
            "category": case["category"],
            "expected_lang": case.get("expected_lang"),
            "ref": case["ref"],
            "whisper_hyp": w_res["hyp"],
            "whisper_wer": round(wer, 3),
            "whisper_cer": round(cer, 3),
            "whisper_lang": w_res["detected_lang"],
            "first_interim_s": round(w_res["first_interim_s"], 2) if w_res["first_interim_s"] else None,
            "post_eos_final_s": round(w_res["post_eos_final_s"], 2) if w_res["post_eos_final_s"] else None,
            "interims": w_res["interims"],
            "finals": w_res["finals"],
            "duplicates": w_res["duplicates"],
        }
        if vosk_url:
            try:
                v_res = await stream_vosk(vosk_url, pcm)
                row["vosk_hyp"] = v_res["hyp"]
                row["vosk_wer"] = round(compute_wer(case["ref"], v_res["hyp"]), 3)
                row["vosk_cer"] = round(compute_cer(case["ref"], v_res["hyp"]), 3)
            except Exception as exc:
                row["vosk_error"] = str(exc)
        results.append(row)

    pcm_a1, sr_a1 = read_wav_pcm(manifest_path.parent / cases[0]["file"])
    pcm_b, _ = read_wav_pcm(manifest_path.parent / cases[2]["file"])
    pcm_a2, _ = read_wav_pcm(manifest_path.parent / cases[-1]["file"])
    multi_res = await verify_multi_speaker_reconnect(whisper_url, pcm_a1, pcm_b, pcm_a2, sr_a1)

    print(
        json.dumps(
            {
                "cases": results,
                "missing_sentences": missing_sentences,
                "multi_speaker_reconnect": multi_res,
            },
            indent=2,
            ensure_ascii=False,
        )
    )


if __name__ == "__main__":
    asyncio.run(main())
