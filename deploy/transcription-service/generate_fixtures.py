#!/usr/bin/env python3
"""
Generates deterministic 48 kHz mono 16-bit PCM WAV speech test fixtures
using macOS speech synthesis voices (en_IN Aman, en_US Samantha, hi_IN Lekha)
covering all required production speech scenarios.
"""

from array import array
import json
import math
from pathlib import Path
import random
import subprocess
import sys
import wave

OUT_DIR = Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/stt-bench")
OUT_DIR.mkdir(parents=True, exist_ok=True)


def synth_48k_mono(voice: str, text: str, out_wav: Path, noise_db: float = 0.0, pause_chunks=None):
    tmp_aiff = out_wav.with_suffix(".aiff")
    subprocess.run(["say", "-v", voice, "-o", str(tmp_aiff), text], check=True)
    # Convert to 48000 Hz, 16-bit little-endian signed mono WAV via afconvert
    subprocess.run(
        ["afconvert", "-f", "WAVE", "-d", "LEI16@16000", "-c", "1", str(tmp_aiff), str(out_wav)],
        check=True,
    )
    tmp_aiff.unlink(missing_ok=True)

    if noise_db < 0:
        with wave.open(str(out_wav), "rb") as wf:
            pcm = array("h")
            pcm.frombytes(wf.readframes(wf.getnframes()))
        mean_sq = sum(s * s for s in pcm) / max(1, len(pcm))
        rms_sig = math.sqrt(mean_sq) + 1e-6
        rms_noise = rms_sig * (10.0 ** (noise_db / 20.0))
        rng = random.Random(42)
        noisy = array(
            "h",
            (
                max(-32768, min(32767, int(round(s + rng.gauss(0.0, rms_noise)))))
                for s in pcm
            ),
        )
        with wave.open(str(out_wav), "wb") as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)
            wf.setframerate(16000)
            wf.writeframes(noisy.tobytes())


def synth_paused(voice: str, parts: list[str], pause_sec: float, out_wav: Path):
    merged = array("h")
    silence = array("h", [0]) * int(16000 * pause_sec)
    for idx, part in enumerate(parts):
        tmp = out_wav.with_name(f"{out_wav.stem}_p{idx}.wav")
        synth_48k_mono(voice, part, tmp)
        with wave.open(str(tmp), "rb") as wf:
            part_pcm = array("h")
            part_pcm.frombytes(wf.readframes(wf.getnframes()))
            merged.extend(part_pcm)
        tmp.unlink(missing_ok=True)
        if idx + 1 < len(parts):
            merged.extend(silence)
    with wave.open(str(out_wav), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(16000)
        wf.writeframes(merged.tobytes())


CASES = [
    {
        "id": "01_en_conversation",
        "category": "English-only speech",
        "voice": "Aman",
        "text": "The live caption system is very simple and works directly over the meeting video.",
        "ref": "The live caption system is very simple and works directly over the meeting video.",
        "expected_lang": "en",
        "lang_tag": "auto",
        "file": "01_en_conversation.wav",
    },
    {
        "id": "02_en_us_technical",
        "category": "English technical long sentence",
        "voice": "Samantha",
        "text": "Before deploying the new backend release to production, verify that the WebSocket transcription pipeline handles reconnection cleanly without dropping audio frames.",
        "ref": "Before deploying the new backend release to production, verify that the WebSocket transcription pipeline handles reconnection cleanly without dropping audio frames.",
        "expected_lang": "en",
        "lang_tag": "auto",
        "file": "02_en_us_technical.wav",
    },
    {
        "id": "03_short_response",
        "category": "Short sentence",
        "voice": "Aman",
        "text": "Yes, please go ahead and deploy.",
        "ref": "Yes, please go ahead and deploy.",
        "expected_lang": "en",
        "lang_tag": "auto",
        "file": "03_short_response.wav",
    },
    {
        "id": "04_hindi_only",
        "category": "Hindi-only speech",
        "voice": "Lekha",
        "text": "सभी को नमस्कार, आज हम मीटिंग में लाइव सबटाइटल्स की गुणवत्ता की जांच कर रहे हैं।",
        "ref": "सभी को नमस्कार, आज हम मीटिंग में लाइव सबटाइटल्स की गुणवत्ता की जांच कर रहे हैं।",
        "expected_lang": "hi",
        "lang_tag": "auto",
        "file": "04_hindi_only.wav",
    },
    {
        "id": "05_hinglish_code_switch",
        "category": "Hindi + English technical terms",
        "voice": "Lekha",
        "text": "Actually, मुझे ये feature production में implement करना है और server deploy करना है।",
        "ref": "Actually, मुझे ये feature production में implement करना है और server deploy करना है।",
        "expected_lang": "hi",
        "lang_tag": "auto",
        "file": "05_hinglish_code_switch.wav",
    },
    {
        "id": "06_punjabi_pinned",
        "category": "Punjabi + English technical terms (romanized phonetic)",
        "voice": "Aman",
        "text": "Sat sri akal, aaj assi production server te live caption feature test kar rahe haan.",
        "ref": "Sat sri akal, aaj assi production server te live caption feature test kar rahe haan.",
        "expected_lang": "pa",
        "lang_tag": "pa",
        "file": "06_punjabi_pinned.wav",
    },
    {
        "id": "07_natural_pause",
        "category": "Natural mid-sentence pause (450 ms)",
        "voice": "Samantha",
        "parts": [
            "First we inspect the server logs",
            "and then we restart the container.",
        ],
        "pause_sec": 0.45,
        "ref": "First we inspect the server logs and then we restart the container.",
        "expected_lang": "en",
        "lang_tag": "auto",
        "file": "07_natural_pause.wav",
    },
    {
        "id": "08_noisy_office",
        "category": "Background noise (-18 dB)",
        "voice": "Aman",
        "text": "Can everyone hear me clearly on the production server now?",
        "ref": "Can everyone hear me clearly on the production server now?",
        "noise_db": -18.0,
        "expected_lang": "en",
        "lang_tag": "auto",
        "file": "08_noisy_office.wav",
    },
]

manifest = []
for c in CASES:
    out_wav = OUT_DIR / c["file"]
    if "parts" in c:
        synth_paused(c["voice"], c["parts"], c["pause_sec"], out_wav)
    else:
        synth_48k_mono(c["voice"], c["text"], out_wav, noise_db=c.get("noise_db", 0.0))
    manifest.append({k: v for k, v in c.items() if k not in ("voice", "text", "parts", "pause_sec", "noise_db")})

(OUT_DIR / "manifest.json").write_text(json.dumps(manifest, indent=2, ensure_ascii=False))
print(f"Generated {len(manifest)} 48kHz WAV fixtures in {OUT_DIR}")
