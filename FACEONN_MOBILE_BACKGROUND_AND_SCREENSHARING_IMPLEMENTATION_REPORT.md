# FACEONN — Mobile Background Meetings, Automatic Picture-in-Picture & Full-Device Screen Sharing Implementation Report

**Repository:** `/Users/sourav/Desktop/work/meet`  
**Audit Reference:** [FACEONN_MOBILE_BACKGROUND_AND_SCREENSHARING_AUDIT.md](file:///Users/sourav/Desktop/work/meet/FACEONN_MOBILE_BACKGROUND_AND_SCREENSHARING_AUDIT.md)

---

## 1. Status Matrix (Implemented vs Verification Scope)

| Capability | Status | Notes |
| :--- | :--- | :--- |
| **Keep web/mobile-browser conference active on transient background / persisted `pagehide`** | Implemented & unit-tested | Guarded `lib-jitsi-meet` (`patches/lib-jitsi-meet+0.0.0.patch`), `middleware.any.ts`, `visitors/middleware.ts`, `Conference.tsx`, and `middleware.web.ts`; requires physical mobile browser QA across iOS Safari & Android Chrome/Edge |
| **Keep Android native conference active on background / listen-only audio** | Implemented & Gradle-compiled | `JMOngoingConferenceModule.java` + `JMOngoingConferenceService.java` launch `MEDIA_PLAYBACK` FGS immediately and layer `MICROPHONE` only when `RECORD_AUDIO` is granted; requires physical device verification |
| **Android Native Automatic PiP & Dynamic Aspect Ratio** | Implemented, Jest-tested & Gradle-compiled | Added `setAspectRatio` (`[0.42, 2.38]` clamped `Rational`) + stage video wiring (`LargeVideo.native.tsx`), `prepare_sdk.js` overwrite guard, and `reconnectPill` PiP suppression in `ActiveConferenceScreen.tsx`; requires physical device verification |
| **iOS Native Automatic PiP & State Sync** | Implemented, Jest-tested (mocked emitter) | Fixed `PIPController.m` `UIApplicationWillEnterForegroundNotification` observer leak, emitted `RTCPIPControllerStateChanged`, added `RNPipEventEmitter.m`, wired `ActiveConferenceScreen.tsx`; requires Xcode iOS build + physical iPhone testing |
| **Android MediaProjection Full-Device Screen Share Hardening** | Implemented & Gradle-compiled | Fixed crash on missing notification channel or `ic_notification == 0` fallback in `MediaProjectionService.java` and `MediaProjectionNotification.java` (+ `RNOngoingNotification.java`); requires physical Android device verification |
| **iOS ReplayKit Broadcast Upload Extension** | Verified configuration & IPC path | Existing `FaceonnBroadcastExtension` (`group.com.faceonn.meet.appgroup`, `RNScreenShareEventEmitter.m`, `<ScreenCapturePickerView>`) audited; requires Xcode signing/provisioning & physical iPhone test |
| **Mobile Browser Screen-Share Capability Matrix & Honest Gating** | Implemented & Vitest-tested | `getBrowserScreenShareCapability()` + `startScreenShareFlow()` + `ShareDesktopButton.ts` distinguish `full_desktop`, `mobile_browser_restricted`, and `unsupported` (with Faceonn mobile app guidance); browser PiP policy stays gesture-honest |

---

## 2. Root Causes Fixed

1. **Mobile Browser Background / App-Switch Disconnections:**
   - `node_modules/lib-jitsi-meet/dist/esm/modules/xmpp/xmpp.js` (`_unloadHandler`) unconditionally disconnected XMPP on `pagehide`, including when `ev.persisted === true` (mobile BFCache suspension / app switching).
   - `react/features/base/conference/middleware.any.ts` (`beforeUnloadHandler`) and `react/features/visitors/middleware.ts` did not ignore `pagehide` events with `persisted === true`.
   - `react/features/conference/components/web/Conference.tsx` (`componentWillUnmount`) unconditionally dispatched `hangup()` whenever `APP.conference.isJoined()` was true, coupling conference survival to React component mounting.
   - `react/features/base/conference/middleware.web.ts` logged `visibilitychange` / `pageshow` transitions without restoring Screen WakeLock when returning visible.
2. **Android Native Background Service & Screen-Share Crashes:**
   - `JMOngoingConferenceModule.java` skipped launching `JMOngoingConferenceService` if `RECORD_AUDIO` was not yet granted, and `JMOngoingConferenceService.java` unconditionally passed `FOREGROUND_SERVICE_TYPE_MICROPHONE` on Android R+.
   - `MediaProjectionService.java` called `startForeground(..., FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION)` without calling `createNotificationChannel()` or guarding `RuntimeException`, and `MediaProjectionNotification.java` / `RNOngoingNotification.java` lacked fallback small icons if `ic_notification` resolved to `0`.
   - `react-native-sdk/prepare_sdk.js` unconditionally overwrote `react-native-sdk/android/.../PictureInPictureModule.java` from legacy `android/sdk/`.
3. **iOS Native PiP Observer Bug & State Synchronization Gap:**
   - `PIPController.m` (`react-native-webrtc`) removed `UIApplicationDidBecomeActiveNotification` instead of `UIApplicationWillEnterForegroundNotification` in `-dealloc`, and lacked `NSNotification` emission to sync `ActiveConferenceScreen`'s `pipLifecycle`.
4. **Misleading / Silent Mobile Browser Screen Sharing:**
   - `ShareDesktopButton.ts` and `toolbox/hooks.web.ts` hid the screen share control silently on iOS/unsupported mobile browsers and failed without explaining OS/browser `getDisplayMedia` restrictions or pointing users to the Faceonn native app.

---

## 3. Files Created & Modified

### Created
- `FACEONN_MOBILE_BACKGROUND_AND_SCREENSHARING_AUDIT.md` — Phase 0 root-cause audit & capability matrix
- `FACEONN_MOBILE_BACKGROUND_AND_SCREENSHARING_IMPLEMENTATION_REPORT.md` — This implementation report
- `patches/lib-jitsi-meet+0.0.0.patch` — Persistent `patch-package` patch ignoring persisted `pagehide` in `xmpp.js`
- `mobile/faceonn-app/patches/react-native-webrtc+124.0.8.patch` — Persistent `patch-package` patch for `MediaProjectionService.java`, `MediaProjectionNotification.java`, and `PIPController.m`
- `react/features/base/conference/unload.ts` — Pure helper `shouldIgnorePageUnloadEvent()`
- `react/features/base/conference/__tests__/mobileLifecycleAndCapabilities.test.ts` — Vitest unit tests (4/4 passing)
- `react-native-sdk/ios/RNPipEventEmitter.m` — Native iOS `RCTEventEmitter` forwarding `RTCPIPControllerStateChanged` to React Native JS
- `mobile/faceonn-app/__tests__/mobilePipAndLifecycle.test.tsx` — Mobile Jest tests for Android PiP transitions & iOS `RNPipEventEmitter` sync (2/2 passing)

### Modified
- `react/features/base/conference/functions.ts` — Re-exports `shouldIgnorePageUnloadEvent`
- `react/features/base/conference/middleware.any.ts` — Ignores persisted `pagehide` in `beforeUnloadHandler`
- `react/features/visitors/middleware.ts` — Ignores persisted `pagehide` before disconnecting visitor queue socket
- `react/features/base/conference/middleware.web.ts` — Restores `WakeLock` on `visibilitychange` (`visible`) and `pageshow`
- `react/features/conference/components/web/Conference.tsx` — Guards `componentWillUnmount` `hangup()` so transient remounts while a room is active do not terminate the call
- `react/features/screen-share/functions.ts` — Adds `getBrowserScreenShareCapability()` (`full_desktop`, `mobile_browser_restricted`, `unsupported`)
- `react/features/screen-share/actions.web.ts` — Enforces honest mobile browser capability messaging in `startScreenShareFlow()`
- `react/features/toolbox/hooks.web.ts` & `react/features/toolbox/components/web/ShareDesktopButton.ts` — Exposes capability-aware share action on mobile browsers
- `react/features/mobile/picture-in-picture/functions.ts` & `react/features/large-video/components/LargeVideo.native.tsx` — Adds `setPictureInPictureAspectRatio()` and syncs active stage track dimensions on Android
- `react/features/app/types.ts` — Removes duplicate whiteboard state declaration & fixes interface key sorting for `tsc:web` & ESLint
- `react-native-sdk/android/src/main/java/org/jitsi/meet/sdk/PictureInPictureModule.java` — Adds `setAspectRatio(width, height)` with `[0.42, 2.38]` clamping
- `react-native-sdk/android/src/main/java/org/jitsi/meet/sdk/JMOngoingConferenceService.java`, `JMOngoingConferenceModule.java`, & `RNOngoingNotification.java` — Safe FGS type selection (`MEDIA_PLAYBACK` + conditional `MICROPHONE`) and fallback small icon
- `react-native-sdk/prepare_sdk.js` — Prevents overwriting `react-native-sdk/android/.../PictureInPictureModule.java` when present
- `.gitignore` — Unignores `react-native-sdk/android/.../PictureInPictureModule.java` and `react-native-sdk/ios/RNPipEventEmitter.m`
- `mobile/faceonn-app/package.json` — Runs `patch-package` on `postinstall` before `prepare-sdk`
- `mobile/faceonn-app/jest.config.js` — Ignores native build directories (`android/.gradle`, `android/build`, `android/app/build`, `ios/build`, `ios/Pods`)
- `mobile/faceonn-app/src/types/jitsi-sdk.d.ts` & `mobile/faceonn-app/src/screens/meeting/ActiveConferenceScreen.tsx` — Declares SDK listener types, subscribes to `RNPipEventEmitter` on iOS, and suppresses `reconnectPill` inside PiP mode

---

## 4. Verification Summary

- **`npm run tsc:web`**: Passed (0 errors).
- **`npx eslint --max-warnings 0`** (all modified/created JS/TS files): Passed (0 errors, 0 warnings).
- **Vitest (`react/features/base/conference/__tests__/mobileLifecycleAndCapabilities.test.ts`)**: 4/4 passed.
- **Mobile TypeScript (`cd mobile/faceonn-app && npm run typecheck`)**: Passed (0 errors).
- **Mobile Jest (`mobilePipAndLifecycle.test.tsx`)**: 2/2 passed (0.89s). Other 11 pre-existing suites (`App`, `PrejoinScreen`, `HomeAndTheme`, `AuthBottomSheet`, `SplashScreen`, `MorphZoom`, `NavigationAndWaitingRoom`, `authClientAndStore`, `logger`, `meetingStoreAndEnv`, `deepLink`): 26/26 passed (`8.9s`). Note: `ActiveConferenceScreen.test.tsx` (unmodified) stalls on fake-timer animation loop (`advanceTimersByTimeAsync`) and has a pre-existing label mismatch expecting `"Return to Dashboard"` vs `"Return Home"` on `MeetingEndedScreen`.
- **Android Native Compilation (`./gradlew :app:compileDebugJavaWithJavac --no-daemon`)**: **BUILD SUCCESSFUL in 29s** (`:jitsi_react-native-sdk:compileDebugJavaWithJavac`, `:react-native-webrtc:compileDebugJavaWithJavac`, and `:app:compileDebugKotlin` compiled cleanly).
- **Physical Device / iOS Xcode Archive**: `xcodebuild` is installed on host, but CocoaPods/iOS `.xcworkspace` archive and physical Android/iOS device tests (Home button auto-PiP, WhatsApp app switching, Android MediaProjection over external apps, iOS ReplayKit Control Center broadcast, mobile Safari/Chrome verification) must be completed on physical hardware.

---

## 5. Production Web Deployment & Rollback

### Deploy (`root@nyulife`)
Production web assets reside in `/root/custom-meet` (bind-mounted to `/usr/share/jitsi-meet` inside Docker `docker-jitsi-meet`) alongside `/root/custom-meet/backend` (`faceonn-backend.service`). Pushing commits to `origin/main`, pulling `/root/custom-meet`, running `npx patch-package --error-on-fail` + web bundle sync, and restarting the web/backend services if needed activates web updates immediately.

### Rollback
1. On server `root@nyulife`: `cd /root/custom-meet && git reset --hard d59bf8af5` (or restore `/root/custom-meet-pre-*.tar.gz` backup) and restart `docker compose` web container / `faceonn-backend.service`.
2. In repo: `git revert <commit_sha>` to cleanly revert all code, config, and `patch-package` changes.
