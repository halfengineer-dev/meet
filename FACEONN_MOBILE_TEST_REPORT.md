# FACEONN — Mobile Test Report

**Date:** December 21, 2026  
**Scope:** Automated unit, integration, API contract, Metro bundler, TypeScript, ESLint, Android Gradle, and iOS Xcode build verification across `backend/` and `mobile/faceonn-app/`.

---

## 1. Executed Automated Test & Build Matrix

| Suite / Check | Command | Scope & Results | Status |
|---|---|---|---|
| **Backend Vitest Suite** | `cd backend && npm test` | 9 / 9 files, **72 / 72 tests passed** (`auth.test.ts`, `frontend-auth.test.ts`, `meetings.test.ts`, `scheduling.test.ts`, `lifecycle.test.ts`, `host-entry-guard.test.ts`, `admin-enterprise.test.ts`, `socket.test.ts`, `mobile-api.test.ts`) | **PASSED** |
| **Backend TypeScript Build** | `cd backend && npm run build` | Compiled all backend sources + copied SQL migrations cleanly | **PASSED** |
| **Mobile Jest Suite** | `cd mobile/faceonn-app && npx jest --watchman=false` | 5 / 5 suites, **10 / 10 tests passed** (`App.test.tsx`, `deepLink.test.ts`, `logger.test.ts`, `authClientAndStore.test.ts`, `meetingStoreAndEnv.test.ts`) with mocked native modules (`react-native-keychain`, `react-native-mmkv`, `@notifee/react-native`, `react-native-permissions`, `react-native-webrtc`, `@jitsi/react-native-sdk`) | **PASSED** |
| **Mobile TypeScript Check** | `cd mobile/faceonn-app && npm run typecheck` | `tsc --noEmit` across all `src/`, `App.tsx`, `index.js`, `__tests__/` — **0 errors** | **PASSED** |
| **Mobile ESLint Check** | `cd mobile/faceonn-app && npm run lint -- --quiet` | **0 errors** | **PASSED** |
| **Root Web TypeScript Check** | `npm run tsc:web` | Verified existing Faceonn web app unaffected — **0 errors** | **PASSED** |
| **Metro Production Bundles** | `npx react-native bundle` (Android & iOS) | Built `index.android.bundle` (26 assets) and `main.jsbundle` (22 assets) with `@jitsi/react-native-sdk`, SVGs, and polyfills | **PASSED** |
| **Android Debug Build** | `cd mobile/faceonn-app/android && JAVA_HOME=/Library/Java/JavaVirtualMachines/zulu-17.jdk/Contents/Home ./gradlew assembleDebug` | 960 tasks executed (`BUILD SUCCESSFUL` in 9m 23s) including `:jitsi_react-native-sdk`, `react-native-webrtc`, `react-native-mmkv`, `react-native-keychain`, `notifee_react-native` | **PASSED** |
| **iOS CocoaPods Install** | `cd mobile/faceonn-app/ios && pod install` | 105 pods installed (`jitsi-meet-rnsdk`, `JitsiWebRTC`, `react-native-webrtc`, `RNKeychain`, `RNNotifee`, `react-native-mmkv`, etc.) | **PASSED** |
| **iOS Simulator Build** | `cd mobile/faceonn-app/ios && xcodebuild -workspace Faceonn.xcworkspace -scheme Faceonn -configuration Debug -destination 'generic/platform=iOS Simulator' CODE_SIGNING_ALLOWED=NO build` | 113 targets compiled and linked (`** BUILD SUCCEEDED **`) | **PASSED** |

---

## 2. Mobile API Contract Tests Added ([backend/tests/mobile-api.test.ts](file:///Users/sourav/Desktop/work/meet/backend/tests/mobile-api.test.ts))
1. **Mobile Refresh Token Contract:** Verified `POST /api/auth/login` without `X-Client-Type: mobile` omits `refreshToken` from JSON body (preserving browser HttpOnly cookie security), while `X-Client-Type: mobile` returns `refreshToken` and `POST /api/auth/refresh` rotates it.
2. **Self-Service Profile & Password:** Verified `PATCH /api/auth/me` updates display name and `POST /api/auth/change-password` rejects wrong current password (`400`) and updates password when valid (`200`).
3. **Received Invitations:** Verified `GET /api/meetings/invitations/received` and `POST /api/meetings/invitations/:id/respond` (`accepted` / `declined`).
4. **Notifications, Push Devices & Support Tickets:** Verified `GET /api/notifications`, `POST /api/notifications/:id/read`, `POST /api/notifications/devices`, `POST /api/support/tickets`, and `GET /api/support/tickets`.

---

## 3. Remaining Manual / Real-Device QA Required Before Store Submission
The following scenarios require physical Android and iOS devices connected to the live `https://faceonn.com` Jitsi stack (Prosody, JVB, Jigasi Whisper/LibreTranslate, Coturn) and cannot be completed in a headless build environment:
1. Live 2-party & multi-party audio/video calls over Wi-Fi and cellular networks.
2. Hardware Bluetooth headset routing & call audio focus transitions (incoming GSM/FaceTime interruption on iOS CallKit / Android AudioManager).
3. Android `MediaProjection` screen sharing and iOS ReplayKit Broadcast Extension (`FaceonnBroadcastExtension`) screen sharing on physical iOS hardware (ReplayKit broadcast picker is unsupported on iOS Simulator).
4. Android & iOS Picture-in-Picture transitions and background-to-foreground audio continuity.
5. Push notification delivery via configured Firebase Cloud Messaging (`google-services.json`) / APNs certificates when app is terminated, backgrounded, or active.
6. Live captions (`faceonn-whisper`) and audio translation UI against live Jigasi conferences.
7. Universal Links (`apple-app-site-association`) and Android App Links (`assetlinks.json`) verification once deployed under `https://faceonn.com/.well-known/`.
8. Signed release `.aab` (`./gradlew bundleRelease`) and Xcode `.ipa` archive (`xcodebuild archive`) with production signing credentials.
