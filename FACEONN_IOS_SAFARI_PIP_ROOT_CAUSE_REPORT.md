# FACEONN — iOS Safari Camera Interruption & Picture-in-Picture Root Cause Report

## Executive Summary

When a user joins an active Faceonn meeting in iPhone Safari (`iOS WebKit`) with camera and microphone enabled and switches to another application:

1. **Camera stops / remote tile turns solid black:** iOS suspends `AVCaptureSession` hardware camera capture as soon as Safari moves to the background without an active system Picture-in-Picture (PiP) session. The underlying `MediaStreamTrack` receives a hardware `mute` interruption and stops emitting frames, while `JitsiLocalTrack.isMuted()` remains `false` and the WebRTC `RTCRtpSender` continues transmitting an empty/black video stream until the track is muted or replaced.
2. **Picture-in-Picture does not activate automatically:** On iPhone iOS Safari, `webkitSetPresentationMode('picture-in-picture')` requires transient user activation (tap/click) and is ignored/rejected when invoked asynchronously or from `visibilitychange`. System Auto-PiP ("Start PiP Automatically") also does not trigger for a muted `2px × 2px` helper `<video>` element (`#pipVideo`). Additionally, user-initiated `enterVideoPiP()` / `requestPictureInPicture()` previously only checked `document.pictureInPictureEnabled` and `video.requestPictureInPicture()`, failing to invoke WebKit's `webkitSetPresentationMode('picture-in-picture')`.
3. **Background disconnect / reload hazards (resolved in prior + current fixes):**
   - `libs/lib-jitsi-meet.min.js` (`XMPP._unloadHandler`) lacked the `ev?.type === 'pagehide' && ev?.persisted` guard, causing BFCache `pagehide` events to trigger `disconnect()`.
   - `react/index.web.js` reloaded the page unconditionally on `pageshow` when `event.persisted` was `true` on iOS, terminating live meetings when returning from BFCache.
   - `PingConnectionPlugin` (`strophe.ping.js`) and `ResumeTask` (`ResumeTask.js`) counted backgrounded ping timeouts and burned all `MAX_CONNECTION_RETRIES` (`3`) while the browser was suspended in the background.

---

## 1. Browser & Meeting Lifecycle Audit

### Audited Files & Handlers
- `react/index.web.js`: `pageshow` listener (`Platform.OS === 'ios'`) previously called `window.location.reload()` whenever `event.persisted === true`, even during an active conference.
- `react/features/base/conference/middleware.any.ts`:
  - Registers `beforeunload` / `pagehide` via `getPageUnloadEventName(state)` (`disableBeforeUnloadHandlers` defaults to `false`).
  - Uses `shouldIgnorePageUnloadEvent` (`react/features/base/conference/unload.ts`) to ignore `pagehide` when `persisted === true`.
- `react/features/base/conference/middleware.web.ts`:
  - Registers `visibilitychange`, `pagehide`, and `pageshow` for `WakeLockSentinel` management (`requestWakeLock()` / `handleVisibilityChange()`). Does not call `conference.leave()` or `hangup()`.
- `react/features/conference/components/web/Conference.tsx`:
  - `componentWillUnmount()` only calls `hangup()` when `!conferenceState?.room || Boolean(conferenceState?.leaving)`.
- `react/features/power-monitor/middleware.ts`:
  - `SUSPEND_DETECTED` calls `destroyLocalTracks()` and `APP.conference.onSuspendDetected()`, triggered by `JingleSessionPC.onsignalingstatechange` only when `RTCPeerConnection.signalingState === 'closed' || connectionState === 'closed'` (or Electron power-monitor IPC), not on normal `visibilitychange`.
- `node_modules/lib-jitsi-meet/dist/esm/modules/xmpp/xmpp.js` & `libs/lib-jitsi-meet.min.js`:
  - `XMPP._unloadHandler` fires on `beforeunload` and `pagehide`. Although `patches/lib-jitsi-meet+0.0.0.patch` updated `dist/esm`, `libs/lib-jitsi-meet.min.js` (UMD bundle loaded by `index.html`) did not contain the `pagehide && persisted` guard.
- `node_modules/lib-jitsi-meet/dist/esm/modules/xmpp/strophe.ping.js`, `XmppConnection.js`, `ResumeTask.js`:
  - `PingConnectionPlugin` pings every `10s` (`PING_DEFAULT_TIMEOUT = 5s`, `PING_DEFAULT_THRESHOLD = 2`). Two timeouts call `XmppConnection._onPingErrorThresholdExceeded()`, closing the WebSocket.
  - `ResumeTask.schedule()` retries at most `MAX_CONNECTION_RETRIES = 3` times (~1.5s–27s), exhausting all retries while Safari is suspended in the background and triggering `CONNECTION_DROPPED_ERROR` -> `PageReloadOverlay` -> `reloadNow()`.

