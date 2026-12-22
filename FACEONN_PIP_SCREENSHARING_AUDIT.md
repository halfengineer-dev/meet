# FACEONN — Architecture Audit: Toolbar, Automatic PiP & Screen Sharing

**Repository:** `/Users/sourav/Desktop/work/meet`  
**Audit Scope:** Mobile React Native app (`mobile/faceonn-app`), Jitsi RN SDK (`react-native-sdk`, `react/`), Android native (`android/`), iOS native (`ios/`, `mobile/faceonn-app/ios/`), Web/Browser (`react/`, `config.js`, `deploy/`), and Backend (`backend/`).

---

## 1. Current Architecture Overview

- **Mobile App (`mobile/faceonn-app`)**: React Native `0.85.2` (New Architecture / Bridgeless enabled: `android/gradle.properties:35`), linking `@jitsi/react-native-sdk` directly to `../../react-native-sdk` via `metro.config.js` and `react-native.config.js`.
- **Jitsi Conferencing Engine (`react/` & `react-native-sdk/`)**: Renders `<JitsiMeeting>` inside `mobile/faceonn-app/src/screens/meeting/ActiveConferenceScreen.tsx`, communicating with `lib-jitsi-meet` (`124.0.8` `react-native-webrtc`). Note that `react-native-sdk/react` holds a prepared copy of `react/` bundled by Metro.
- **Browser App (`react/`, `config.js`, `deploy/`)**: Standard Jitsi Meet web client using `<Conference>`, `<Toolbox>`, `<PiP />`, `JitsiMeetJS.createLocalTracks`, and `ScreenObtainer` (`lib-jitsi-meet`).
- **Backend (`backend/`)**: Express + PostgreSQL + Socket.IO + Prosody JWT issuance (`backend/src/auth/tokens.ts`, `backend/src/meetings/meeting-service.ts`).

---

## 2. Area-by-Area Findings & Root Causes

### A. In-Meeting Toolbar & Chat Availability

1. **Text labels rendered alongside icons (`react/features/toolbox/components/native/Toolbox.tsx`)**:
   - `Toolbox.tsx` sets `showLabel = { true }` inside `renderToolboxButtons`, rendering text labels (`Mute`, `Stop video`, `Chat`, `More`, `End`) directly below every toolbar icon.
   - `ToolboxItem.native.tsx:50-62` already separates icon-only vs labeled modes via `showLabel?: boolean`.
   - Toolbar button styling lacks distinct state badges/indicators for microphone permission errors, active screen sharing, active captions, and participant count, and `NATIVE_THRESHOLDS` (`react/features/toolbox/constants.ts:65-86`) should adapt cleanly across narrow phones, large phones, tablets, and landscape layouts while keeping secondary actions in `OverflowMenu`.
2. **Chat availability & permission gating**:
   - **Backend (`backend/src/meetings/meeting-service.ts:186-189`, `backend/src/auth/tokens.ts:66-75`)**: Combines organization policy (`configService.isFeatureEnabled('in_meeting_chat', orgId)`) and `meeting.settings.allowChat` into JWT `context.features['in-meeting-chat']`, `'send-groupchat'`, and `'send-private-message'`.
   - **Client (`react/features/chat/functions.ts:215-223`)**: `isChatDisabled(state)` returns `true` if `config.disableChat` is set OR `!isJwtFeatureEnabled(state, MEET_FEATURES.IN_MEETING_CHAT, false)`.
   - **Gap found**: `react/features/chat/components/native/ChatButton.ts:71-76` checks `CHAT_ENABLED && !isChatDisabled(state)`, whereas `react/features/chat/components/native/PrivateMessageButton.tsx:99` only checks `CHAT_ENABLED` without `!isChatDisabled(state)`. Additionally, `Toolbox.tsx` and `react/features/toolbox/hooks.web.ts` must ensure Chat visibility honors `isChatDisabled`, `isSendGroupChatDisabled`, and `isSendPrivateChatDisabled` without exposing broken controls.

---

### B. Automatic Picture-in-Picture (PiP)

