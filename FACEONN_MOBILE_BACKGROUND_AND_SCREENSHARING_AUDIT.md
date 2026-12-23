# FACEONN — Mobile Background Meetings, Automatic Picture-in-Picture, and Full-Device Screen Sharing Architecture Audit

**Repository:** `/Users/sourav/Desktop/work/meet`  
**Scope:** Web app (`react/`), `lib-jitsi-meet`, React Native SDK (`react-native-sdk/`), Faceonn Mobile App (`mobile/faceonn-app/`), Android (`mobile/faceonn-app/android/`, `android/sdk/`), iOS (`mobile/faceonn-app/ios/`, `ios/sdk/`), and `react-native-webrtc`.

---

## 1. Executive Summary

Three interlocking failure classes degrade Faceonn's mobile multitasking and screen-sharing experience:

1. **Background / App-Switch Meeting Termination (P0):**
   - **Mobile Browsers:** Multiple layers treat page-hiding or component unmounting as an explicit call hangup:
     - `config.js:763` leaves `disableBeforeUnloadHandlers` commented out, and `react/features/base/config/functions.any.ts:65-67` defaults it to `false` (`beforeunload`), while `node_modules/lib-jitsi-meet/dist/esm/modules/xmpp/xmpp.js:229,599-620` attaches **both** `beforeunload` and `pagehide` handlers that unconditionally invoke `this.disconnect(ev)` -> `_cleanupXmppConnection(ev)` -> `this.connection.disconnect()`. When iOS Safari or Android mobile browsers background/freeze a tab (firing `pagehide`), XMPP disconnects even if the page is only being suspended (`ev.persisted`).
     - `react/features/base/conference/middleware.any.ts:417-436` dispatches `conferenceWillLeave(conference)` unconditionally on `beforeunload`/`pagehide` without checking `e?.persisted`.
     - `react/features/conference/components/web/Conference.tsx:224-231` runs `APP.conference.isJoined() && this.props.dispatch(hangup())` inside `componentWillUnmount()`, coupling call survival to React UI mount state.
     - No browser-side WebSocket/XMPP health check or media-track recovery runs when returning on `visibilitychange` (`visible`) / `pageshow` (`persisted`).
   - **React Native (`mobile/faceonn-app` + `react-native-sdk`):**
     - `mobile/faceonn-app/src/screens/meeting/ActiveConferenceScreen.tsx:312` disables Android ConnectionService (`'call-integration.enabled': Platform.OS === 'ios'`) and relies on `JMOngoingConferenceModule` (`react-native-sdk/android/.../JMOngoingConferenceModule.java`), which throws/fails silently or aborts if `POST_NOTIFICATIONS` / foreground-service start fails on Android 13–14+, and on backgrounding (`APP_STATE_CHANGED`), `react/features/base/media/middleware.any.ts:184-192` unconditionally mutes local video with `VIDEO_MUTISM_AUTHORITY.BACKGROUND` even while PiP mode is active if the user wants camera continuity during PiP (note: Android camera OS policy restricts background camera capture unless running as an active PiP / camera FGS, which must be coordinated cleanly without corrupting state).
     - `react-native-sdk/react/` is **desynchronized** from `react/` (last synced Dec 21 vs newer `react/` edits; missing `functions.web.ts` and multiple updated modules), and `react-native-sdk/prepare_sdk.js:184-185` copies `android/sdk/.../PictureInPictureModule.java` over the newer `react-native-sdk/android/.../PictureInPictureModule.java`.

