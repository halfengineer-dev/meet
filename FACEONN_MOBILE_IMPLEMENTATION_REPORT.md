# FACEONN — Mobile Implementation Report

**Date:** December 21, 2026  
**Workspace:** `/Users/sourav/Desktop/work/meet/mobile/faceonn-app/`  
**App Identifiers:** Android `com.faceonn.meet`, iOS `com.faceonn.meet` (plus ReplayKit extension `com.faceonn.meet.broadcast` / App Group `group.com.faceonn.meet.appgroup`)

---

## 1. Architecture Summary

Faceonn Mobile is implemented as a dedicated React Native CLI (`0.85.2`, React `19.2.3`, Hermes `0.16.0`, New Architecture) TypeScript application inside `mobile/faceonn-app/` that consumes the repository's existing Jitsi conferencing engine via `@jitsi/react-native-sdk` (`react-native-sdk/`).

- **No duplicated media engine:** `mobile/faceonn-app/react-native.config.js` and `mobile/faceonn-app/metro.config.js` link directly to `../../react-native-sdk` and run `prepare_sdk.js` in `postinstall`, avoiding any duplicate copy of `lib-jitsi-meet` or `react-native-webrtc`.
- **On-demand conference lifecycle:** `<JitsiMeeting />` is mounted exclusively inside `ActiveConferenceScreen.tsx` after backend authorization (`WaitingRoomScreen`) and hardware permission + stream preview checks (`PrejoinScreen`).
- **Centralized Claymorphism Design System:** Shared design tokens (`src/theme/tokens.ts`), Light/Dark/System theme resolver (`src/theme/themes.ts`, `src/theme/useTheme.ts`), and reusable Claymorphism components (`ClayCard`, `ClayButton`, `ClayInput`, `Avatar`, `Badge`, `ScreenContainer`, `HeaderBar`, `Skeleton`, `EmptyState`, `OfflineBanner`).

---

## 2. Files Created & Modified by Phase