#### 1. Android PiP
- **Present**: `AndroidManifest.xml:37-40` configures `supportsPictureInPicture="true"`, `resizeableActivity="true"`, `launchMode="singleTask"`, `configChanges`. `JMOngoingConferenceService` is declared (`lines 62-65`).
- **Root Causes / Gaps**:
  1. `mobile/faceonn-app/android/app/src/main/java/com/faceonn/meet/MainActivity.kt:11-35` extends `ReactActivity` and **does not override `onUserLeaveHint()`** (compare `JitsiMeetActivity.java:382-386`) and has a no-op `onPictureInPictureModeChanged(...)`. Pressing Home never enters PiP automatically.
  2. `react-native-sdk/android/src/main/java/org/jitsi/meet/sdk/PictureInPictureModule.java`:
     - Does not check `PackageManager.FEATURE_PICTURE_IN_PICTURE` or `AppOpsManager.OPSTR_PICTURE_IN_PICTURE`.
     - Runs `enterPictureInPictureMode()` off the React Native bridge thread instead of `UiThreadUtil.runOnUiThread(...)`.
     - Does not configure Android 12+ `PictureInPictureParams.Builder.setAutoEnterEnabled(true)` cleanly or register interactive PiP `RemoteAction`s (mute/unmute, end/return) when supported.
     - Does not emit PiP mode change events to JS.
  3. `JMOngoingConferenceModule.java:73-78` aborts starting `JMOngoingConferenceService` if `POST_NOTIFICATIONS` is denied on Android 13+; `permissionsService.ts` never requests notifications before joining. Without the foreground service (`mediaPlayback|microphone`), Android kills/suspends sockets & mic capture in background.
  4. `JMOngoingConferenceService.java:94-96` catches exceptions in `onCreate()` without calling `stopSelf()`, causing `ForegroundServiceDidNotStartInTimeException` crashes on Android 12–15 (`targetSdkVersion 35`).
  5. `Conference.tsx:338-353` (`_onHardwareBackPress`) runs `PictureInPicture.enterPictureInPicture().catch(() => appNavigate(undefined))`, **terminating the call** when PiP rejects or is disabled. Meanwhile `Conference.tsx:662` disables PiP whenever a child Jitsi modal (`Chat`, `Settings`, `ParticipantsPane`) opens.

#### 2. iOS PiP
- **Present**: `mobile/faceonn-app/node_modules/react-native-webrtc` (`124.0.8`) contains `PIPController.m`, `SampleBufferVideoCallView.m`, and `RTCPIPView` (`iosPIP` prop + `startIOSPIP`/`stopIOSPIP` commands on `RTCVideoViewManager`).
- **Root Causes / Gaps**:
  1. `ios/sdk/src/picture-in-picture/PiPViewCoordinator.swift` is only an in-app `150x150` corner `UIView` resizer (not `AVPictureInPictureController`), and `react-native-sdk/ios/` has no PiP module at all (`NativeModules.PictureInPicture` is `undefined` on iOS).
  2. `react/features/base/media/components/native/Video.tsx:93-98` renders a plain `<RTCView>` with no `iosPIP` or `<RTCPIPView>` support.
  3. `react/features/base/lastn/middleware.ts:49-52` sets `lastNSelected = 0` unconditionally when `appState !== 'active'`, halting all incoming remote video frames when backgrounded!
  4. `react-native-sdk/ios/src/AudioMode.m:142-167` leaves `RTCAudioSession.sharedInstance.useManualAudio = NO` when audio starts unmuted, risking `AVAudioSession` contention with CallKit.
  5. **Platform limitation**: `react-native-webrtc`'s `PIPController.m` binds one `RTCVideoTrack` (`AVSampleBufferDisplayLayer`) at a time (e.g., active speaker / stage video), rather than compositing a multi-participant grid, and `PIPController.m:177` unregisters the wrong notification name on `dealloc` (`UIApplicationDidBecomeActiveNotification` vs `UIApplicationWillEnterForegroundNotification`).