2. **Automatic Picture-in-Picture (P1):**
   - **Android Native:** `MainActivity.kt` (`onUserLeaveHint`, `onPictureInPictureModeChanged`), `PictureInPictureModule.java` (in `react-native-sdk/android`), and `AndroidManifest.xml` (`supportsPictureInPicture="true"`) are partially implemented, **but**:
     - `android/sdk/src/main/java/org/jitsi/meet/sdk/PictureInPictureModule.java` is out of date vs `react-native-sdk/android/...`, creating a regression trap whenever `prepare_sdk.js` runs.
     - `PictureInPictureModule.java` hardcodes a static `Rational(16, 9)` (or static aspect ratio) instead of dynamically adapting to portrait vs landscape / screen-share video dimensions.
     - In `react/features/conference/components/native/Conference.tsx` + `mobile/faceonn-app/src/screens/meeting/ActiveConferenceScreen.tsx`, reduced UI / PiP transition depends primarily on `REDUCED_UI_THRESHOLD` window dimensions rather than coordinating cleanly with `onPictureInPictureModeChanged` so non-PiP overlays and host controls never flash inside the small PiP window.
   - **iOS Native:** `Video.tsx` wraps remote video in `RTCPIPView` and `LargeVideo.native.tsx` passes `enablePip={true}` (default `autoPipEnabled: true`), **but**:
     - `mobile/faceonn-app/node_modules/react-native-webrtc/ios/RCTWebRTC/PIPController.m:177` removes `UIApplicationDidBecomeActiveNotification` in `dealloc` instead of `UIApplicationWillEnterForegroundNotification` (observer leak / mismatch), and does not emit AVKit `pictureInPictureControllerDidStartPictureInPicture` / `DidStopPictureInPicture` events back to JS so `ActiveConferenceScreen.tsx` can track `pipLifecycle` accurately on iOS.
     - Background audio session handling in `ios/sdk/src/AudioMode.m` (`useManualAudio`) must coexist cleanly with CallKit (`RNCallKeep`) and `AVPictureInPictureController`.
   - **Browser PiP:** Implemented in `react/features/pip/` (`PiP.tsx`, `PiPVideoElement.tsx`, `hooks.ts`, `middleware.ts`, `functions.ts`). Uses Document PiP (Chromium) + `requestPictureInPicture()` + MediaSession `'enterpictureinpicture'`. Must handle mobile browser restrictions honestly (`document.pictureInPictureEnabled` / gesture-gating on iOS Safari & Android Chrome) without pretending automatic background PiP works across all mobile browsers.

3. **Full-Device Screen Sharing (P2–P4):**
   - **Android (`MediaProjection`):** `MainApplication.kt` enables `enableMediaProjectionService = true`, and `react-native-webrtc` provides `MediaProjectionService.java` + `ScreenCaptureController.java`. **Gaps:**
     - `MediaProjectionService.java` calls `startForeground(..., FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION)` without defensive `try/catch` / notification-channel creation guards on newer Android SDKs (`SecurityException` / `ForegroundServiceStartNotAllowedException`), nor clean fallback when `POST_NOTIFICATIONS` is denied.
     - OS revocation (`MediaProjection.Callback.onStop()`) fires `capturerEventsListener.onCapturerEnded()`, and `middleware.native.ts` listens for `TRACK_UPDATED` muted desktop track, **but** we must verify that OS-initiated termination cleanly removes/disposes the published desktop track so remote participants never see a frozen screen-share tile.
   - **iOS (`ReplayKit`):** `FaceonnBroadcastExtension` target, `SampleHandler.swift`, `extension.entitlements`, `Faceonn.entitlements`, `Info.plist`, `RNScreenShareEventEmitter.m`, `react/features/mobile/react-native-sdk/middleware.js`, and `<ScreenCapturePickerView>` inside `OverflowMenu.tsx` and `ScreenSharingIosButton.tsx` are wired. **Gaps to verify/harden:**
     - Confirm matching App Group ID (`group.com.faceonn.meet.appgroup`) and extension bundle ID (`com.faceonn.meet.broadcast`) across `.xcodeproj`, `Info.plist`, and entitlements, plus clean teardown when the extension stops from iOS Control Center or when the conference ends (`READY_TO_CLOSE` / `CONFERENCE_LEFT`).
   - **Mobile Browsers (`getDisplayMedia`):**
     - `config.js:464` defines `screenShareSettings` and `ShareDesktopButton.ts` checks `JitsiMeetJS.isDesktopSharingEnabled()`, which delegates to `navigator.mediaDevices.getDisplayMedia`.
     - **Gap:** On Android Chrome (Android 14+ allows single-app / full-screen picker depending on OS prompt, older versions tab/window or unsupported), Android Firefox (unsupported), iOS Safari / iOS Chrome (`getDisplayMedia` absent on iPhones or restricted), `ShareDesktopButton.ts` either hides/disables silently or attempts `getDisplayMedia()` and fails with generic error text rather than inspecting real browser/mobile capabilities and clearly explaining browser limitations + offering the native Faceonn app CTA for whole-device sharing.

---

## 2. Verified Root Causes & Affected Files

