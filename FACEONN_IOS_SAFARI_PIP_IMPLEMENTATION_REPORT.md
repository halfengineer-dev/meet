# FACEONN — iOS Safari Camera Recovery & Picture-in-Picture Implementation Report

## 1. Exact Root Cause Summary
- **Camera interruption:** iOS Safari suspends `AVCaptureSession` camera capture when Safari is backgrounded without an active PiP session (and during cellular/VoIP calls). The `MediaStreamTrack` enters `muted = true` (or `ended`) and stops producing frames while `JitsiLocalTrack.isMuted()` stayed `false`, sending black frames to remote peers (causing a solid black participant tile) and leaving the local camera frozen or dead on return.
- **Missing PiP:** iPhone Safari does not permit programmatic PiP entry (`webkitSetPresentationMode` / `requestPictureInPicture`) from `visibilitychange` without transient user activation, and `enterVideoPiP()` / `requestPictureInPicture()` did not invoke `webkitSetPresentationMode` even on manual toggle, while no 1-tap mobile PiP button was exposed in `ZoomTopBar`.
- **Background disconnect:** Unchecked `persisted` `pagehide` in `libs/lib-jitsi-meet.min.js`, unconditional iOS `pageshow` reload in `react/index.web.js`, and background XMPP ping/resume retry exhaustion disconnected/reloaded meetings after ~25–45 seconds in another app.

---

## 2. Files Modified / Added

| File | Purpose |
| :--- | :--- |
| `react/features/base/environment/capabilities.web.ts` | Centralized runtime capability detection layer & iOS/browser capability matrix. |
| `react/features/base/conference/lifecycleDiagnostics.web.ts` | Structured dev/debug lifecycle diagnostic logging (`MEETING_BACKGROUND_DETECTED`, `CAMERA_TRACK_MUTED`, `PIP_ENTERED`, etc.) with zero token/PII exposure. |
| `react/features/base/tracks/mediaRecovery.web.ts` | Monitors `MediaStreamTrack` (`mute`/`unmute`/`ended`), applies `VIDEO_MUTISM_AUTHORITY.BACKGROUND` on iOS backgrounding without PiP, restores camera & audio safely on foreground return, and detects frozen frames via `requestVideoFrameCallback`. |
| `react/features/base/tracks/middleware.web.ts` | Wires `TRACK_ADDED`, `TRACK_UPDATED`, `TRACK_NO_DATA_FROM_SOURCE`, and `TRACK_STOPPED` to `mediaRecovery.web.ts`. |
| `react/features/base/conference/middleware.web.ts` | Starts/stops media recovery on `CONFERENCE_JOINED` / `CONFERENCE_LEFT` / `CONFERENCE_FAILED` / `KICKED_OUT`, and emits disposal diagnostics. |
| `react/features/base/connection/mobileResilience.web.ts` | Guards UMD `xmpp._unloadHandler` against `persisted` `pagehide`, ignores background XMPP ping timeouts while `document.hidden`, and pauses `ResumeTask` retries until foreground return. |
| `react/features/base/connection/middleware.web.ts` | Installs and cleans up `mobileResilience.web.ts` per connection lifecycle. |
| `react/index.web.js` | Prevents iOS BFCache `pageshow` (`event.persisted`) from reloading the page while a conference/room is active. |
| `react/features/overlay/components/web/AbstractPageReloadOverlay.tsx` | Pauses reload countdown while `document.hidden` is `true`. |
| `react/features/pip/external-api.shared.ts` | Detects WebKit `webkitSupportsPresentationMode` + `webkitSetPresentationMode` alongside standard PiP APIs. |
| `react/features/pip/functions.ts` | Supports WebKit `webkitSetPresentationMode('picture-in-picture')` in `enterVideoPiP()` and `requestPictureInPicture()`, plus PiP diagnostics. |
| `react/features/pip/actions.ts` | Emits `PIP_ENTERED` and `PIP_EXITED` diagnostics. |
| `react/features/pip/hooks.ts` | Adds 1 fps canvas heartbeat on mobile/WebKit when showing avatar so PiP stream stays alive; delegates `usePipToggleButton()` to `isPiPSupportedByBrowser()`. |
| `react/features/pip/components/PiPVideoElement.tsx` | Adds `webkit-playsinline`, `0.01` opacity fixed sizing for WebKit eligibility, playback priming, local-camera fallback when remote video is off on mobile, `autoPictureInPicture` + `MediaSession` `enterpictureinpicture` for Android Chrome, and synchronous WebKit attempt when eligible. |
| `react/features/conference/components/web/ZoomTopBar.tsx` | Adds capability-aware 1-tap mobile `PiP` button and dismissible iOS Safari background camera notice. |
| `react/features/toolbox/components/web/Toolbox.tsx` | Moves `desktop` & `reactions` into `More` on compact mobile viewports so `End` (exit meeting) button always fits. |
| `css/_custom_in_meeting.scss` | Responsive mobile toolbar, safe-area inset, topbar truncation, and PiP button/notice styles (`css/all.css` rebuilt). |
| `react/features/base/connection/__tests__/mobileResilience.test.ts` | Unit tests for `mobileResilience.web.ts` and WebKit PiP capability detection. |

---

