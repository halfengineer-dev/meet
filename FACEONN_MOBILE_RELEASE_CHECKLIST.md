# FACEONN — App Store & Google Play Release Checklist

**Application:** Faceonn (`com.faceonn.meet`)  
**Target Platforms:** Android (`minSdk 26`, `targetSdk 35`) & iOS (`15.1+`)  
**Status:** Build pipelines & native capabilities configured; release signing credentials, store assets, and physical device QA required before submission.

---

## 1. Google Play Store Readiness (Android)

### Completed in Repository
- [x] **Application ID:** `com.faceonn.meet` configured in [android/app/build.gradle](file:///Users/sourav/Desktop/work/meet/mobile/faceonn-app/android/app/build.gradle) and [AndroidManifest.xml](file:///Users/sourav/Desktop/work/meet/mobile/faceonn-app/android/app/src/main/AndroidManifest.xml).
- [x] **Version Code & Name:** `versionCode 1`, `versionName "1.0.0"` configured.
- [x] **Release ProGuard / R8:** `enableProguardInReleaseBuilds = true`, `shrinkResources true`, and keep rules in [proguard-rules.pro](file:///Users/sourav/Desktop/work/meet/mobile/faceonn-app/android/app/proguard-rules.pro) protecting Jitsi SDK, WebRTC, Notifee, MMKV, Keychain, and Worklets.
- [x] **Externalized Release Signing:** Configured `keystore.properties` / `FACEONN_UPLOAD_*` environment variables in `android/app/build.gradle` (ignored by `.gitignore`; no signing keys committed).
- [x] **Permissions & Foreground Services:** `CAMERA`, `RECORD_AUDIO`, `MODIFY_AUDIO_SETTINGS`, `BLUETOOTH_CONNECT`, `POST_NOTIFICATIONS`, `FOREGROUND_SERVICE_MICROPHONE`, `FOREGROUND_SERVICE_MEDIA_PLAYBACK`, `FOREGROUND_SERVICE_MEDIA_PROJECTION`, `JMOngoingConferenceService`, `WebRTCModuleOptions.enableMediaProjectionService = true`, and `supportsPictureInPicture = true`.
- [x] **App Links Template:** `intent-filter android:autoVerify="true"` for `faceonn.com` and `meet.faceonn.com` + [store-config/assetlinks.json](file:///Users/sourav/Desktop/work/meet/mobile/faceonn-app/store-config/assetlinks.json).

### Operator Actions Required Before Play Console Upload
- [ ] Generate upload keystore (`keytool -genkeypair ...`) outside Git and configure `mobile/faceonn-app/android/keystore.properties` or CI `FACEONN_UPLOAD_*` env vars.
- [ ] Replace `REPLACE_WITH_RELEASE_KEYSTORE_SHA256_FINGERPRINT` in `assetlinks.json` and deploy it at `https://faceonn.com/.well-known/assetlinks.json` (and `meet.faceonn.com`).
- [ ] Add `mobile/faceonn-app/android/app/google-services.json` from Firebase Console (kept out of Git) if using FCM push delivery.
- [ ] Generate adaptive launcher icons (`mipmap-*`) from `images/faceonn-neon-logo.png`.
- [ ] Build signed Play Store bundle: `cd mobile/faceonn-app/android && ./gradlew bundleRelease`.
- [ ] Complete Play Console **Data Safety** form (Account info: Name/Email for auth; Audio/Video/Messages transmitted encrypted in transit for live meetings via WebRTC/Jitsi; No third-party ad/analytics SDKs).

---

## 2. Apple App Store Readiness (iOS)

### Completed in Repository
- [x] **Bundle Identifier & Deployment Target:** `com.faceonn.meet`, iOS `15.1` (`IPHONEOS_DEPLOYMENT_TARGET = 15.1`) in `Faceonn.xcodeproj`.
- [x] **Privacy Usage Descriptions ([Info.plist](file:///Users/sourav/Desktop/work/meet/mobile/faceonn-app/ios/Faceonn/Info.plist)):** `NSCameraUsageDescription`, `NSMicrophoneUsageDescription`, `NSBluetoothAlwaysUsageDescription`, `NSCalendarsUsageDescription`, `NSLocalNetworkUsageDescription`, and `ITSAppUsesNonExemptEncryption = false`.
- [x] **Background Modes & Entitlements ([Faceonn.entitlements](file:///Users/sourav/Desktop/work/meet/mobile/faceonn-app/ios/Faceonn/Faceonn.entitlements)):** `audio`, `voip`, `fetch`, `remote-notification`, `aps-environment`, Associated Domains (`applinks:faceonn.com`, `applinks:meet.faceonn.com`), and App Group (`group.com.faceonn.meet.appgroup`).
- [x] **ReplayKit Broadcast Extension Sources:** Copied and configured `SampleHandler.swift`, `SampleUploader.swift`, `SocketConnection.swift`, `DarwinNotificationCenter.swift`, `Atomic.swift`, `Info.plist`, and `extension.entitlements` in `ios/FaceonnBroadcastExtension/` with `group.com.faceonn.meet.appgroup`.
- [x] **Universal Links Template:** [store-config/apple-app-site-association](file:///Users/sourav/Desktop/work/meet/mobile/faceonn-app/store-config/apple-app-site-association).
- [x] **Privacy Manifest:** `ios/Faceonn/PrivacyInfo.xcprivacy` aggregated cleanly via CocoaPods Privacy Manifest Aggregation.

### Operator Actions Required Before App Store Connect Upload
- [ ] Open `mobile/faceonn-app/ios/Faceonn.xcworkspace` in Xcode and set your Apple Developer **Team** & **Distribution Signing** for `Faceonn` (`com.faceonn.meet`).
- [ ] Add the **Broadcast Upload Extension** target (`com.faceonn.meet.broadcast`) in `Faceonn.xcodeproj` referencing the prepared files in `ios/FaceonnBroadcastExtension/` and link App Group `group.com.faceonn.meet.appgroup` in Apple Developer Portal.
- [ ] Link `Faceonn/Faceonn.entitlements` in Xcode Build Settings (`CODE_SIGN_ENTITLEMENTS`) and configure APNs Push Notification key/certificate.
- [ ] Replace `REPLACE_APPLE_TEAM_ID` in `apple-app-site-association` and host it at `https://faceonn.com/.well-known/apple-app-site-association`.
- [ ] Generate AppIcon set in `ios/Faceonn/Images.xcassets/AppIcon.appiconset` from `images/faceonn-neon-logo.png`.
- [ ] Complete App Store Connect **App Privacy** nutrition labels (Contact Info: Name/Email linked to user for account auth; no cross-app tracking).
- [ ] Run real-device verification checklist from `FACEONN_MOBILE_TEST_REPORT.md`, then archive and upload via Xcode Organizer / Transporter.