### Event Sequence When Switching Apps on iPhone Safari
1. User taps Home / switches app while camera & mic are active.
2. `document.visibilitychange` fires (`document.visibilityState === 'hidden'`, `document.hidden === true`).
3. On iOS BFCache transitions, `pagehide` may fire with `event.persisted === true`.
4. Neither `Conference.tsx` nor `middleware.web.ts` intentionally calls `conference.leave()`.
5. However:
   - iOS suspends camera hardware capture (`AVCaptureSession` interruption).
   - `MediaStreamTrack` (`video`) emits `mute` (`msTrack.muted === true`, `readyState === 'live'`), stopping frame delivery while `JitsiLocalTrack.isMuted()` stays `false`.
   - Remote participant tiles (as observed in the reported desktop screenshot) display a solid black video frame instead of an avatar or muted indicator.
   - If the user remains in another app > ~25–45 seconds without background resilience, XMPP ping timeouts + `ResumeTask` retry exhaustion (or `pagehide persisted` / `pageshow persisted`) drop or reload the meeting.

---

## 2. WebRTC & Jitsi Track Lifecycle Audit

### Audited Track Code
- `node_modules/lib-jitsi-meet/dist/esm/modules/RTC/JitsiLocalTrack.js`:
  - `_initNoDataFromSourceHandlers()` binds `track_mute` (`onmute`) and `track_ended` (`onended`) to emit `JitsiTrackEvents.NO_DATA_FROM_SOURCE`.
  - `_setMuted(muted)` uses `browser.doesVideoMuteByStreamRemove()` (`true` on WebKit): muting removes the video stream from `PeerConnection`, calls `stopStream()`, and signals `mute: true` over XMPP; unmuting calls `RTCUtils.obtainAudioAndVideoPermissions` (`getUserMedia`) and `_addStreamToConferenceAsUnmute()`.
- `react/features/base/tracks/actions.any.ts` & `react/features/base/tracks/middleware.web.ts`:
  - `TRACK_STOPPED` previously only handled `VIDEO_TYPE.DESKTOP` (screen sharing), doing nothing when a camera or microphone track ended or stopped receiving data due to OS interruption.
  - `NO_DATA_FROM_SOURCE` only showed a notification after 5 seconds; no track recovery existed when returning to Safari.

### Camera Track Behavior Diagnosis
When iPhone Safari moves to the background:
- The camera track is **suspended/muted by iOS (`track.muted = true`)** and stops delivering frames; on prolonged backgrounding or incoming cellular calls it may also transition to **`track.readyState = 'ended'`**.
- Application code did **not** explicitly call `conference.leave()`, nor did `Conference.tsx` unmount; the camera failure was caused by **OS suspension combined with missing `BACKGROUND` mutism sync and missing foreground track recovery**.

---

## 3. Picture-in-Picture Audit (iOS Safari vs Desktop)

### Audited PiP Code
- `react/features/pip/components/PiP.tsx`
- `react/features/pip/components/PiPVideoElement.tsx`
- `react/features/pip/functions.ts`
- `react/features/pip/actions.ts`
- `react/features/pip/external-api.shared.ts`

### Root Causes of Missing PiP on iPhone Safari
1. **No user gesture on `visibilitychange`:** `PiPVideoElement.tsx` attempted `videoElement.webkitSetPresentationMode('picture-in-picture')` inside `visibilitychange` when `document.hidden` became `true`. On iPhone iOS Safari, WebKit blocks programmatic PiP activation outside a user-initiated tap/click gesture.
2. **Hidden/muted helper video properties:** `#pipVideo` was `muted={true}`, had no audio track, and was styled `1px × 1px; opacity: 0` (`2px × 2px; opacity: 0.01`), so iOS Safari's OS-level "Start PiP Automatically" heuristic never selected it for automatic PiP.
3. **Broken manual PiP trigger on WebKit:** `enterVideoPiP()` and `requestPictureInPicture()` in `react/features/pip/functions.ts` checked `document.pictureInPictureEnabled` and called `video.requestPictureInPicture()` without supporting `webkitSupportsPresentationMode('picture-in-picture')` / `webkitSetPresentationMode('picture-in-picture')`.
4. **No visible 1-tap PiP control on mobile:** `toggle-pip` was not surfaced in `ZoomTopBar` on mobile, leaving iPhone Safari users without a direct gesture-based PiP button before switching apps.
5. **Fallback source when remote camera was off:** When a remote participant had their camera off (avatar shown), `#pipVideo` rendered a `0 fps` static avatar canvas stream instead of falling back to the live local camera stream.