| Area | Verified File & Location | Root Cause / Gap |
| :--- | :--- | :--- |
| Browser XMPP `pagehide` disconnect | `node_modules/lib-jitsi-meet/dist/esm/modules/xmpp/xmpp.js:229,599-620` | Attaches `beforeunload` & `pagehide`; `_cleanupXmppConnection(ev)` disconnects XMPP even when mobile browser only background-suspends the tab (`ev.persisted`). |
| Browser conference leave on unload | `react/features/base/conference/middleware.any.ts:417-436` | `beforeUnloadHandler` dispatches `conferenceWillLeave(conference)` on `beforeunload`/`pagehide` without checking `e?.persisted` or distinguishing background freeze from tab close. |
| Browser `disableBeforeUnloadHandlers` | `config.js:763`, `react/features/base/config/functions.any.ts:65-67` | Defaults to `false` (`beforeunload`), disabling cleaner `pagehide` semantics. |
| React UI unmount hangup | `react/features/conference/components/web/Conference.tsx:224-231` | `componentWillUnmount()` unconditionally runs `APP.conference.isJoined() && this.props.dispatch(hangup())`. |
| RN SDK code drift | `react-native-sdk/react/` vs `react/`, `react-native-sdk/prepare_sdk.js:184-185` | `react-native-sdk/react` is out of date vs `react/`; `prepare_sdk.js` overwrites `react-native-sdk/android/.../PictureInPictureModule.java` from stale `android/sdk/`. |
| RN screen unmount / navigation | `react-native-sdk/index.tsx:167-177`, `mobile/faceonn-app/src/screens/meeting/ActiveConferenceScreen.tsx` | Unmounting `JitsiMeeting` dispatches `appNavigate(undefined)`; need strict separation between UI modal/state changes and `hangup` / `dispose`. |
| Android PiP aspect ratio & FGS | `react-native-sdk/android/.../PictureInPictureModule.java`, `JMOngoingConferenceService.java`, `Conference.tsx` (native) | Static PiP aspect ratio; need dynamic aspect updates + clean PiP UI chrome suppression + verify `prepare_sdk.js` sync safety. |
| iOS PiP lifecycle & observer bug | `mobile/faceonn-app/node_modules/react-native-webrtc/ios/RCTWebRTC/PIPController.m:177` | `dealloc` removes `UIApplicationDidBecomeActiveNotification` instead of `UIApplicationWillEnterForegroundNotification`; lacks JS event bridge for AVKit PiP state sync. |
| Android MediaProjection robustness | `mobile/faceonn-app/node_modules/react-native-webrtc/android/.../MediaProjectionService.java`, `ScreenCaptureController.java` | `startForeground` lacks exception/channel guards for Android 13–14+; OS `onStop()` termination must always remove desktop track cleanly without leaving stale frozen tiles. |
| Mobile Browser Screen Share UX | `react/features/toolbox/components/web/ShareDesktopButton.ts`, `react/features/base/tracks/actions.web.ts`, `react/features/screen-share/` | No capability-aware explanation distinguishing mobile browser restrictions (no whole-phone capture / no `getDisplayMedia`) from native Faceonn app sharing. |

---

## 3. Platform Limitations Matrix (Honest Technical Boundaries)

| Platform / Surface | Background Conference Survival | Automatic PiP | Full-Device Screen Sharing |
| :--- | :--- | :--- | :--- |
| **Android Native (`mobile/faceonn-app`)** | **Supported** via `JMOngoingConferenceService` (mediaPlayback/microphone FGS) & decoupled Redux session | **Supported** (Android 8+ `onUserLeaveHint`, Android 12+ `setAutoEnterEnabled`) | **Supported** via `MediaProjection` + `FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION` |
| **iOS Native (`mobile/faceonn-app`)** | **Supported** via `UIBackgroundModes` (`audio`, `voip`), CallKit, & `AVAudioSession` | **Supported** via `RTCPIPView` / `AVPictureInPictureController` (iOS 15+ multi-tasking / automatic start on inline playback) | **Supported** via ReplayKit `RPBroadcastSampleHandler` (`FaceonnBroadcastExtension`) + App Group IPC |
| **Android Chrome / Edge (Web)** | **Best-effort OS-governed**: survives short switches & background audio if tab isn't discarded; `pagehide`/`persisted` must not disconnect XMPP | **Partially supported**: `requestPictureInPicture()` works on supported video elements or Document PiP (desktop); OS/browser blocks unsolicited JS PiP on `visibilitychange` without recent user gesture | **Browser-controlled**: Chromium `getDisplayMedia` on recent Android supports tab/window/device picker where OS permits, but older Android Chrome / Firefox lack full-device capture |
| **iOS Safari / iOS Chrome (Web)** | **OS-governed**: iOS WebKit suspends background tabs aggressively unless audio plays or page returns via BFCache; XMPP must survive `pagehide` (`persisted`) and reconnect cleanly on `pageshow` | **Gesture-gated**: `webkitSetPresentationMode('picture-in-picture')` / `requestPictureInPicture()` requires explicit user gesture; JS cannot trigger PiP automatically on Home press | **Unsupported**: iOS WebKit/browsers do not expose system-wide `getDisplayMedia()` — must clearly disable/explain and direct users to the Faceonn iOS app |

