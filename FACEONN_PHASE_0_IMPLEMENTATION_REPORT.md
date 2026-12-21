# Faceonn Phase 0 — Jitsi Foundation, WebRTC Stability & Security Implementation Report

**Integration Branch:** `phase-0/jitsi-foundation-security`  
**Baseline Commit:** `9cdfdc70a` (backup branch created at `backup/pre-phase0-9cdfdc70a`)  
**Upstream Baseline:** `63f2b2713a2fe220d8dbab075e70eb2856257916`  
**Status:** Foundation, WebRTC, and security changes implemented and verified against automated builds, static checks, and the 66-test backend suite. Manual cross-browser / hardware / live ICE staging verification remains pending deployment to staging.

---

## 1. Executive Summary

Phase 0 upgrades Faceonn's underlying media engine (`lib-jitsi-meet` from `v2214.0.0+d18b02a4` to `v2288.0.0+c7e14fff`), hardens DOM/i18n and JWT/config security (`dompurify` `3.5.0`, non-HTML `TranslationWithMarkup` rendering, WatchRTC URL override removal, JWT state reset on token swap, E2EE max-mode fix, Prosody stanza/token/room-pattern hardening), and ports targeted upstream WebRTC and virtual-background stability fixes.

All custom Faceonn application code—including routing, refresh-token auth, meeting/occurrence lifecycle, host-in-room guards, Enterprise Admin APIs, `FakeParticipant.LoadTest`, `Prejoin.tsx`, `PreMeetingScreen.tsx`, `EndConferenceButton.tsx`, and `WelcomePage.web.tsx`—was preserved intact without overwriting.

---

## 2. Changes Implemented

### A. `lib-jitsi-meet` Foundation Upgrade (`v2214.0.0+d18b02a4` → `v2288.0.0+c7e14fff`)
- Updated `package.json`, `package-lock.json`, and rebuilt deployed bundle artifacts in `libs/` via `make deploy`.
- Updated `react/features/base/lib-jitsi-meet/index.ts` to re-export `JitsiMediaConnectivityStatus` and `JitsiMediaRecovery`.
- **Key upstream LJM improvements absorbed (`d18b02a4..c7e14fff`):**
  - **Media Connectivity Monitoring & ICE Recovery:** Added ICE connectivity monitoring (`e864d72`), configurable JVB ICE failure recovery (`19e6528`), ICE retry counter reset after stable recovery (`452ea99`), and P2P ICE server preservation when room metadata / extdisco returns no services (`5f608d9`).
  - **SDP / SSRC Correctness:** Exact SSRC token matching in `removeGroupsWithSSRC` (`530b7bc`, `#3208`) and exact SDP value matching instead of prefix/substring matching (`24acdeb`, `#3209`).
  - **XMPP Namespace & Protocol Hardening:** Read message body (`4dc1516`) and subject changes (`bf7133a`, `45202e5`) strictly in the message namespace; match room elements by their own namespace (`9b1c506`); always handle unavailable presence (`4062365`); redact token in keep-alive failure logs (`#3124`).
  - **Track / Codec / Effect Lifecycle:** Notify stream effects via `dispose()` when removed from a `JitsiLocalTrack` (`41cb6b8`, `#3218`); re-evaluate streaming status on signaling mute across all browsers (`4233135`, `#3210`); avoid VP9 send on Firefox 154–162 (`0af20c0`); avoid AV1 switch on CPU-limited mobile (`d0a6d27`).
  - **Prototype-Free Participant Maps & Dependency Security:** Prototype-free state maps (`c7e14ff`), E2EE mimeType handling (`7c42d72`), and updated LJM `ws`/`engine.io`/`socket.io-adapter` (`30dac10`).

### B. WebRTC & Media Reliability Improvements
1. **Media Connectivity User Notifications (`57952ee`):**
   - Added `react/features/media-connectivity/middleware.ts`, registered in `react/features/app/middlewares.any.ts`, with `MEDIA_CONNECTIVITY_NOTIFICATION_ID` in `react/features/notifications/constants.ts`, `lang/main.json` (`notify.mediaConnectivity*`), and `config.js` documentation comments.
   - Surfaces delayed warnings (5s timer) when media connectivity stays `AT_RISK`, `DEGRADED` (TCP fallback), `FAILED`, or `INTERRUPTED`, and confirms restoration on `ACTIVE`.