### Phase 0 — Repository & Architecture Audit
- Created [FACEONN_MOBILE_ARCHITECTURE_AUDIT.md](file:///Users/sourav/Desktop/work/meet/FACEONN_MOBILE_ARCHITECTURE_AUDIT.md).

### Phase 1 — Mobile Foundation (`mobile/faceonn-app/`)
- Project & tooling config:
  - [package.json](file:///Users/sourav/Desktop/work/meet/mobile/faceonn-app/package.json), [.npmrc](file:///Users/sourav/Desktop/work/meet/mobile/faceonn-app/.npmrc), [tsconfig.json](file:///Users/sourav/Desktop/work/meet/mobile/faceonn-app/tsconfig.json), [babel.config.js](file:///Users/sourav/Desktop/work/meet/mobile/faceonn-app/babel.config.js), [metro.config.js](file:///Users/sourav/Desktop/work/meet/mobile/faceonn-app/metro.config.js), [react-native.config.js](file:///Users/sourav/Desktop/work/meet/mobile/faceonn-app/react-native.config.js), [.gitignore](file:///Users/sourav/Desktop/work/meet/mobile/faceonn-app/.gitignore)
  - [index.js](file:///Users/sourav/Desktop/work/meet/mobile/faceonn-app/index.js), [App.tsx](file:///Users/sourav/Desktop/work/meet/mobile/faceonn-app/App.tsx)
- Environment, logging, storage & API client:
  - [src/config/env.ts](file:///Users/sourav/Desktop/work/meet/mobile/faceonn-app/src/config/env.ts) (`development`, `staging`, `production` environments; production strictly pinned to `https://faceonn.com`)
  - [src/utils/logger.ts](file:///Users/sourav/Desktop/work/meet/mobile/faceonn-app/src/utils/logger.ts) (diagnostic ring buffer with automatic redaction of tokens, passwords, passcodes, and JWTs)
  - [src/storage/secureStorage.ts](file:///Users/sourav/Desktop/work/meet/mobile/faceonn-app/src/storage/secureStorage.ts) (`react-native-keychain` Keychain / Android Keystore storage for `accessToken` + `refreshToken`)
  - [src/storage/preferencesStorage.ts](file:///Users/sourav/Desktop/work/meet/mobile/faceonn-app/src/storage/preferencesStorage.ts) (`react-native-mmkv` for non-sensitive preferences)
  - [src/api/client.ts](file:///Users/sourav/Desktop/work/meet/mobile/faceonn-app/src/api/client.ts) (Axios client with `X-Client-Type: mobile`, single-flight `performSingleFlightRefresh()`, error normalization, and session invalidation bridge)
  - [src/api/types.ts](file:///Users/sourav/Desktop/work/meet/mobile/faceonn-app/src/api/types.ts), [src/api/queryClient.ts](file:///Users/sourav/Desktop/work/meet/mobile/faceonn-app/src/api/queryClient.ts)
  - Service modules: [authService.ts](file:///Users/sourav/Desktop/work/meet/mobile/faceonn-app/src/api/authService.ts), [meetingService.ts](file:///Users/sourav/Desktop/work/meet/mobile/faceonn-app/src/api/meetingService.ts), [calendarService.ts](file:///Users/sourav/Desktop/work/meet/mobile/faceonn-app/src/api/calendarService.ts), [invitationService.ts](file:///Users/sourav/Desktop/work/meet/mobile/faceonn-app/src/api/invitationService.ts), [notificationService.ts](file:///Users/sourav/Desktop/work/meet/mobile/faceonn-app/src/api/notificationService.ts), [supportService.ts](file:///Users/sourav/Desktop/work/meet/mobile/faceonn-app/src/api/supportService.ts)
- State, Theme, i18n, UI Primitives & Error Boundary:
  - [src/store/useAuthStore.ts](file:///Users/sourav/Desktop/work/meet/mobile/faceonn-app/src/store/useAuthStore.ts), [src/store/useMeetingStore.ts](file:///Users/sourav/Desktop/work/meet/mobile/faceonn-app/src/store/useMeetingStore.ts), [src/store/usePreferencesStore.ts](file:///Users/sourav/Desktop/work/meet/mobile/faceonn-app/src/store/usePreferencesStore.ts), [src/store/useDeviceStore.ts](file:///Users/sourav/Desktop/work/meet/mobile/faceonn-app/src/store/useDeviceStore.ts)
  - [src/theme/tokens.ts](file:///Users/sourav/Desktop/work/meet/mobile/faceonn-app/src/theme/tokens.ts), [src/theme/themes.ts](file:///Users/sourav/Desktop/work/meet/mobile/faceonn-app/src/theme/themes.ts), [src/theme/useTheme.ts](file:///Users/sourav/Desktop/work/meet/mobile/faceonn-app/src/theme/useTheme.ts)
  - [src/i18n/index.ts](file:///Users/sourav/Desktop/work/meet/mobile/faceonn-app/src/i18n/index.ts), [src/i18n/useAppTranslation.ts](file:///Users/sourav/Desktop/work/meet/mobile/faceonn-app/src/i18n/useAppTranslation.ts), `src/i18n/locales/{en,hi,es,ar}.json` (including RTL toggle for Arabic)
  - [src/components/common/ErrorBoundary.tsx](file:///Users/sourav/Desktop/work/meet/mobile/faceonn-app/src/components/common/ErrorBoundary.tsx)
  - `src/components/ui/`: `ClayCard.tsx`, `ClayButton.tsx`, `ClayInput.tsx`, `Avatar.tsx`, `Badge.tsx`, `ScreenContainer.tsx`, `HeaderBar.tsx`, `Skeleton.tsx`, `EmptyState.tsx`, `OfflineBanner.tsx`

### Phase 2 — Backend Mobile Contract & Authentication Screens
- **Backend Additions (minimal & backwards-compatible with web):**
  - [backend/src/db/migrations/003_mobile_support.sql](file:///Users/sourav/Desktop/work/meet/backend/src/db/migrations/003_mobile_support.sql) (`user_push_devices`, `user_notification_reads`)
  - [backend/src/db/repositories/mobile-repository.ts](file:///Users/sourav/Desktop/work/meet/backend/src/db/repositories/mobile-repository.ts) (PostgreSQL + in-memory fallback)
  - [backend/src/db/repositories/user-repository.ts](file:///Users/sourav/Desktop/work/meet/backend/src/db/repositories/user-repository.ts) (added `avatar_url` update support)
  - [backend/src/db/repositories/invitation-repository.ts](file:///Users/sourav/Desktop/work/meet/backend/src/db/repositories/invitation-repository.ts) (added `findById`, `listByEmail`)
  - [backend/src/auth/auth-service.ts](file:///Users/sourav/Desktop/work/meet/backend/src/auth/auth-service.ts) (added `updateProfile`, `changePassword` with Argon2id verification + password policy + security event logging)
  - [backend/src/routes/auth-routes.ts](file:///Users/sourav/Desktop/work/meet/backend/src/routes/auth-routes.ts) (`X-Client-Type: mobile` refresh token delivery on `/login` and `/refresh` while keeping browser flows cookie-only; added `PATCH /api/auth/me` and `POST /api/auth/change-password`)
  - [backend/src/routes/meeting-routes.ts](file:///Users/sourav/Desktop/work/meet/backend/src/routes/meeting-routes.ts) (added `GET /api/meetings/invitations/received` and `POST /api/meetings/invitations/:invitationId/respond`)
  - [backend/src/routes/notification-routes.ts](file:///Users/sourav/Desktop/work/meet/backend/src/routes/notification-routes.ts) (`GET /api/notifications`, `POST /api/notifications/:id/read`, `POST /api/notifications/read-all`, `POST /api/notifications/devices`, `DELETE /api/notifications/devices/:token`)
  - [backend/src/routes/support-routes.ts](file:///Users/sourav/Desktop/work/meet/backend/src/routes/support-routes.ts) (`GET /api/support/tickets`, `POST /api/support/tickets`)
  - [backend/src/server/http.ts](file:///Users/sourav/Desktop/work/meet/backend/src/server/http.ts) (mounted `/api/notifications` and `/api/support`)
- **Mobile Auth & Onboarding Screens (`src/screens/auth/`):**
  - `SplashScreen.tsx` (Screen 1), `WelcomeScreen.tsx` (Screen 2), `OnboardingScreen.tsx` (Screen 3), `PermissionsIntroScreen.tsx` (Screen 4), `LoginScreen.tsx` (Screen 5), `RegisterScreen.tsx` (Screen 6 — handles backend `403 SIGNUP_DISABLED` truthfully), `ForgotPasswordScreen.tsx` (Screen 7 — reflects administrator-managed password reset policy), `ResetPasswordScreen.tsx` (Screen 8), `AccountVerificationScreen.tsx` (Screen 9).

### Phase 3 — Main Application, Scheduling, Calendar, Contacts & Profile Screens
- Navigation: [src/navigation/types.ts](file:///Users/sourav/Desktop/work/meet/mobile/faceonn-app/src/navigation/types.ts), [src/navigation/MainTabNavigator.tsx](file:///Users/sourav/Desktop/work/meet/mobile/faceonn-app/src/navigation/MainTabNavigator.tsx), [src/navigation/RootNavigator.tsx](file:///Users/sourav/Desktop/work/meet/mobile/faceonn-app/src/navigation/RootNavigator.tsx)
- Home & Search (`src/screens/home/`): `HomeScreen.tsx` (Screens 11 & 14), `NotificationsScreen.tsx` (Screen 12), `MeetingSearchScreen.tsx` (Screen 13)
- Meetings & Scheduling (`src/screens/meetings/`): `StartInstantMeetingScreen.tsx` (Screen 15), `JoinMeetingScreen.tsx` (Screen 16), `ScheduleMeetingScreen.tsx` (Screens 17 & 18), `InviteParticipantsScreen.tsx` (Screen 19), `MeetingCreatedScreen.tsx` (Screen 20), `MeetingDetailsScreen.tsx` (Screens 21 & 23), `EditMeetingScreen.tsx` (Screen 22), `MeetingsScreen.tsx` (Screens 24 & 39), `OccurrenceDetailsScreen.tsx` (Screen 25)
- Calendar & Contacts (`src/screens/calendar/`, `src/screens/contacts/`): `CalendarScreen.tsx` (Screen 40), `ContactsScreen.tsx` (Screen 41), `InvitationsScreen.tsx` (Screen 42)
- Profile & Settings (`src/screens/profile/`): `ProfileScreen.tsx` (Screen 43), `EditProfileScreen.tsx` (Screen 44), `AppSettingsScreen.tsx` (Screen 45), `AudioSettingsScreen.tsx` (Screen 46), `VideoSettingsScreen.tsx` (Screen 47), `NotificationSettingsScreen.tsx` (Screen 48), `PrivacySecurityScreen.tsx` (Screen 49), `HelpSupportScreen.tsx` (Screen 50), `AboutFaceonnScreen.tsx` (Screen 51)

### Phase 4 & 5 — Native Conferencing, Jitsi SDK Fixes & Platform Capabilities
- **Shared Jitsi Native SDK Fixes:**
  - [react/features/chat/components/native/ChatButton.ts](file:///Users/sourav/Desktop/work/meet/react/features/chat/components/native/ChatButton.ts) & [react/features/toolbox/constants.ts](file:///Users/sourav/Desktop/work/meet/react/features/toolbox/constants.ts): Restored native in-meeting chat button gated by `CHAT_ENABLED` flag and `isChatDisabled(state)` (JWT `in-meeting-chat` claim), without altering web behavior.
  - [react/features/polls/components/ClosePollDialog.native.tsx](file:///Users/sourav/Desktop/work/meet/react/features/polls/components/ClosePollDialog.native.tsx): Added missing native companion for `ClosePollDialog.web.tsx` imported by `polls/hooks.any.ts` so Metro native bundling resolves cleanly.
- **Mobile Meeting Flow (`src/screens/meeting/` & `src/services/`):**
  - `WaitingRoomScreen.tsx` (Screen 28 — backend `/public-info`, Socket.IO lifecycle, 5s fallback polling, host pre-start, guest join, passcode gate)
  - `PrejoinScreen.tsx` (Screen 26 — `react-native-webrtc` camera preview, mic/cam mute, flip camera, audio output routing, network status, releases preview camera stream before mounting `<JitsiMeeting />`)
  - `DevicePermissionErrorScreen.tsx` (Screen 27)
  - `ActiveConferenceScreen.tsx` (Screens 29–36 — mounts `<JitsiMeeting />` with backend JWT + isolated room + `host-joined`/`host-left`/`end-occurrence`/`end-series` sync + Android hardware back leave confirmation)
  - `MeetingEndedScreen.tsx` (Screen 37)
  - `ConnectionErrorScreen.tsx` (Screen 38)
  - [src/services/meetingSocketService.ts](file:///Users/sourav/Desktop/work/meet/mobile/faceonn-app/src/services/meetingSocketService.ts), [src/services/notificationManager.ts](file:///Users/sourav/Desktop/work/meet/mobile/faceonn-app/src/services/notificationManager.ts), [src/services/permissionsService.ts](file:///Users/sourav/Desktop/work/meet/mobile/faceonn-app/src/services/permissionsService.ts), [src/utils/deepLink.ts](file:///Users/sourav/Desktop/work/meet/mobile/faceonn-app/src/utils/deepLink.ts), [src/stubs/optionalSdkStubs.ts](file:///Users/sourav/Desktop/work/meet/mobile/faceonn-app/src/stubs/optionalSdkStubs.ts), [src/types/jitsi-sdk.d.ts](file:///Users/sourav/Desktop/work/meet/mobile/faceonn-app/src/types/jitsi-sdk.d.ts)
- **Native Android & iOS Integration:**
  - Android: [android/build.gradle](file:///Users/sourav/Desktop/work/meet/mobile/faceonn-app/android/build.gradle), [android/app/build.gradle](file:///Users/sourav/Desktop/work/meet/mobile/faceonn-app/android/app/build.gradle), [AndroidManifest.xml](file:///Users/sourav/Desktop/work/meet/mobile/faceonn-app/android/app/src/main/AndroidManifest.xml) (`JMOngoingConferenceService` FGS, MediaProjection/microphone/playback FGS permissions, PiP `supportsPictureInPicture`, App Links `https://faceonn.com` & `https://meet.faceonn.com`, `faceonn://`), [MainApplication.kt](file:///Users/sourav/Desktop/work/meet/mobile/faceonn-app/android/app/src/main/java/com/faceonn/meet/MainApplication.kt) (`enableMediaProjectionService = true`), [MainActivity.kt](file:///Users/sourav/Desktop/work/meet/mobile/faceonn-app/android/app/src/main/java/com/faceonn/meet/MainActivity.kt), [proguard-rules.pro](file:///Users/sourav/Desktop/work/meet/mobile/faceonn-app/android/app/proguard-rules.pro).
  - iOS: [ios/Podfile](file:///Users/sourav/Desktop/work/meet/mobile/faceonn-app/ios/Podfile), [ios/Faceonn/Info.plist](file:///Users/sourav/Desktop/work/meet/mobile/faceonn-app/ios/Faceonn/Info.plist), [ios/Faceonn/AppDelegate.swift](file:///Users/sourav/Desktop/work/meet/mobile/faceonn-app/ios/Faceonn/AppDelegate.swift), [ios/Faceonn/Faceonn.entitlements](file:///Users/sourav/Desktop/work/meet/mobile/faceonn-app/ios/Faceonn/Faceonn.entitlements), `ios/FaceonnBroadcastExtension/*` (ReplayKit Broadcast Upload Extension configured for `group.com.faceonn.meet.appgroup`), and `store-config/{apple-app-site-association,assetlinks.json}`.

---

## 3. Dependencies Added in `mobile/faceonn-app/`
- **Core Jitsi SDK peer/runtime parity (matching root `package.json`):** React `19.2.3`, React Native `0.85.2`, `@react-navigation/{native,stack,bottom-tabs,elements,material-top-tabs}` `7.x`, `react-native-webrtc` `124.0.8`, `lib-jitsi-meet` `v2288.0.0+c7e14fff`, `react-native-gesture-handler` `3.2.1`, `react-native-screens` `4.23.0`, `react-native-safe-area-context` `5.9.1`, `react-native-svg` `15.15.5`, `react-native-svg-transformer` `1.2.0`, `react-native-worklets-core`, `react-native-background-timer`, `react-native-calendar-events`, `react-native-default-preference`, `react-native-orientation-locker`, `react-native-sound`, `react-native-device-info`, `react-native-pager-view`, `react-native-paper`, `react-native-performance`, `react-native-splash-view`, `react-native-video`, `react-native-webview`, `@react-native-community/netinfo`, `@react-native-clipboard/clipboard`, `dayjs`, `i18next`, `react-i18next`, `events`, `process`, `react-native-youtube-iframe`.
- **Faceonn App Libraries:** `zustand` `^5.0.2`, `@tanstack/react-query` `^5.62.0`, `axios` `^1.7.9`, `socket.io-client` `^4.8.4`, `react-hook-form` `^7.54.2`, `@hookform/resolvers` `^3.9.1`, `zod` `^3.24.1`, `react-native-keychain` `^11.0.0`, `react-native-mmkv` `3.3.3`, `react-native-permissions` `^5.7.1`, `@notifee/react-native` `9.1.8`, `lucide-react-native` `^1.94.0`.

---

## 4. API Endpoints Integrated
- **Auth:** `POST /api/auth/login`, `POST /api/auth/refresh`, `POST /api/auth/logout`, `POST /api/auth/register` (handles `403 SIGNUP_DISABLED`), `GET /api/auth/me`, `PATCH /api/auth/me`, `POST /api/auth/change-password`, `GET /api/auth/sessions`, `DELETE /api/auth/sessions/:id`
- **Meetings & Lifecycle:** `GET /api/meetings/turn-config`, `GET /api/meetings/:roomId/public-info`, `POST /api/meetings/:roomId/guest-join`, `POST /api/meetings`, `POST /api/meetings/schedule`, `GET /api/meetings`, `GET /api/meetings/upcoming`, `GET /api/meetings/past`, `GET /api/meetings/:id`, `PATCH /api/meetings/:id`, `GET /api/meetings/:id/occurrences`, `PATCH /api/meetings/:id/occurrences/:occurrenceId`, `POST /api/meetings/:id/start`, `POST /api/meetings/:id/occurrences/:occurrenceId/start`, `POST /api/meetings/:id/host-joined`, `POST /api/meetings/:id/host-left`, `POST /api/meetings/:id/end-occurrence`, `POST /api/meetings/:id/end-series`, `POST /api/meetings/:id/cancel`, `POST /api/meetings/:id/occurrences/:occurrenceId/cancel`, `GET /api/meetings/:id/calendar.ics`, `GET /api/meetings/users/search`, `POST /api/meetings/:roomId/join`, `GET /api/meetings/:roomId/token`
- **Invitations, Notifications & Support:** `POST /api/meetings/:id/invitations`, `DELETE /api/meetings/:id/invitations/:invitationId`, `GET /api/meetings/invitations/received`, `POST /api/meetings/invitations/:invitationId/respond`, `GET /api/notifications`, `POST /api/notifications/:id/read`, `POST /api/notifications/read-all`, `POST /api/notifications/devices`, `DELETE /api/notifications/devices/:token`, `GET /api/support/tickets`, `POST /api/support/tickets`