## 3. Browser APIs Used
- `document.visibilityState`, `document.hidden`, `visibilitychange`, `pagehide` (`PageTransitionEvent.persisted`), `pageshow`, `focus`
- `navigator.mediaDevices.getUserMedia`, `devicechange`
- `MediaStreamTrack` (`readyState`, `muted`, `enabled`, `mute`/`unmute`/`ended` events)
- `HTMLVideoElement.requestVideoFrameCallback` (frame-flow verification)
- `HTMLVideoElement.webkitSupportsPresentationMode`, `webkitSetPresentationMode`, `webkitPresentationMode`, `webkitpresentationmodechanged`, `playsInline`, `webkit-playsinline`
- `document.pictureInPictureEnabled`, `document.pictureInPictureElement`, `HTMLVideoElement.requestPictureInPicture()`, `autoPictureInPicture`
- `navigator.mediaSession.setActionHandler('enterpictureinpicture', ...)` & `playbackState`
- `documentPictureInPicture` (desktop Chromium)

---

## 4. Capability Matrix & Supported iOS Versions

| Platform / Browser | Auto-PiP on App Switch | User-Initiated PiP | Background Camera Capture | Background Audio Continuity |
| :--- | :--- | :--- | :--- | :--- |
| **iPhone Safari (iOS 15–18+ / 26)** | Limited by iOS Safari (requires user gesture or full main media player) | Supported (`webkitSetPresentationMode` via 1-tap `PiP` button) | **Restricted by iOS** without active PiP; paused cleanly via `BACKGROUND` authority and restored on return | Best-effort via WebRTC/Safari; recovers ended tracks on return |
| **iPadOS Safari** | Limited by iPadOS WebKit rules | Supported (`webkitSetPresentationMode`) | Restricted when backgrounded without PiP; restored on return | Best-effort; recovers on return |
| **Desktop Safari (macOS)** | Supported via WebKit `visibilitychange` (`webkitSetPresentationMode`) | Supported | Supported | Supported |
| **Android Chrome** | Supported via `autoPictureInPicture` + `MediaSession` `enterpictureinpicture` | Supported (`requestPictureInPicture`) | Browser/OS-dependent; foreground recovery handles interruptions | Supported |
| **Desktop Chrome / Edge** | Supported via Document PiP / `MediaSession` | Supported | Supported | Supported |
| **Faceonn Native iOS App** | Supported (`AVPictureInPictureController` via `react-native-webrtc` + `RNPipEventEmitter`) | Supported | Native iOS app capability (`ActiveConferenceScreen.tsx`) | Native `AudioMode` / `JitsiAudioSession` / CallKit |

---

## 5. Implementation Status (Honest Classification)

- **Conference preservation on backgrounding (`mobileResilience.web.ts`, `index.web.js`, `AbstractPageReloadOverlay.tsx`):** Implemented and unit-tested (`mobileResilience.test.ts`); *Implemented but not physically tested* on an attached iPhone in this environment.
- **iOS Safari user-initiated PiP (`functions.ts`, `ZoomTopBar.tsx`, `PiPVideoElement.tsx`):** *Implemented but not physically tested* on physical iPhone hardware here.
- **iOS Safari automatic PiP on app switch:** *Limited by iOS Safari* — iOS Safari restricts programmatic PiP entry from `visibilitychange` without a tap gesture; 1-tap PiP button + capability notice are provided instead of silent/fake auto-PiP.
- **Background camera capture in iPhone Safari:** *Limited by iOS Safari* — iOS suspends browser camera capture in background; Faceonn now mutes cleanly with `VIDEO_MUTISM_AUTHORITY.BACKGROUND` (preventing black tiles on remote screens and misleading camera-on UI) and automatically restores camera + verifies frames when returning to Safari.
- **Native iOS full background PiP & CallKit audio:** *Requires native iOS implementation* (`mobile/faceonn-app` + `react-native-sdk/ios`, already integrated via `RNPipEventEmitter.m` and `JitsiAudioSession.m` and kept cleanly separated from web).

---

## 6. Remaining Limitations & Recommendations
1. iPhone Safari cannot guarantee continuous background camera capture when the user switches apps without activating PiP first; for full Zoom-like background multitasking and system PiP, users should be directed to the **Faceonn native iOS app**.
2. Cellular/VoIP phone calls on iOS exclusively seize `AVAudioSession` and camera hardware for the call duration; `mediaRecovery.web.ts` recovers tracks with bounded retries once Safari returns to foreground and the OS releases hardware.

---

## 7. Verification & Deployment Instructions

### Local Verification
```bash
npm run tsc:web
./node_modules/.bin/eslint <modified-files>
./backend/node_modules/.bin/vitest run react/features/base/connection/__tests__/mobileResilience.test.ts
make compile && make deploy-appbundle deploy-css
```

### Physical iPhone Safari Verification Checklist
1. **Diagnostics:** Optionally set `localStorage.setItem('faceonn_debug_lifecycle', '1')` in Safari Web Inspector to record structured events in `window.__FACEONN_LIFECYCLE_DIAGNOSTICS__`.
2. **Scenario A (Switch apps without PiP):** Join meeting with camera/mic on -> switch to WhatsApp for 30s -> verify remote participant sees avatar (`S`) instead of black tile -> return to Safari -> verify camera & mic recover without duplicate tracks or meeting disconnect.
3. **Scenario B (1-tap PiP):** Tap `PiP` in top bar -> switch to another app -> verify floating PiP window -> return to Safari -> verify full UI restores cleanly.
4. **Scenario C (Incoming call / network drop):** Receive call or toggle Airplane Mode while backgrounded -> return to Safari -> verify XMPP resumes without creating duplicate participants and media recovers cleanly.

### Deployment to Production (`root@nyulife`)
```bash
git push origin main
ssh root@nyulife "cd /root/custom-meet && git pull --ff-only origin main"
rsync -az --delete libs/chunks/ root@nyulife:/root/custom-meet/libs/chunks/
rsync -az libs/*.min.js libs/*.min.js.map libs/version.json root@nyulife:/root/custom-meet/libs/
ssh root@nyulife "chmod -R a+rX /root/custom-meet/libs /root/custom-meet/css"
```