2. **Microphone Replacement & Failed Track Cleanup (`fcc701e`, `#18172`):**
   - Updated `_onDeviceListChanged` in `conference.js` so the active microphone track is kept alive until replacement creation succeeds; newly created tracks that fail replacement are disposed cleanly.
3. **Bluetooth / Audio Settings Preview Cleanup (`9ffd069`, `#17667`):**
   - Updated `react/features/settings/components/web/audio/AudioSettingsContent.tsx` to track preview audio tracks in `audioTracksRef` so unmount disposal releases tracks created asynchronously while switching away or closing the dialog.
4. **No-Data-From-Source Audio & Video Recovery (`b5c6253`):**
   - Generalized `showNoDataFromSourceVideoError` → `showNoDataFromSourceError` in `react/features/base/tracks/actions.any.ts` and updated `react/features/base/tracks/middleware.web.ts` so mute clears pending no-data timers/notifications and unmuted audio/video tracks receive no-data warnings cleanly.
5. **Reliable Page Unload & Prejoin URL Param Guard (`4807ff4`, `d6ac415`):**
   - Added `getPageUnloadEventName` (`pagehide` when supported, else `beforeunload`) in `react/features/base/config/functions.any.ts` and wired `_getUnloadHandlerOptions` (`capture: true`) in `react/features/base/conference/middleware.any.ts`.
   - Fixed `setConfigFromURLParams` in `react/features/base/config/functions.any.ts` to properly apply `#config.prejoinConfig.enabled`.
6. **Virtual Background Worker Lifecycle, Safari Compatibility & Effect Serialization:**
   - **Device & Blur Capability Gating (`c53bcfc`):** Added `isVirtualBackgroundSupported` and `isBackgroundTypeSupported` in `react/features/virtual-background/functions.ts` so V2 image backgrounds are allowed on Safari while CSS-blur thumbnails remain hidden when canvas filters are unsupported. Wired into `VideoBackgroundButton.ts`, `hooks.ts`, `SettingsDialog.tsx`, `VideoSettingsContent.tsx`, `VirtualBackgrounds.tsx`, `actions.ts`, and `stream-effects/virtual-background/index.ts`.
   - **Effect Serialization & Disposal (`ec47fab`, `e4abf59`, `c53bcfc`):** Added per-track promise queueing (`queueEffectChange`), `track.disposed` guard, and `backgroundEffectFailed` in `react/features/virtual-background/actions.ts`; added `dispose()` to `JitsiStreamBackgroundEffect` and deduplicated concurrent `init()` calls in `BackgroundFrameProcessor.ts`; passed `devices` into `loadEffects(store, options.devices)` in `react/features/base/tracks/functions.web.ts` and `loadEffects.web.ts` so screen-sharing does not needlessly initialize VB workers and rejected `createLocalTracks` calls dispose eagerly created effects.
   - **Worker & Pipeline Stability (`a6b1bd9`, `6db1b14`, `36d4c1c`):** Exited `InsertableStreamsPipeline` write loop cleanly when `InvalidStateError` closes the writer; stopped worker and tripped passthrough even without an owner callback in `BackgroundFrameProcessor._checkFailureThreshold()`; fixed `0x0` in-flight frame guard in `JitsiStreamBackgroundEffect`; added cover-aspect-ratio cropping (`react/features/stream-effects/virtual-background/utils.ts`); fixed uploaded image aspect-ratio preservation (`resizeImage`) and rapid/quota functional state updates in `VirtualBackgrounds.tsx` & `UploadImageButton.tsx`; added `react/features/virtual-background/middleware.web.ts` (registered in `app/middlewares.web.ts`) and V2 startup/failure analytics (`AnalyticsEvents.ts`, `DeviceTierDetector.ts`).

### C. Security & i18n Hardening
1. **DOMPurify Dependency Upgrade:** Upgraded `dompurify` from `3.4.12` to `3.5.0` in `package.json` / `package-lock.json`.
2. **WatchRTC URL Override Removal (`bbed240`, `#18571`):**
   - Removed `'analytics.watchRTCEnabled'`, `'watchRTCConfigParams.rtcApiKey'`, and `'watchRTCConfigParams.rtcToken'` from `react/features/base/config/configWhitelist.ts` so meeting URL hash parameters cannot redirect WatchRTC telemetry.
3. **JWT Participant & Metadata Reset on Token Swap (`78e5309`, `#18760`):**
   - Updated `react/features/base/jwt/middleware.any.ts` to reset stale `callee`, `group`, `issuer`, `server`, `tenant`, `user`, `features`, and `jwtId` claims when `SET_JWT` swaps or clears a token.