#### 3. Browser PiP
- **Present**: `<PiP />` (`react/features/pip/components/PiP.tsx`) is mounted in `App.web.tsx:53`, supporting Document PiP (Chromium) + Video PiP (`PiPVideoElement.tsx`).
- **Root Causes / Gaps**:
  1. `isBrowserPiPTurnedOn(state)` (`react/features/pip/functions.ts:95-99`) defaults to **`false`**, and `config.js:918-939` comments out `pip: { enableBrowserPiP: true }`. Both manual PiP and automatic PiP are completely turned off out of the box.
  2. Automatic PiP on `visibilitychange` in `PiPVideoElement.tsx` only targets WebKit (`webkitSetPresentationMode`) and Electron — standard desktop browsers using Video PiP or Document PiP (`mediaSession.setActionHandler('enterpictureinpicture')`) lack unified automatic entry on `visibilitychange` when permitted, cooldown after denial (`NotAllowedError`), and a user-facing Auto PiP preference with browser gesture/fallback messaging.

---

### C. Screen Sharing

#### 1. iOS ReplayKit Screen Sharing (`EXC_BAD_ACCESS` Crash Ending Meeting)
1. **Unlinked Entitlements (`mobile/faceonn-app/ios/Faceonn.xcodeproj/project.pbxproj:236-289`)**: `Faceonn.entitlements` defines `group.com.faceonn.meet.appgroup`, but `CODE_SIGN_ENTITLEMENTS` is absent from both `Debug` and `Release` build configurations. `ScreenCaptureController.m` gets `nil` for the App Group container and `SocketConnection.m:112` calls `strncpy(..., NULL)`, causing immediate `SIGSEGV` and ending the meeting!
2. **Missing Broadcast Extension Target (`Faceonn.xcodeproj/project.pbxproj:98-142`)**: Sources exist in `mobile/faceonn-app/ios/FaceonnBroadcastExtension/` matching `RTCScreenSharingExtension = com.faceonn.meet.broadcast`, but no `FaceonnBroadcastExtension` `PBXNativeTarget` or `Embed App Extensions` phase exists in `Faceonn.xcodeproj`.
3. **Wrong Trigger in `OverflowMenu.tsx:97-105`**: `OverflowMenu.tsx` dispatches `toggleScreensharing(true)` (`WebRTCModule.getDisplayMedia()`) directly instead of rendering/invoking `ScreenCapturePickerView` (`RPSystemBroadcastPickerView` via `ScreenSharingIosButton`).

#### 2. Android MediaProjection Screen Sharing
1. **`MediaProjectionService.java:90` (`react-native-webrtc`) & Release Resource Shrinking**: Calls `startForeground(..., FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION)` without exception guards, and resolves `ic_notification` dynamically (`getIdentifier`), which `shrinkResources true` (`android/app/build.gradle:115`) can strip in release builds unless preserved via `res/raw/keep.xml`.
2. **Permission / Activity Pause Coupling (`react/features/base/tracks/actions.native.ts:40-67`)**: `createLocalTracks({ devices: ['desktop'] })` opens `MediaProjection` consent dialog (causing `onPause`/`AppState = 'background'`), holds a pre-`await` `state` snapshot across the async consent flow, swallows rejection without user-facing screen-share state/error feedback, and leaves camera muted or conference unprotected if `JMOngoingConferenceService` failed to start (`POST_NOTIFICATIONS` denied).

#### 3. Browser Screen Sharing (Tab-Only Capture & Mobile Browsers)
1. **Whitelist & Constraints**: `screenShareSettings` is missing from `react/features/base/config/configWhitelist.ts`. In `node_modules/lib-jitsi-meet/dist/esm/modules/RTC/ScreenObtainer.js:135-158`, `preferCurrentTab` defaults `false` and `selfBrowserSurface` defaults `'exclude'`, though `monitorTypeSurfaces` (`'include'`) should also remain permissive so Chrome/Edge offer Entire Screen, Window, and Tab.
2. **OS Permission & Deployment Causes**: On macOS, if Screen & System Audio Recording permission is not granted for Chrome/Edge/Safari, browsers hide entire screen/window sources or fail with `NotAllowedError: Permission denied by system` leaving only browser tabs selectable. Also host-mounted `config.js` in `/root/custom-meet` (`deploy/meet`) can override settings outside Git if configured.
3. **Mobile Browsers**: `BrowserCapabilities.supportsGetDisplayMedia()` returns `false` on mobile browsers. `react/features/deep-linking/components/DeepLinkingMobilePage.web.tsx:92-199` computes `openApp` and `download` handlers/URLs but omits rendering them in JSX, and `config.js:1471-1515` leaves `deeplinking` commented out.

