#!/usr/bin/env python3
"""
Unit tests for Faceonn STT & Translation adapter server helpers.
Runs inside the transcription-service environment (or with dependencies installed).
"""

import asyncio
import numpy as np
import unittest

from server import (
    HEADER_BYTES,
    INPUT_SAMPLE_RATE,
    TARGET_SAMPLE_RATE,
    FaceonnSttEngine,
    ParticipantSession,
    clean_transcript_text,
    detect_text_script_lang,
    normalize_lang_tag,
    parse_header,
    snapshot_and_reset_final,
)


class TestHeaderAndLangParsing(unittest.TestCase):
    def test_parse_header_auto_for_default_or_empty(self):
        hdr_default = b"alice@faceonn.com|en-US".ljust(HEADER_BYTES, b"\x00")
        pid, lang = parse_header(hdr_default)
        self.assertEqual(pid, "alice@faceonn.com")
        self.assertIsNone(lang)

        hdr_auto = b"bob-123|auto".ljust(HEADER_BYTES, b"\x00")
        pid, lang = parse_header(hdr_auto)
        self.assertEqual(pid, "bob-123")
        self.assertIsNone(lang)

    def test_parse_header_explicit_language(self):
        for tag, expected in [("hi-IN", "hi"), ("pa-IN", "pa"), ("en-GB", "en"), ("fr", "fr")]:
            hdr = f"user1|{tag}".encode("utf-8").ljust(HEADER_BYTES, b"\x00")
            pid, lang = parse_header(hdr)
            self.assertEqual(pid, "user1")
            self.assertEqual(lang, expected)

    def test_normalize_lang_tag(self):
        self.assertIsNone(normalize_lang_tag("auto"))
        self.assertIsNone(normalize_lang_tag("und"))
        self.assertEqual(normalize_lang_tag("hi_IN"), "hi")
        self.assertEqual(normalize_lang_tag("pa"), "pa")


class TestTextAndScriptHelpers(unittest.TestCase):
    def test_clean_transcript_text_filters_hallucinations(self):
        self.assertEqual(clean_transcript_text("  thank   you. "), "")
        self.assertEqual(clean_transcript_text("..."), "")
        self.assertEqual(clean_transcript_text("  Hello   world  "), "Hello world")

    def test_detect_text_script_lang(self):
        self.assertEqual(detect_text_script_lang("आज हम मीटिंग में हैं"), "hi")
        self.assertEqual(detect_text_script_lang("ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ"), "pa")
        self.assertEqual(detect_text_script_lang("Hello world"), None)


class TestAudioDecimationAndSessionReset(unittest.TestCase):
    def test_pcm_16k_direct_and_odd_byte_tail(self):
        t = np.arange(TARGET_SAMPLE_RATE, dtype=np.float32) / TARGET_SAMPLE_RATE
        sine = (np.sin(2 * np.pi * 440.0 * t) * 16000.0).astype("<i2").tobytes()
        out1, tail1 = FaceonnSttEngine.pcm_bytes_to_16k(sine[:501], b"", input_sample_rate=16000)
        out2, tail2 = FaceonnSttEngine.pcm_bytes_to_16k(sine[501:], tail1, input_sample_rate=16000)
        self.assertEqual(len(tail2), 0)
        self.assertEqual(len(out1) + len(out2), TARGET_SAMPLE_RATE)

    def test_decimate_48k_to_16k_ratio_and_tail_continuity(self):
        # 1 second of 48 kHz sine wave at 440 Hz -> should yield 16000 samples at 16 kHz
        t = np.arange(48000, dtype=np.float32) / 48000
        sine = (np.sin(2 * np.pi * 440.0 * t) * 16000.0).astype("<i2").tobytes()

        # Feed unaligned slice first to exercise tail buffering
        chunk1 = sine[:1001]  # not divisible by 6 bytes
        chunk2 = sine[1001:]

        out1, tail1 = FaceonnSttEngine.decimate_48k_to_16k(chunk1, b"")
        out2, tail2 = FaceonnSttEngine.decimate_48k_to_16k(chunk2, tail1)

        self.assertEqual(len(tail2), 0)
        self.assertEqual(len(out1) + len(out2), TARGET_SAMPLE_RATE)
        combined = np.concatenate([out1, out2])
        self.assertLessEqual(float(np.max(np.abs(combined))), 1.0)
        self.assertGreater(float(np.sqrt(np.mean(combined ** 2))), 0.2)

    def test_snapshot_and_reset_final(self):
        session = ParticipantSession(participant_id="speaker-a", vad_model=object())
        session.utterance_chunks.append(np.ones(8000, dtype=np.float32) * 0.1)
        session.utterance_samples = 8000
        session.voiced_samples = 6000
        session.in_speech = True
        session.last_interim_text = "hello"

        snap = snapshot_and_reset_final(session)
        self.assertIsNotNone(snap)
        audio, seq = snap
        self.assertEqual(len(audio), 8000)
        self.assertEqual(seq, 0)
        self.assertEqual(session.utterance_seq, 1)
        self.assertFalse(session.in_speech)
        self.assertEqual(session.last_interim_text, "")
        self.assertEqual(session.utterance_samples, 0)

    def test_snapshot_ignores_short_blips(self):
        session = ParticipantSession(participant_id="speaker-b", vad_model=object())
        session.utterance_chunks.append(np.ones(1600, dtype=np.float32) * 0.1)
        session.utterance_samples = 1600
        session.voiced_samples = 1600  # 100 ms < MIN_SPEECH_MS (280 ms)
        snap = snapshot_and_reset_final(session)
        self.assertIsNone(snap)
        self.assertEqual(session.utterance_seq, 1)


if __name__ == "__main__":
    unittest.main()