4. **E2EE Max-Mode Threshold Fix (`3652d82`, `#18859`):**
   - Fixed inverted `!enabled` check to `enabled` in `react/features/e2ee/middleware.ts` so E2EE disables when the participant threshold is exceeded.
5. **Non-HTML i18n Rendering & SVG Data-Attr Hardening (`ee45ad6`):**
   - Replaced HTML string rendering and `jquery-i18next` DOM localization with `TranslationWithMarkup` + `REACT_I18NEXT_OPTIONS` (`transSupportBasicHtmlNodes: false`) across `react/features/base/i18n/{constants.ts,functions.web.tsx,functions.native.tsx,i18next.ts,components/web/TranslationWithMarkup.tsx}`, `modules/translation/translation.js`, `modules/UI/videolayout/LargeVideoManager.js`, `LoginDialog.tsx`, `getUnsafeRoomText.web.ts`, `Conference.tsx`, `conference/functions.{web,native}.ts`, `conference/middleware.any.ts`, `DeepLinkingDesktopPage.web.tsx`, `LanguageSelectorDialog.tsx`, and `Notification.tsx`.
   - Removed stale unused `translateToHTML` import from Faceonn's `WelcomePage.web.tsx` without altering Faceonn's UI JSX.
   - Updated `react/features/dynamic-branding/functions.web.ts` (`cleanSvg`) with `DOMPurify.sanitize(svg, { ALLOW_DATA_ATTR: false })` to strip `data-*` attributes from custom SVG icons.
   - Updated the 7 affected indexed markup keys (`<0>`, `<1/>`) across `55` existing `lang/main*.json` bundles (excluding `lang/main-az.json`, which did not exist at the fork baseline).

### D. Prosody & Server-Side Hardening (`resources/prosody-plugins/`)
1. **Linear-Time JWT Room Pattern Validation (`3692aa5`, `#18168`):**
   - Added `resources/prosody-plugins/token/room_pattern.lib.lua` and updated `resources/prosody-plugins/token/util.lib.lua` to restrict `context.room.regex` claims to at most one `.*` with literal matching (eliminating Lua backtracking ReDoS) and always reject non-matching pattern claims.
2. **Verified-Token Enforcement & Anonymous Token Clearing (`1f7fcbe`, `#18122`):**
   - Updated `mod_auth_jitsi-anonymous.lua` to clear unverified `auth_token` on `resource-bind` and updated `mod_muc_wait_for_host.lua` to require `session._jitsi_auth_done` (`has_verified_token`) for host status.
3. **Nick Conflict Affiliation Guard (`61d479a`):**
   - Updated `mod_token_affiliation.lua` to guard `muc-occupant-pre-join` with `if not event.is_first_session then return end` so taken-nick collisions cannot overwrite an existing occupant's role/affiliation.
4. **Groupchat Spoofed Display-Name Stripping (`b4e92e2`, `#18333`):**
   - Updated `mod_muc_displayname.lua` to strip client-supplied `nick` and `display-name` child elements in `muc-occupant-groupchat` before history/visitor relay handlers copy the stanza.
5. **Strict Jibri / Rayo IQ Attribute Validation (`3d94c17`, `#18537`):**
   - Updated `mod_filter_iq_jibri.lua`, `mod_filter_iq_rayo.lua`, and `mod_jibri_session.lua` to handle only `get`/`set` Jibri requests, reject unknown `action`/`recording_mode`/blank-control `sipaddress` values with `modify/bad-request`, and require exact `'jitsi_meet_transcribe'` match on Rayo dial `to`.

---

## 3. Faceonn Customizations Preserved & Backend Verification

Verified `git diff 9cdfdc70a` returned **0 bytes** (completely unmodified) for every protected Faceonn module:
- `react/features/app/getRouteToRender.web.ts`
- `react/features/auth/*`
- `backend/src/auth/*` (including `backend/src/auth/tokens.ts`, which emits exact normalized literal `room: params.room.toLowerCase().trim()`)
- `backend/src/meetings/*`
- `backend/src/admin/*`
- `react/features/base/participants/*` (including `FakeParticipant.LoadTest`)
- `react/features/prejoin/components/web/Prejoin.tsx`
- `react/features/base/premeeting/components/web/PreMeetingScreen.tsx`
- `react/features/toolbox/components/web/EndConferenceButton.tsx`
- Faceonn `fcHostOnly` / `fcHostAuthenticated` checks in `react/features/base/conference/middleware.any.ts` and custom UI in `react/features/welcome/components/WelcomePage.web.tsx`.

