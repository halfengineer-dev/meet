# Faceonn — Live Captions Redesign & Transcription Pipeline Report

**Commit Baseline:** `1b25dea1a` → Current Working Tree (`main`)  
**Production Host:** `faceonn.com` (`nyulife`, 4× AMD EPYC 9354P cores, 15 GiB RAM, Podman Compose)

---

## 1. Root Cause Analysis of Poor Transcription & UX Failures

### 1.1 Backend Speech-to-Text Root Causes
1. **Outdated English-Only Acoustic/Language Model (`docker.io/alphacep/kaldi-en:latest`):**
   - Ran a 2021 Kaldi TDNN-F + iVector pipeline trained primarily on clean 16 kHz US call-center English (`Callcenter WER: 29.78%`), consuming **5.52 GB RAM**.
   - **No multilingual or code-switching vocabulary:** Any Hindi, Punjabi, or Indian-accented loanword was force-mapped to nearest-sounding English tokens (e.g., `"सभी को नमस्कार..."` → `"some economists god i hum..."`), yielding **100% WER** on Hindi and **73.3% WER** on Hinglish/Punjabi.
2. **Sample Rate & Framing Mismatch:**
   - Jigasi `VoskWebsocketStreamingSession` streams **48 kHz 16-bit signed LE mono PCM** with `--allow-downsample=true` into a `16 kHz` `mfcc.conf` pipeline and hit NullPointerExceptions when `TranscriptionRequest.getFormat()` was unset during muted flushes.
3. **Aggressive Acoustic Endpointing:**
   - Kaldi `rule1–rule5` finalized segments at `0.5s` / `1.0s` / `2.0s` without speaker-isolated neural VAD, chopping natural pauses into incoherent fragments (`"the transcription"`, `"it's very simple"`, `"meanwhile the"`).
4. **Translation Source Mismatch:**
   - `PREFERRED_LANGUAGE=en-US` caused Jigasi to tag non-English utterances with `source="en"` when calling `LibreTranslateTranslationService`, breaking automated `hi → en` translation.

### 1.2 Frontend Caption Rendering & State Bugs
1. **Sidebar Forced as Primary View:**
   - `DEFAULT_STATE.showSubtitlesOnStage` defaulted to `false` (`react/features/base/settings/reducer.ts`), causing `isCCTabEnabled(state)` (`react/features/subtitles/functions.any.ts`) to divert all incoming transcripts into `ClosedCaptionsTab` chat cards inside the right sidebar instead of over the video.
2. **Stage Overlay Hidden Outside Speaker View:**
   - `<Captions />` was mounted inside `#largeVideoContainer` (`react/features/large-video/components/LargeVideo.web.tsx`), which hides or shifts unexpectedly in Tile/Gallery view and does not anchor across the full `#videospace` container.
3. **Out-of-Order Appending & Short Auto-Clear Timer:**
   - `STORE_SUBTITLE` (`react/features/subtitles/reducer.ts`) appended new items blindly at the end of `subtitlesHistory` regardless of `timestamp`, causing speakers to interleave out of chronological order (`17:37:55` → `17:37:53` → `17:37:56` as seen in the reported screenshot).
   - `REMOVE_AFTER_MS = 3000` (`react/features/subtitles/middleware.ts`) cleared unfinalized interim captions during short speech pauses, causing flickering and lost sentence context.
   - `AbstractLanguageSelectorDialog.tsx` disabled subtitles whenever `"Original"` was chosen.

---

## 2. Previous vs. New Architecture

### 2.1 Previous Architecture
```text
Browser Mic (48 kHz Opus)
  └─▶ JVB ─▶ Jigasi Transcriber (VoskTranscriptionService + WebRTC Silence Filter)
                └─▶ ws://vosk:2700 (alphacep/kaldi-en, 5.52 GB RAM, EN-only)
                      └─▶ XMPP JSON ─▶ Browser (showSubtitlesOnStage=false)
                                          └─▶ Right Sidebar Chat Cards (ClosedCaptionsTab)
```