---

### D. Lifecycle Coupling Findings

- `ActiveConferenceScreen.tsx` tracks only minimal React state (`joinedAt`, `participantCount`, `chromeVisible`) without explicit decoupled lifecycles for **Meeting**, **Screen Share**, **PiP**, and **AppState**, and overrides `hardwareBackPress` without checking active share/PiP rules.
- `Conference.tsx:346-350` couples failed PiP on back-press directly to `appNavigate(undefined)` -> `READY_TO_CLOSE` -> `MeetingEndedScreen`.

---

## 3. Recommended Implementation Plan

1. **Phase 1 — Icon-Only Toolbar & Chat Audit**: Remove visible text labels (`showLabel = false` on native `Toolbox`, icon-only web controls, accessible labels), add clear state badges (mic mute/error, cam off, active screen share, active captions, participant count pill, red End button), gate `PrivateMessageButton` & Chat consistently on `!isChatDisabled(state)`, and tune responsive phone/tablet/landscape thresholds.
2. **Phase 2 — Lifecycle Decoupling & Auto-PiP Preference**: Add `autoPipEnabled` to `usePreferencesStore` (mobile) and settings/config (web), isolate `meetingState` / `screenShareState` / `pipState` / `appState` stores cleanly so screen share failures or PiP transitions never fire `READY_TO_CLOSE` or end the call.
3. **Phase 3 — Android PiP & MediaProjection**: Update `MainActivity.kt` (`onUserLeaveHint` + `onPictureInPictureModeChanged` event emission), harden `PictureInPictureModule.java` (UI thread, `FEATURE_PICTURE_IN_PICTURE` + `AppOpsManager` checks, API 31+ `setAutoEnterEnabled`, real Mute/Return PiP actions), fix `JMOngoingConferenceModule` & `JMOngoingConferenceService` (`POST_NOTIFICATIONS` non-blocking + `stopSelf()` catch), add `res/raw/keep.xml` for `ic_notification`, harden `MediaProjectionService` / `actions.native.ts` with clear error notifications & fresh `getState()`, and fix `_onHardwareBackPress`.
4. **Phase 4 — iOS PiP & ReplayKit**: Link `CODE_SIGN_ENTITLEMENTS` and embed `FaceonnBroadcastExtension` in `Faceonn.xcodeproj/project.pbxproj`, fix `OverflowMenu.tsx` on iOS to launch `ScreenCapturePickerView`, wire `react-native-webrtc`'s `RTCPIPView` / `iosPIP` (`startIOSPIP`/`stopIOSPIP`) in `Video.tsx` / `LargeVideo.native.tsx` with dynamic remote active-speaker stream + `lastN` preservation during PiP, and fix `AudioMode.m` `useManualAudio` + `PIPController.m` dealloc observer cleanly.
5. **Phase 5 — Browser PiP & Screen Sharing**: Enable `pip.enableBrowserPiP` & `autoPip` preference cleanly in `config.js` / `react/features/pip/`, add `visibilitychange` auto-PiP attempt + single-shot cooldown + user gesture fallback UI, whitelist `screenShareSettings` + ensure `monitorTypeSurfaces: 'include'` & clear macOS screen-recording permission error handling, and restore native Faceonn app open/download fallback in `DeepLinkingMobilePage.web.tsx`.
6. **Phase 6 — Verification & Test Report**: Build Android & iOS projects (`gradlew` / `xcodebuild`), run unit/integration tests across mobile & web, test on available emulator/devices/browsers, and document exact verified vs device-restricted results in `FACEONN_PIP_SCREENSHARING_TEST_REPORT.md`.