---

## 4. Compatibility Decisions

1. **Vitest Frontend Test Files Excluded:** Root `package.json` does not install `vitest` (only `backend/package.json` does), and `tsconfig.web.json` includes `react/features/**/*.ts(x)` without excluding `*.test.*`. Copying upstream `*.test.ts(x)` files into `react/features/` was intentionally skipped to avoid breaking `tsc:web` or pulling in unrequested test devDependencies.
2. **Strict Phase 0 Scope in Shared Files:** Upstream commits touching `SettingsDialog.tsx`, `VideoSettingsContent.tsx`, `AnalyticsEvents.ts`, and `app/middlewares.web.ts` also included Phase 1/2/3 features (`ExperimentalTab`, `breakoutRoomJoinWithPermissionsEnabled`, `device-permissions/middleware.web`, audio output analytics). Only the Phase 0 hunks (`isVirtualBackgroundSupported`, `createVirtualBackgroundV2*`, `virtual-background/middleware.web`) were ported.
3. **Backward Compatibility of `toggleBackgroundEffect`:** Faceonn's `Prejoin.tsx` calls `toggleBackgroundEffect(options, videoTrack)` with 2 arguments; upstream's updated `toggleBackgroundEffect` retains this exact signature.
4. **`react/features/base/i18n/functions.web.tsx`:** Kept Faceonn's existing exports from `./functions.any` rather than importing `languageDetector.ts` (which does not exist at baseline `63f2b271`).
5. **`jquery-i18next` Package Entry:** `modules/translation/translation.js` no longer imports or initializes `jquery-i18next`, so it is excluded from webpack bundles while keeping `package.json` lockfile churn minimal.
6. **Build Artifacts (`libs/`, `css/all.css`):** Ran `make compile` and `make deploy` matching existing repo commit conventions so tracked `libs/app.bundle.min.js`, `libs/version.json`, and `css/all.css` stay in sync with source edits.

---

## 5. Modified & Added Files Inventory

- **Dependencies & Build:** `package.json`, `package-lock.json`, `css/all.css`, `libs/app.bundle.min.js`, `libs/version.json`
- **Media & Connectivity:** `conference.js`, `config.js`, `lang/main.json`, `react/features/app/middlewares.any.ts`, `react/features/base/lib-jitsi-meet/index.ts`, `react/features/media-connectivity/middleware.ts` *(new)*, `react/features/notifications/constants.ts`, `react/features/base/config/functions.any.ts`, `react/features/base/conference/middleware.any.ts`, `react/features/settings/components/web/audio/AudioSettingsContent.tsx`, `react/features/base/tracks/{actions.any.ts,actions.web.ts,functions.web.ts,loadEffects.web.ts,middleware.web.ts}`
- **Virtual Background:** `react/features/analytics/AnalyticsEvents.ts`, `react/features/app/middlewares.web.ts`, `react/features/settings/components/web/{SettingsDialog.tsx,video/VideoSettingsContent.tsx}`, `react/features/stream-effects/virtual-background/{BackgroundFrameProcessor.ts,DeviceTierDetector.ts,JitsiStreamBackgroundEffect.ts,index.ts,utils.ts (new),pipeline/InsertableStreamsPipeline.ts,workers/TimerWorker.ts}`, `react/features/virtual-background/{actions.ts,functions.ts,hooks.ts,middleware.web.ts (new),components/UploadImageButton.tsx,components/VideoBackgroundButton.ts,components/VirtualBackgroundPreview.tsx,components/VirtualBackgrounds.tsx}`
- **Security & i18n:** `react/features/base/config/configWhitelist.ts`, `react/features/base/jwt/middleware.any.ts`, `react/features/e2ee/middleware.ts`, `react/features/dynamic-branding/functions.web.ts`, `react/features/base/i18n/{constants.ts (new),functions.native.tsx,functions.web.tsx,i18next.ts,components/web/TranslationWithMarkup.tsx (new)}`, `react/features/base/util/getUnsafeRoomText.web.ts`, `react/features/authentication/components/web/LoginDialog.tsx`, `react/features/conference/{components/web/Conference.tsx,functions.native.ts,functions.web.ts,middleware.any.ts}`, `react/features/deep-linking/components/DeepLinkingDesktopPage.web.tsx`, `react/features/notifications/components/web/Notification.tsx`, `react/features/subtitles/components/web/LanguageSelectorDialog.tsx`, `react/features/welcome/components/WelcomePage.web.tsx`, `modules/translation/translation.js`, `modules/UI/videolayout/LargeVideoManager.js`, plus `54` localized `lang/main-*.json` files
- **Prosody Plugins:** `resources/prosody-plugins/token/{room_pattern.lib.lua (new),util.lib.lua}`, `resources/prosody-plugins/{mod_auth_jitsi-anonymous.lua,mod_filter_iq_jibri.lua,mod_filter_iq_rayo.lua,mod_jibri_session.lua,mod_muc_displayname.lua,mod_muc_wait_for_host.lua,mod_token_affiliation.lua}`