---

## 4. Phased Implementation Plan

- **Phase 1 — Prevent Meeting Termination on Background / App Switch:**
  - Patch `lib-jitsi-meet` (`xmpp.js`) via `patch-package` (or clean hook + `lib-jitsi-meet` patch) so `pagehide` with `event.persisted === true` (or mobile browser backgrounding) does not tear down XMPP, and ensure `visibilitychange` (`visible`) / `pageshow` verify/recover XMPP + ICE cleanly.
  - Enable `disableBeforeUnloadHandlers: true` where appropriate and guard `beforeUnloadHandler` in `middleware.any.ts` against `e?.persisted`.
  - Decouple `Conference.tsx` unmount and `ActiveConferenceScreen.tsx` navigation state from conference termination (never kill a live conference on transient background/UI remounts; only terminate on explicit hangup / host end / kick / unrecoverable error).
  - Verify `JMOngoingConferenceService` Android 13/14 notification + FGS safety and `APP_STATE_CHANGED` background audio/video state preservation.
- **Phase 2 — Android Native Automatic PiP:**
  - Synchronize `android/sdk/.../PictureInPictureModule.java` and `react-native-sdk/android/.../PictureInPictureModule.java`; add dynamic aspect-ratio updates when stage video / screen-share dimensions change; ensure PiP suppresses all extra Faceonn chrome cleanly.
- **Phase 3 — iOS Native Automatic PiP:**
  - Fix `PIPController.m` observer bug (`UIApplicationWillEnterForegroundNotification`), add AVKit PiP state notifications -> JS `pipLifecycle`, verify `AudioMode.m` + `LargeVideo.native.tsx` + `Video.tsx` PiP controls and restoration.
- **Phase 4 — Android MediaProjection Full-Device Screen Sharing:**
  - Harden `MediaProjectionService.java` (safe notification channel + FGS exception handling -> JS error notice instead of crash) and verify `ScreenCaptureController.java` + `middleware.native.ts` OS-stop cleanup removes desktop track cleanly so no frozen tile remains.
- **Phase 5 — iOS ReplayKit Full-Device Screen Sharing:**
  - Audit and verify `FaceonnBroadcastExtension` (`SampleHandler.swift`, `Info.plist`, App Group IDs, `RNScreenShareEventEmitter.m`), extension stop cleanup when conference ends or user stops from iOS Control Center, and `<ScreenCapturePickerView>` flow.
- **Phase 6 — Mobile Browser PiP & Screen-Sharing Capability Matrix:**
  - Implement capability inspection helper (`react/features/screen-share/` + `ShareDesktopButton.ts` / `actions.web.ts`) classifying full/restricted vs unsupported mobile browsers, showing accurate UX notices and offering native Faceonn app CTA on mobile browsers without `getDisplayMedia` whole-device support.
  - Ensure browser PiP gracefully handles `NotAllowedError` and shows a manual PiP trigger when automatic background PiP is blocked by mobile browser policy.
- **Phase 7 — Production Hardening, Testing & Deliverables:**
  - Sync `react-native-sdk` safely (`prepare_sdk.js` fix), run TypeScript, ESLint, web unit tests, and mobile Jest/TypeScript tests, test native build tooling availability, and produce `FACEONN_MOBILE_BACKGROUND_AND_SCREENSHARING_IMPLEMENTATION_REPORT.md`.