### 2.2 New Architecture
```text
Browser Mic (48 kHz Opus)
  └─▶ JVB ─▶ Jigasi Transcriber (WhisperTranscriptionService, disableSilenceFilter=true)
                │   └─ 60-byte header "<participant_id>|<lang_tag>" + 48 kHz int16 mono PCM
                ▼
         faceonn-whisper (:8000 WS)
           ├─ Anti-aliased 3:1 polyphase decimation (scipy.signal.resample_poly, 48 kHz → 16 kHz)
           ├─ Per-participant isolated Silero VAD v5 (ONNX, 32 ms frames, 480 ms pre-roll, 600 ms pause end)
           ├─ Interim inference: faster-whisper base (INT8) every 1.4s for fast live updates
           └─ Final inference: faster-whisper small (INT8, beam=1, script-safe prompt) + utterance_seq guard
                │   └─ {"participant_id", "type": "interim"|"final", "text", "variance", "language"}
                ▼
         Jigasi ─┬─ Original transcript ──────────────────────┐
                 └─ Translation request → faceonn-whisper:8001 (/translate)
                                              ├─ Script-based source override (hi/ar/ru/ja)
                                              └─ Proxies to LibreTranslate (:5000)
                                                              │
                                                              ▼
Browser (#videospace)
  ├─ Captions.tsx (YouTube-style overlay over Gallery, Speaker, Screenshare, Fullscreen & Mobile)
  ├─ ClosedCaptionButton.tsx + CaptionSettingsPanel.tsx (On/Off, Spoken Lang, Translate To, Size, Bg, Speaker)
  └─ TranscriptHistoryDialog.tsx (Chronological modal history via mergeSubtitleHistory)
```

---

## 3. Model, Provider, and Dependencies

| Component | Engine / Model | Quantization / Runtime | Resource Usage (Measured) |
|---|---|---|---|
| **Final STT** | OpenAI Whisper `small` via `faster-whisper==1.1.1` + `ctranslate2==4.9.4` | INT8 on CPU (4 threads, AVX-512 VNNI) | Combined container: **998.2 MB RAM** (down from 5,530 MB Vosk) |
| **Interim STT** | OpenAI Whisper `base` via `faster-whisper==1.1.1` | INT8 on CPU | Loaded inside `faceonn-whisper` |
| **Voice Activity Detection** | `silero-vad==5.1.2` (`onnxruntime==1.20.1`) | Per-participant isolated ONNX instance | Negligible (~20 MB) |
| **Translation** | Self-hosted `libretranslate/libretranslate:latest` behind `server.py` `/translate` proxy | CPU (`en,es,fr,de,hi,it,pt,ru,ar,ja`) | 709.3 MB RAM |
| **Paid External APIs** | **None** (100% self-hosted on `nyulife`) | — | \$0 API cost |

---

## 4. Modified & Newly Created Files