---

## 6. Tests & Verification Results

### Automated Checks Executed & Passed (After Final Edits)

| Check | Command | Scope / Mode | Result |
|---|---|---|---|
| Frontend TypeScript compilation | `npm run tsc:web` (`tsconfig.web.json`) | Full web TS/TSX codebase | **PASSED** (0 errors) |
| Frontend production webpack build | `make compile` | `tsc:web` + all 10 production bundles (73s) | **PASSED** |
| Frontend asset deployment build | `make deploy` | Populates `libs/*` (LJM `v2288`, WASM, models, workers) + `css/all.css` | **PASSED** |
| Language JSON validation | Python `json.load` across `lang/*.json` | All 62 language JSON files | **PASSED** (`npm run lint:lang` uses `npx jsonlint` which is offline in sandbox) |
| Targeted ESLint check | `npx eslint --max-warnings 0` on all 44 modified JS/TS/TSX files | Phase 0 edited files | **PASSED on 42/44 files**; pre-existing lint errors only in Faceonn/upstream-legacy sections of `base/conference/middleware.any.ts` and `conference/middleware.any.ts` |
| Prosody Lua syntax check | `luajit` `loadfile` across all 9 modified `.lua` files | Static chunk compilation | **PASSED** (Lua syntax OK) |
| Backend TypeScript build | `cd backend && npm run build` | Backend server & SQL migrations | **PASSED** |
| Backend Vitest suite | `cd backend && npm test` (with local loopback sockets) | All 8 test files (`auth`, `admin-enterprise`, `frontend-auth`, `host-entry-guard`, `lifecycle`, `meetings`, `scheduling`, `socket`), 66 tests | **PASSED (8/8 files, 66/66 tests)** |

### Manual Browser & Staging Flows Pending Runtime QA
These flows require live WebRTC / Prosody / JVB infrastructure and physical devices on staging:
- Chrome, Firefox, and Safari interactive join checks: camera/mic switching, Bluetooth headset connect/disconnect & settings preview close, mid-call ICE disconnect/recovery notification flow, virtual background enable/disable (including Safari image VB), E2EE toggle & max-mode threshold in live calls, and end-to-end Prosody room-pattern / `mod_auth_token` / Jibri IQ verification.
- Authenticated vs guest vs recurring meeting UI smoke tests against deployed Prosody/Jicofo/JVB.

---

## 7. Deployment Requirements & Known Limitations

1. **Static & Container Assets:** Deploy the newly built `libs/` directory (`lib-jitsi-meet` `v2288.0.0+c7e14fff`, `app.bundle.min.js`, `vb-inference-worker.min.js`, WASM/model files) and `css/all.css` together so client and LJM versions match.
2. **Prosody Plugins:** Sync `resources/prosody-plugins/` to the Prosody container/server and reload Prosody modules (or restart Prosody). Note `token/room_pattern.lib.lua` is a new module required by `token/util.lib.lua`, and any JWTs using `context.room.regex` must use at most one `.*` literal pattern.
3. **Node Engine Notice:** `package.json` declares `engines: node >=24`, while the current build environment ran Node `v22.22.3` cleanly for all TypeScript, webpack, and backend test runs.

---

## 8. Rollback Instructions

To revert the codebase safely back to the exact pre-Phase-0 state:

```bash
# Option A: Restore pre-Phase-0 branch state directly
git checkout backup/pre-phase0-9cdfdc70a
npm ci
cd backend && npm ci && npm run build
cd .. && make compile && make deploy

# Option B: Revert the Phase 0 integration commit on the branch
git revert <phase-0-commit-sha>
```

After code rollback, re-deploy the prior `libs/` bundle and reload the previous `resources/prosody-plugins/` set on Prosody.
