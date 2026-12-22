# FACEONN — Mobile Architecture Audit (Phase 0)

**Audit Date:** December 21, 2026  
**Repository:** `/Users/sourav/Desktop/work/meet` (`main` @ `9cdfdc70a` + working tree caption/backend updates)  
**Scope:** Forensic audit of React Native, Jitsi SDK, Android/iOS build configurations, Faceonn backend contracts, and native conferencing capabilities prior to building the Faceonn mobile application.

---

## 1. Executive Architectural Decision

### Root Application Assessment
The root React Native entrypoints ([index.android.js](file:///Users/sourav/Desktop/work/meet/index.android.js), [index.ios.js](file:///Users/sourav/Desktop/work/meet/index.ios.js), [react/index.native.js](file:///Users/sourav/Desktop/work/meet/react/index.native.js)) and native app targets ([android/app/](file:///Users/sourav/Desktop/work/meet/android/app/build.gradle), [ios/app/](file:///Users/sourav/Desktop/work/meet/ios/app/src/AppDelegate.swift)) are **Jitsi Meet's upstream SDK development and sample application** (`org.jitsi.meet` / `org.jitsi.JitsiMeet.ios`, connecting directly to `RootNavigationContainer` and Jitsi's `WelcomePage` without any Faceonn authentication, scheduling, dashboard, or control-plane integration).

Conversely, all custom Faceonn product engineering exists in:
1. **`backend/src/`** — Express 5 + TypeScript + PostgreSQL/in-memory control plane (Argon2id auth, rotating refresh tokens, Prosody HS256 JWT minting, meeting lifecycle, RFC 5545 recurrence, occurrence isolation, host-in-room guards, guest join, enterprise RBAC, and 129 REST routes).
2. **`react/features/auth/` & `react/features/admin/`** — Web-only (`.web.tsx` / `.web.ts`) SaaS UI and API client.
3. **`react-native-sdk/`** — `@jitsi/react-native-sdk`, exporting `<JitsiMeeting />` wrapping [App.native.tsx](file:///Users/sourav/Desktop/work/meet/react/features/app/components/App.native.tsx) along with native Android/iOS modules (`AudioMode`, `JMOngoingConference`, `PictureInPictureModule`, `RNScreenShareEventEmitter`, CallKit, ConnectionService).

### Chosen Architecture: Dedicated Consumer Workspace (`mobile/faceonn-app/`)
Following the repository structure and non-negotiable constraints:
- **Do NOT** overload Jitsi's root sample app (`android/app`, `ios/app`, `react/features/welcome`) with the 50+ Faceonn consumer screens.
- **Create a dedicated Faceonn React Native CLI + TypeScript workspace at `mobile/faceonn-app/`** with its own production app identifiers (`com.faceonn.meet` on Android; `com.faceonn.meet` and `com.faceonn.meet.broadcast` on iOS).
- **Consume the existing Jitsi conferencing engine via `react-native-sdk/` (`@jitsi/react-native-sdk`)** — keeping the exact React `19.2.3` and React Native `0.85.2` versions, avoiding any duplication or independent upgrade of `lib-jitsi-meet` or `react-native-webrtc`, and mounting `<JitsiMeeting />` **only** when the user enters an active prejoin/conference flow.

---

## 2. Repository & Toolchain Inventory

### 2.1 Root JavaScript & Native Versions ([package.json](file:///Users/sourav/Desktop/work/meet/package.json))
| Dependency / Tool | Version in Repo | Notes |
|---|---|---|
| React | `19.2.3` | Must match in `mobile/faceonn-app` |
| React Native | `0.85.2` | New Architecture enabled (`RCT_NEW_ARCH_ENABLED=1`) |
| Hermes Compiler | `0.16.0` | Overridden in root `package.json`; `RCT_HERMES_V1_ENABLED=0` |
| TypeScript | `5.7.2` | Strict TS config (`tsconfig.native.json`) |
| `@react-navigation/native` | `7.3.17` | Compatible with v7 stack/bottom-tabs |
| `@react-navigation/stack` | `7.10.23` | Peer/shared with Jitsi SDK |
| `@react-navigation/bottom-tabs` | `7.18.17` | Used by Jitsi SDK |
| `react-native-gesture-handler` | `3.2.1` | Native dep required by RNSDK |
| `react-native-safe-area-context` | `5.9.1` | Native dep required by RNSDK |
| `react-native-screens` | `4.23.0` | Native dep required by RNSDK |
| `react-native-svg` | `15.15.5` | Plus `react-native-svg-transformer` `1.2.0` |
| `react-native-webrtc` | `124.0.8` | Core WebRTC media engine |
| `lib-jitsi-meet` | `v2288.0.0+c7e14fff` | Core Jitsi XMPP/media stack |
| `react-native-device-info` | `14.1.1` | Native dep required by RNSDK |
| `@react-native-async-storage/async-storage` | `1.23.1` | Non-sensitive storage only |
| `@react-native-community/netinfo` | `11.5.2` | Network state monitoring |
| `@react-native-clipboard/clipboard` | `1.16.3` | Clipboard support |
| `react-native-background-timer` | Jitsi fork `#d180dfaa` | Peer dep of RNSDK |
| `react-native-calendar-events` | Jitsi fork `#47f068de` | Peer dep of RNSDK |
| `react-native-default-preference` | Jitsi fork `#c9bf63bd` | Peer dep of RNSDK |
| `react-native-orientation-locker` | Jitsi fork `#0c42e6f8` | Peer dep of RNSDK |
| `react-native-sound` | Jitsi fork `#bc921526` | Peer dep of RNSDK |
| `react-native-worklets-core` | Jitsi fork `#8b201454` | Peer dep of RNSDK |
| `react-native-splash-view` | `0.0.18` | Peer dep of RNSDK |
| `react-native-pager-view` | `9.0.4` | Peer dep of RNSDK |
| `react-native-video` | `6.19.1` | Peer dep of RNSDK |
| `react-native-webview` | `13.16.0` | Peer dep of RNSDK |

### 2.2 Local Build Environment Verified
| Tool | Local Status | Action / Note |
|---|---|---|
| Node.js / npm | `v22.22.3` / `10.9.8` | Root `package.json` declares `engines.node >= 24.0.0`; verify Metro & Gradle compatibility under Node 22 |
| Java JDK | Zulu JDK 17 at `/Library/Java/JavaVirtualMachines/zulu-17.jdk/Contents/Home` (also Android Studio JBR) | Default shell `PATH` has no `JAVA_HOME` set; Gradle builds must export `JAVA_HOME` to Java 17 (matching `android/build.gradle`) |
| Android SDK | `/Users/sourav/Library/Android/sdk` (`android-34..37`, `build-tools 35.0.0`, `ndk 27.1.12297006`) | Matches root `compileSdkVersion 35`, `targetSdkVersion 35`, `minSdkVersion 26` |
| Xcode / CocoaPods | Xcode `26.3 (17C529)` / CocoaPods `1.16.2` | Matches `ios/Podfile` (`platform :ios, '15.1'`) |
| `adb` / `emulator` | `/opt/homebrew/bin/adb`, `$ANDROID_HOME/emulator/emulator` | Available on machine |

### 2.3 Existing Baseline Checks
- **Backend Vitest suite (`cd backend && npm test`):** **8 / 8 files passed, 68 / 68 tests passed** (requires local TCP bind outside sandbox).
- **`npm run tsc:native`:** Reports pre-existing errors in upstream `recording/` (`RecordingTranscriptionDialog.tsx`, `StartRecordingDialogContent.tsx`, `recording/middleware.ts`), `settings/middleware.ts`, `shared-browser/components/web/SharedBrowser.tsx` (matched despite `**/web/*` exclude), and `subtitles/subtitles.test.ts`. Our new `mobile/faceonn-app/` workspace will maintain a clean, strict `tsc --noEmit` check of its own.

---

## 3. Jitsi Native SDK (`react-native-sdk/`) Integration Analysis

### 3.1 How `@jitsi/react-native-sdk` Works
- [react-native-sdk/index.tsx](file:///Users/sourav/Desktop/work/meet/react-native-sdk/index.tsx) exports `<JitsiMeeting />` with imperative `ref` (`close`, `setAudioMuted`, `setVideoMuted`, `setLowBandwidthMode`, `getRoomsInfo`), props (`room`, `serverURL`, `token`, `userInfo`, `config`, `flags`, `style`, `eventListeners`), and event callbacks (`onConferenceWillJoin`, `onConferenceJoined`, `onConferenceLeft`, `onReadyToClose`, `onParticipantJoined`, `onParticipantLeft`, `onAudioMutedChanged`, `onVideoMutedChanged`, `onEnterPictureInPicture`, `onEndpointMessageReceived`, `onScreenShareToggled`, `onConferenceBlurred`, `onConferenceFocused`).
- [react-native-sdk/prepare_sdk.js](file:///Users/sourav/Desktop/work/meet/react-native-sdk/prepare_sdk.js) copies `../react`, `../images`, `../sounds`, `../lang`, `../modules`, and native Android/iOS SDK sources (`AudioMode`, `PictureInPictureModule`, `LocaleDetector`, `Proximity`, `AppInfo`, `LogBridge`, `CallKit`, `ConnectionService`) into `react-native-sdk/`.
- `react-native-sdk/android/` provides `JitsiMeetReactNativePackage` including `JMOngoingConferenceModule` and `JMOngoingConferenceService` (Android ongoing meeting foreground service with `mediaPlayback|microphone` FGS type).
- `react-native-sdk/ios/` provides `jitsi-meet-rnsdk.podspec` including `RNScreenShareEventEmitter` (Darwin notification bridge for iOS ReplayKit broadcast extension) and copies `sounds/`.

### 3.2 Native Capabilities Supported by the SDK
Verified directly in `react/features/`:
1. **Prejoin (`prejoin/components/native/Prejoin.tsx`):** Local camera preview, mic/cam mute toggles, display name input, low-bandwidth join. (We will also build a rich Faceonn pre-meeting device & readiness check / authorization gate before mounting `<JitsiMeeting />`, or pass `prejoinpage.enabled` + device state cleanly so the user gets camera switching, audio device routing, and backend token validation).
2. **Waiting Room / Lobby (`lobby/components/native/LobbyScreen.tsx`):** Works via Jitsi MUC lobby when JWT `features.lobby = true`, PLUS Faceonn's backend pre-start / waiting-for-host / passcode gate (`waiting_for_host`, `host_pre_start`, `passcode_required`, `guest_join`) before launching `<JitsiMeeting />`.
3. **Conference (`conference/components/native/Conference.tsx`):** Active speaker / large video, gallery/tile view (`TileView`), filmstrip, participant count, conference timer, connection quality indicators, PiP (`PictureInPictureModule` / `EnterPictureInPicture`).
4. **Participants (`participants-pane/components/native/ParticipantsPane.tsx`):** Host/moderator badges, muted/video status, raise hand, lobby admission/rejection, host moderation actions (mute, kick, grant moderator) when JWT `moderator: true`.
5. **In-Meeting Chat (`chat/components/native/Chat.tsx`):**
   - **Important Finding:** [ChatButton.ts](file:///Users/sourav/Desktop/work/meet/react/features/chat/components/native/ChatButton.ts) currently hardcodes `visible: false`, and `'chat'` was removed from `NATIVE_TOOLBAR_BUTTONS` and `NATIVE_THRESHOLDS` in [toolbox/constants.ts](file:///Users/sourav/Desktop/work/meet/react/features/toolbox/constants.ts). Meanwhile, [backend/src/auth/tokens.ts](file:///Users/sourav/Desktop/work/meet/backend/src/auth/tokens.ts) explicitly grants `'in-meeting-chat'`, `'send-groupchat'`, and `'send-private-message'` based on `meetingSettings.allowChat` and the org/platform `in_meeting_chat` flag.
   - **Action:** Restore native `ChatButton` visibility gated by `isChatEnabled` / `CHAT_ENABLED` feature flag & JWT features (keeping web `ChatButton.tsx` untouched so web behavior is preserved).
6. **Live Captions & Translation (`subtitles/` & `audio-translation/`):**
   - Live captions on native (`react/features/subtitles/components/native/Captions.tsx` + `LanguageSelectorDialog.tsx`) connect to Jigasi -> self-hosted `faceonn-whisper` (`faster-whisper`) + LibreTranslate (`en, es, fr, de, hi, it, pt, ru, ar, ja` translation targets; `pa` speech recognition only).
   - AI Audio Translation (`AudioTranslationDialog.tsx`) is gated by `config.audioTranslation?.enabled`, `AUDIO_TRANSLATION_ENABLED`, and Prosody component service discovery (`conference.isAudioTranslationSupported()`). Mobile must only expose languages/features actually supported by the backend/config.
7. **Screen Sharing:**
   - **Android:** `ScreenSharingAndroidButton.ts` via `react-native-webrtc` MediaProjection + `WebRTCModuleOptions.enableMediaProjectionService = true` + `FOREGROUND_SERVICE_MEDIA_PROJECTION`.
   - **iOS:** `ScreenSharingIosButton.tsx` + `RPSystemBroadcastPickerView` + ReplayKit Broadcast Upload Extension (`ios/app/broadcast-extension/` files: `SampleHandler.swift`, `SampleUploader.swift`, `SocketConnection.swift`, `DarwinNotificationCenter.swift`, `Atomic.swift`) + App Group (`group.com.faceonn.meet.appgroup`) + `RTCAppGroupIdentifier` & `RTCScreenSharingExtension` in `Info.plist`.
8. **Audio Routing & Call Integration:** `AudioMode` native module (earpiece, speaker, wired, Bluetooth), `CallKit` on iOS (disabled on simulator), `ConnectionService` on Android (disabled by default via `CALL_INTEGRATION_ENABLED`).

---

## 4. Backend API Contract & Mobile Gap Analysis

### 4.1 Production Domains & Base URLs
From `deploy/meet`, `live-config.js`, and `backend/src/server/http.ts`:
- **Production Domain:** `https://faceonn.com` (deep links should support both `https://faceonn.com/meeting/:roomId`, `https://faceonn.com/:roomId`, `https://meet.faceonn.com/meeting/:roomId`, and custom scheme `faceonn://meeting/:roomId`).
- **Jitsi Server URL:** `https://faceonn.com` (XMPP WebSocket `wss://faceonn.com/xmpp-websocket`, BOSH `https://faceonn.com/http-bind`).
- **Backend API Base URL:** `https://faceonn.com` (routes mounted at `/api/auth/*`, `/api/meetings/*`, `/api/admin/*`, `/health`).

### 4.2 Existing Endpoints Verified
- **Auth (`backend/src/routes/auth-routes.ts`):**
  - `POST /api/auth/login` -> `{ user, accessToken }` + `Set-Cookie: faceonn_refresh_token`
  - `POST /api/auth/refresh` -> reads cookie OR `req.body.refreshToken` -> `{ user, accessToken }` + rotated cookie
  - `POST /api/auth/logout` -> reads cookie OR `req.body.refreshToken` -> `{ success: true }`
  - `POST /api/auth/register` -> returns `403 SIGNUP_DISABLED` (closed admin-onboarding policy)
  - `GET /api/auth/me` -> `{ user }` (enriched with org, roles, permissions)
  - `GET /api/auth/sessions` -> `{ sessions: [...] }`
  - `DELETE /api/auth/sessions/:id` -> `{ success: true }`
- **Meetings (`backend/src/routes/meeting-routes.ts`):**
  - Public: `GET /api/meetings/turn-config`, `GET /api/meetings/:roomId/public-info`, `POST /api/meetings/:roomId/guest-join`
  - Auth required:
    - `GET /api/meetings/users/search?q=`
    - `POST /api/meetings` (instant), `POST /api/meetings/schedule` (scheduled/recurring)
    - `GET /api/meetings`, `GET /api/meetings/upcoming`, `GET /api/meetings/past`, `GET /api/meetings/:id`
    - `PATCH /api/meetings/:id`, `PATCH /api/meetings/:id/occurrences/:occurrenceId`
    - `GET /api/meetings/:id/occurrences`, `GET /api/meetings/:id/next-occurrence`
    - `POST /api/meetings/:id/start`, `POST /api/meetings/:id/occurrences/:occurrenceId/start`
    - `POST /api/meetings/:id/host-joined`, `POST /api/meetings/:id/host-left`
    - `POST /api/meetings/:id/end-occurrence`, `POST /api/meetings/:id/end-series`, `POST /api/meetings/:id/end`
    - `POST /api/meetings/:id/cancel`, `POST /api/meetings/:id/occurrences/:occurrenceId/cancel`
    - `GET /api/meetings/:id/calendar.ics`
    - `POST /api/meetings/:id/invitations` (and `/invitees`), `DELETE /api/meetings/:id/invitations/:invitationId`
    - `GET /api/meetings/:roomId/token`, `POST /api/meetings/:roomId/join`, `POST /api/meetings/:roomId/occurrences/:occurrenceId/join`
- **Real-time Socket.IO (`backend/src/server/socket.ts`):**
  - Authenticated handshake via `auth.token` or `Authorization: Bearer <accessToken>`.
  - `meeting:subscribe` / `meeting:unsubscribe` (`meeting-lifecycle:<roomId>` room emits real-time `meeting:host-joined`, `meeting:started`, `meeting:ended`, `meeting:cancelled` events!).

### 4.3 Identified Backend Gaps & Minimal Secure Additions Needed
To satisfy all mobile requirements without breaking web security or inventing disconnected mock screens:
1. **Mobile Refresh Token Delivery (`auth-routes.ts`):**
   - *Gap:* `/login` and `/refresh` only set `faceonn_refresh_token` in an `HttpOnly` cookie and omit `refreshToken` from JSON, whereas mobile cannot reliably store HttpOnly cookies in Keychain/Keystore.
   - *Minimal Secure Fix:* When request includes header `X-Client-Type: mobile`, include `refreshToken` in `/login` and `/refresh` JSON responses. Browser requests without this header continue receiving cookie-only responses.
2. **Self-Service Profile Update & Password Change (`auth-routes.ts`):**
   - *Gap:* No `PATCH /api/auth/me` or `POST /api/auth/change-password` exists for regular users.
   - *Minimal Secure Fix:* Add `PATCH /api/auth/me` (updating `name` / `avatarUrl` on `req.user.id`) and `POST /api/auth/change-password` (verifying `currentPassword` via Argon2id, validating policy, hashing new password, revoking other active sessions).
3. **Closed Onboarding / Password Reset / Verification Policy Truthfulness:**
   - *Gap:* `POST /api/auth/register` returns `403 SIGNUP_DISABLED`, and the backend has no SMTP/mailer or OTP token table for self-service password reset or email verification.
   - *Plan:* Do **not** fabricate fake OTP or email-reset APIs. Registration submits to `/api/auth/register` and gracefully handles `SIGNUP_DISABLED` (informing users about admin onboarding); Forgot Password / Reset Password / Account Verification screens reflect actual backend policy and provide administrator contact / support guidance rather than fake token flows.
4. **User Invitations Inbox (`meeting-routes.ts` + `invitation-repository.ts`):**
   - *Gap:* `meeting_invitations` stores `status` (`pending`/`accepted`/`declined`) and `responded_at`, but only per-meeting add/remove routes exist (`POST/DELETE /api/meetings/:id/invitations`).
   - *Minimal Secure Fix:* Add `GET /api/meetings/invitations/received` and `POST /api/meetings/invitations/:invitationId/respond` (`accepted` | `declined`) scoped strictly to `req.user.email` / `req.user.id`.
5. **User Notifications & Push Device Registration (`backend/src/routes/notification-routes.ts`):**
   - *Gap:* `/api/admin/notifications` is admin-only; regular users have no notifications feed or FCM/APNs push token registration endpoint.
   - *Minimal Secure Fix:* Add authenticated user endpoints `GET /api/notifications`, `POST /api/notifications/:id/read`, `POST /api/notifications/read-all`, `POST /api/notifications/devices`, and `DELETE /api/notifications/devices/:token`, surfacing real meeting invitations, upcoming meeting reminders, and published platform announcements.
6. **User Support Tickets (`backend/src/routes/support-routes.ts`):**
   - *Gap:* `supportService` exists for admins (`/api/admin/support/tickets`), but regular users cannot submit or view their own support tickets.
   - *Minimal Secure Fix:* Add `GET /api/support/tickets` and `POST /api/support/tickets` scoped to `req.user.id`, backed by `adminStore` / PostgreSQL `support_tickets`.

---

## 5. Faceonn Branding & Assets
Existing brand assets discovered in `images/`:
- `images/faceonn-neon-logo.png` (332 KB)
- `images/Glossy Faceonn Neon Logo.png` (332 KB)
- `images/Neon Faceonn Video Conference Devices.png`
- `images/Neon Faceonn Video Meeting Interface.png`
- `images/favicon.svg`, `lang/main.json`

These will be integrated into `mobile/faceonn-app/` for the splash screen, onboarding, app icons, and branding headers, paired with a restrained Claymorphism light/dark/system design system.

---

## 6. Phased Implementation Plan

1. **Phase 1 — Mobile Foundation:** Scaffold `mobile/faceonn-app/` (RN `0.85.2`, React `19.2.3`, TS), link `react-native-sdk`, configure design tokens (Light/Dark/System), navigation, Keychain/Keystore secure storage, MMKV preferences, Axios client with centralized single-flight token refresh, TanStack Query, Zustand, i18n, error boundary, and redacted logger. Verify Android & iOS project configuration.
2. **Phase 2 — Backend Mobile Contract + Authentication:** Implement minimal secure backend additions (including mobile `refreshToken` delivery, `PATCH /api/auth/me`, `POST /api/auth/change-password`, received invitations, user notifications/device tokens, user support tickets) + backend tests; build Splash, Welcome, Onboarding, Permissions, Login, Registration (policy-aware), Forgot/Reset/Verification (truthful to backend), and Session Restoration.
3. **Phase 3 — Main Application (Dashboard, Scheduling, Calendar, Contacts, Invitations, Profile & Settings):** Implement bottom tab navigation and all non-call screens wired 100% to real Faceonn backend APIs + Socket.IO lifecycle updates + deep linking.
4. **Phase 4 — Native Meeting Integration:** Restore native `ChatButton` flag gating in Jitsi SDK, wire `<JitsiMeeting />` with backend JWT minting, prejoin readiness checks, Faceonn waiting room (`host_pre_start`, `waiting_for_host`, `passcode_required`, `guest_join`), active meeting overlay/controls, participants, chat, host `host-joined`/`host-left`/`end-occurrence`/`end-series` synchronization, and connection error handling.
5. **Phase 5 — Advanced Native Capabilities:** Configure Android foreground service + MediaProjection screen sharing + PiP + App Links (`assetlinks.json`), iOS ReplayKit Broadcast Extension (`com.faceonn.meet.broadcast`) + CallKit + PiP + Universal Links (`apple-app-site-association`), push notifications, live captions, and supported translation controls.
6. **Phase 6 — Testing & Hardening:** Unit tests (Jest), integration tests, backend tests, TypeScript & ESLint checks, accessibility & RTL audit, and performance profiling.
7. **Phase 7 — Store Readiness:** Release signing configs, ProGuard/R8, Info.plist privacy keys, PrivacyInfo.xcprivacy, Data Safety / Privacy Nutrition Label checklists, and final deliverables (`FACEONN_MOBILE_IMPLEMENTATION_REPORT.md`, `FACEONN_MOBILE_TEST_REPORT.md`, `FACEONN_MOBILE_RELEASE_CHECKLIST.md`).