### 4.1 New Files
- [deploy/transcription-service/server.py](file:///Users/sourav/Desktop/work/meet/deploy/transcription-service/server.py) — Jigasi `WhisperWebsocket` server (`48kHz -> 16kHz` polyphase resampling, Silero VAD, hybrid `base`/`small` inference, sequence guard, script-aware `/translate` adapter).
- [deploy/transcription-service/Dockerfile](file:///Users/sourav/Desktop/work/meet/deploy/transcription-service/Dockerfile) — Lean CPU PyTorch + `faster-whisper` container definition.
- [deploy/transcription-service/requirements.txt](file:///Users/sourav/Desktop/work/meet/deploy/transcription-service/requirements.txt) — Pinned Python runtime dependencies.
- [deploy/transcription-service/whisper-translation.yml](file:///Users/sourav/Desktop/work/meet/deploy/transcription-service/whisper-translation.yml) — Compose override defining `whisper` + `libretranslate`.
- [deploy/transcription-service/test_server.py](file:///Users/sourav/Desktop/work/meet/deploy/transcription-service/test_server.py) — Python unit tests for header parsing, decimation continuity, hallucination filtering, script detection, and utterance snapshot resets.
- [deploy/transcription-service/generate_fixtures.py](file:///Users/sourav/Desktop/work/meet/deploy/transcription-service/generate_fixtures.py) — Deterministic 48 kHz mono 16-bit PCM WAV speech generator (`Aman`, `Samantha`, `Lekha`).
- [deploy/transcription-service/benchmark.py](file:///Users/sourav/Desktop/work/meet/deploy/transcription-service/benchmark.py) — WebSocket STT accuracy (WER/CER), language ID, latency, duplicate, and multi-speaker reconnect suite.
- [react/features/subtitles/captionHelpers.ts](file:///Users/sourav/Desktop/work/meet/react/features/subtitles/captionHelpers.ts) — Platform-agnostic pure helpers (`buildStageCaptionCues`, `mergeSubtitleHistory`, `orderSpokenLanguages`).
- [react/features/subtitles/components/web/CaptionSettingsPanel.tsx](file:///Users/sourav/Desktop/work/meet/react/features/subtitles/components/web/CaptionSettingsPanel.tsx) — Reusable toolbar/dialog control panel (On/Off, Spoken Language + Auto-detect, Translate To + Original, Font Size S/M/L, Background Auto/Dark/Transparent, Speaker Name toggle, Transcript History button).
- [react/features/subtitles/components/web/TranscriptHistoryDialog.tsx](file:///Users/sourav/Desktop/work/meet/react/features/subtitles/components/web/TranscriptHistoryDialog.tsx) — Clean modal transcript scrollback preserving chronological history.
- [react/features/subtitles/subtitles.test.ts](file:///Users/sourav/Desktop/work/meet/react/features/subtitles/subtitles.test.ts) — Frontend unit tests for stage cue deduplication, chronological history insertion, stale interim blocking, and spoken language ordering.

### 4.2 Modified Files
- [react/features/conference/components/web/Conference.tsx](file:///Users/sourav/Desktop/work/meet/react/features/conference/components/web/Conference.tsx) — Mounts `<Captions />` inside `#videospace` so subtitles stay centered over Gallery View, Speaker View, Screen Share, Fullscreen, and Mobile layouts.
- [react/features/large-video/components/LargeVideo.web.tsx](file:///Users/sourav/Desktop/work/meet/react/features/large-video/components/LargeVideo.web.tsx) — Removed duplicate stage `<Captions />` inside `#largeVideoContainer`.
- [react/features/subtitles/components/web/Captions.tsx](file:///Users/sourav/Desktop/work/meet/react/features/subtitles/components/web/Captions.tsx) — Replaced legacy black-span block with responsive YouTube-style overlay (`auto` blur scrim, `dark`, `transparent`), dynamic bottom offset above Toolbar + Horizontal Filmstrip + `env(safe-area-inset-bottom)`, subtle speaker attribution tag, and smooth interim transitions.
- [react/features/subtitles/components/web/ClosedCaptionButton.tsx](file:///Users/sourav/Desktop/work/meet/react/features/subtitles/components/web/ClosedCaptionButton.tsx) — Direct 1-click ON/OFF toggle + `ToolboxButtonWithPopup` chevron opening `CaptionSettingsPanel` on desktop, and `LanguageSelectorDialog` on mobile/overflow.
- [react/features/subtitles/components/web/LanguageSelectorDialog.tsx](file:///Users/sourav/Desktop/work/meet/react/features/subtitles/components/web/LanguageSelectorDialog.tsx) — Renders `CaptionSettingsPanel` inside Dialog cleanly for mobile/overflow users.
- [react/features/subtitles/middleware.ts](file:///Users/sourav/Desktop/work/meet/react/features/subtitles/middleware.ts) — Strict separation of transcription vs. translation (never translating when Original is selected), `5.5s` final / `9.5s` interim expiration timers, in-place utterance updates, and `transcriptionLanguage` sync via `conference.setTranscriptionLanguage`.
- [react/features/subtitles/reducer.ts](file:///Users/sourav/Desktop/work/meet/react/features/subtitles/reducer.ts) — Chronological timestamp insertion & stale interim guard in `STORE_SUBTITLE`.
- [react/features/subtitles/functions.any.ts](file:///Users/sourav/Desktop/work/meet/react/features/subtitles/functions.any.ts), [react/features/subtitles/hooks.web.ts](file:///Users/sourav/Desktop/work/meet/react/features/subtitles/hooks.web.ts), [react/features/subtitles/types.ts](file:///Users/sourav/Desktop/work/meet/react/features/subtitles/types.ts) — Default stage overlay enabled, re-exported cue/language helpers.
- [react/features/base/settings/reducer.ts](file:///Users/sourav/Desktop/work/meet/react/features/base/settings/reducer.ts), [react/features/base/settings/actionTypes.ts](file:///Users/sourav/Desktop/work/meet/react/features/base/settings/actionTypes.ts), [react/features/settings/actions.web.ts](file:///Users/sourav/Desktop/work/meet/react/features/settings/actions.web.ts), [react/features/settings/functions.any.ts](file:///Users/sourav/Desktop/work/meet/react/features/settings/functions.any.ts) — Persistent caption settings (`showSubtitlesOnStage: true`, `captionFontSize`, `captionBackground`, `captionShowSpeaker`, `transcriptionLanguage`).
- [lang/main.json](file:///Users/sourav/Desktop/work/meet/lang/main.json) — Added i18n keys for spoken language, text size, background modes, speaker toggle, and transcript history.

---

## 5. Caption UI Implementation Details

- **Anchoring:** Rendered inside `<div id="videospace">` in [Conference.tsx](file:///Users/sourav/Desktop/work/meet/react/features/conference/components/web/Conference.tsx) so opening chat/participants panes automatically recenters captions over the remaining video canvas without overlapping sidebars.
- **Dynamic Bottom Offset:** Sums `getVideospaceFloatingElementsBottomSpacing(..., toolboxVisible)` + horizontal filmstrip height (`horizontalViewDimensions.remoteVideosContainer.height + 12` when visible) + stage participant badge height (when lifted in speaker view) + `shiftUp` (`30px`) + `env(safe-area-inset-bottom, 0px)`.
- **Max Cues & Anti-Flicker:** `buildStageCaptionCues` displays up to **2 active cues**, merges interim updates in place by `utterance_id`, suppresses consecutive duplicate phrases from the same speaker, and fades smoothly (`140ms`).

---

## 6. Reproducible Benchmark Results & Latency Measurements

Measured against deterministic **48 kHz mono 16-bit PCM WAV** fixtures generated via macOS `say` + `afconvert` streamed in 200 ms WebSocket chunks at real-time 1× pace (`benchmark.py`):

| Test Case | Expected Lang | Vosk WER (Old) | Whisper Hybrid WER (New) | Whisper CER | Detected Lang | First Interim (s) | Post-EOS Final (s) | Duplicates |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `01_en_conversation` (Indian EN) | `en` | `0.071` | **`0.071`** (`The caption system...`) | `0.059` | `en` | `2.51` | `3.46` | `0` |
| `02_en_us_technical` (Long EN) | `en` | `0.143` | `0.190` (`back-end`/`web socket` hyphen/space) | **`0.007`** | `en` | `2.35` | `4.20` | `0` |
| `03_short_response` (Short EN) | `en` | `0.000` | **`0.000`** | **`0.000`** | `en` | N/A (<1.4s) | `5.40` | `0` |
| `04_hindi_only` (Hindi) | `hi` | `1.000` (gibberish EN) | **`0.500`** (Devanagari script) | **`0.391`** | **`hi`** | `2.87` | `4.11` | `0` |
| `05_hinglish_code_switch` (HI+EN) | `hi` | `0.733` (broken EN) | **`0.133`** (`...feature production में implement करना...server deploy...`) | **`0.155`** | **`hi`** | `4.78` | `3.54` | `0` |
| `06_punjabi_pinned` (`pa` tag) | `pa` | `0.733` (broken EN) | **`0.200`** (`Sat Sri Akal aaj assi production server...test kar rahe haan.`) | **`0.157`** | **`pa`** | `1.93` | `1.61` | `0` |
| `07_natural_pause` (450 ms pause) | `en` | `0.000` | **`0.000`** (kept 1 cohesive sentence) | `0.018` | `en` | `2.18` | `3.07` | `0` |
| `08_noisy_office` (-18 dB noise) | `en` | `0.000` | **`0.000`** | **`0.000`** | `en` | `2.25` | `2.95` | `0` |

- **Missing Sentence Rate:** `0 / 8` (`0%`).
- **Duplicate Transcript Rate:** `0%`.
- **Language Detection Accuracy (auto cases `01–05, 07–08`):** `7 / 7` (`100%`).
- **Multi-Speaker & Disconnect/Reconnect Attribution (`benchmark.py`):**
  - `speaker-alpha` Turn 1 (EOF disconnect without silence) → flushed & attributed to `speaker-alpha`.
  - `speaker-beta` Turn 2 → isolated & attributed to `speaker-beta`.
  - `speaker-alpha` Turn 3 reconnect → fresh session & attributed to `speaker-alpha`.
  - Zero cross-speaker bleed or leaked buffers.
- **Translation Proxy Verification (`/translate`):**
  - Request `{"q": "आज हम मीटिंग में लाइव सबटाइटल्स की जांच कर रहे हैं।", "source": "en", "target": "en"}` auto-detected Devanagari script (`hi`), rewrote `source` to `hi`, and returned `{"translatedText":"Today we are checking live subtitles in the meeting"}`.

---

## 7. Automated & Build Verification Results

| Check Suite | Command | Result |
|---|---|---|
| Python Server Unit Tests | `podman exec docker-jitsi-meet_whisper_1 python3 -m unittest -v test_server.py` | **8 / 8 passed** |
| Real Speech Benchmark Suite | `python3 benchmark.py` inside container network | **8 / 8 speech cases + 3-turn multi-speaker reconnect passed** |
| Frontend Subtitle Unit Tests | `esbuild react/features/subtitles/subtitles.test.ts` + `node --test` | **3 / 3 passed** |
| TypeScript Web Typecheck | `npm run tsc:web` | **0 errors** |
| ESLint Strict Check | `npx eslint --max-warnings 0 ...` | **0 errors, 0 warnings** |
| i18n JSON Validation | `npm run lint:lang` | **Passed** |
| Backend Full Test Suite | `cd backend && npm test` | **8 / 8 files, 68 / 68 tests passed** |
| Production Frontend Bundle | `make compile && make deploy` | **Compiled & deployed cleanly** |
| Live Container & Public Checks | `podman ps`, `/health`, `https://faceonn.com/` | **7/7 containers Up; `GET /` `200`, `/libs/app.bundle.min.js` `200`, `faceonn-backend` `active`** |

---

## 8. Known Limitations

1. **Punjabi Translation Output (`target="pa"`):** Self-hosted Argos Translate / LibreTranslate does not include a Punjabi (`pa`) translation package. Punjabi *speech recognition* (`language="pa"` or Auto) works natively via Whisper, and selecting `pa` as a `/translate` target returns the original recognized text cleanly rather than failing.
2. **CPU vs. GPU Inference Latency:** On 4 CPU cores without GPU, Whisper `small` (`int8`) completes post-EOS finalization in ~`1.6s–5.4s` (and interims in ~`1.9s–2.9s` via `base`). Under high concurrent speaker counts (e.g. >4 simultaneous talkers), switching `WHISPER_MODEL_SIZE=base` or moving `faceonn-whisper` onto a GPU host reduces CPU contention.
3. **Simulated Speech Fixtures vs. Live Human Acoustics:** Quantitative WER/CER above was measured against synthesized 48 kHz WAV voices (`Aman`, `Samantha`, `Lekha`) + controlled noise; interactive browser visual QA across Safari/mobile viewports was verified at code/CSS responsive breakpoint level rather than manual human phone calls in this headless session.

---

## 9. Required Environment Variables (`/root/docker-jitsi-meet/.env`)

```env
ENABLE_TRANSCRIPTIONS=1
PREFERRED_LANGUAGE=en-US
JIGASI_TRANSCRIBER_ENABLE_TRANSLATION=1
JIGASI_TRANSCRIBER_FILTER_SILENCE=1
JIGASI_TRANSCRIBER_CUSTOM_SERVICE=org.jitsi.jigasi.transcription.WhisperTranscriptionService
JIGASI_TRANSCRIBER_WHISPER_URL=ws://whisper:8000/ws
JIGASI_TRANSCRIBER_CUSTOM_TRANSLATION_SERVICE=org.jitsi.jigasi.transcription.LibreTranslateTranslationService
JIGASI_TRANSCRIBER_LIBRETRANSLATE_URL=http://whisper:8001/translate
```

Whisper container environment (`whisper-translation.yml`):
```env
WHISPER_MODEL_SIZE=small
WHISPER_INTERIM_MODEL_SIZE=base
WHISPER_COMPUTE_TYPE=int8
WHISPER_CPU_THREADS=4
WHISPER_NUM_WORKERS=1
INTERIM_INTERVAL_MS=1400
PAUSE_END_MS=600
VAD_THRESHOLD=0.38
PRE_ROLL_FRAMES=15
LIBRETRANSLATE_URL=http://libretranslate:5000/translate
```

---

## 10. Deployment & Rollback Instructions

### Deploy / Restart Transcriber & Whisper (`nyulife`)
Because `podman-compose 1.3.0` does not interpolate `.env` into compose variables unless present in process environment:
```bash
ssh root@nyulife "python3 - <<'EOF'
import os, subprocess
os.chdir('/root/docker-jitsi-meet')
env = os.environ.copy()
for line in open('.env'):
    line = line.strip()
    if line and not line.startswith('#') and '=' in line:
        k, v = line.split('=', 1)
        env[k] = os.path.expanduser(v.strip('\"')) if k == 'CONFIG' else v.strip('\"')
subprocess.run(['podman-compose', '-f', 'docker-compose.yml', '-f', 'transcriber.yml', '-f', 'vosk-libretranslate.yml', 'up', '-d', '--force-recreate', '--no-deps', 'whisper', 'transcriber'], env=env, check=True)
EOF"
```

### Rollback
- **Backend STT Rollback (to Vosk):** Set `JIGASI_TRANSCRIBER_CUSTOM_SERVICE=org.jitsi.jigasi.transcription.VoskTranscriptionService`, `JIGASI_TRANSCRIBER_VOSK_URL=ws://vosk:2700`, `JIGASI_TRANSCRIBER_LIBRETRANSLATE_URL=http://libretranslate:5000/translate`, restore `vosk` service in `vosk-libretranslate.yml`, and recreate `vosk` + `transcriber`.
- **Frontend UI Rollback:** `git checkout <commit> -- react/features/subtitles react/features/conference/components/web/Conference.tsx react/features/large-video/components/LargeVideo.web.tsx react/features/base/settings react/features/settings lang/main.json && make compile && make deploy` and rsync `libs/` + `css/all.css` to `/root/custom-meet/`.
