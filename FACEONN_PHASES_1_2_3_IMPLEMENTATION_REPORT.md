# Faceonn — Phases 1, 2, and 3 Implementation Report

**Repository:** `/Users/sourav/Desktop/work/meet`  
**Phase 0 Base Commit:** `80638a68b` (`phase-0/jitsi-foundation-security`)  
**Upstream Reference:** `https://github.com/jitsi/jitsi-meet` (`63f2b2713..HEAD`, paired with `lib-jitsi-meet` `v2288.0.0+c7e14fff`)  
**Original Audited Faceonn Commit:** `9cdfdc70a`

---

## Executive Summary

Phases 1, 2, and 3 of the upstream Jitsi integration plan have been implemented on top of Phase 0 (`80638a68b`), while incorporating the product decision to **abort the `meet.faceonn.com` subdomain and open anonymous meeting creation** and instead expose **in-meeting chat visibility through the Faceonn Admin Panel**.

All Faceonn enterprise authentication, rotating refresh tokens, meeting/occurrence lifecycles, isolated Jitsi rooms, host-in-room guards, `FakeParticipant.LoadTest`, and custom pre-join/welcome UX have been preserved. Both the frontend production bundle (`make compile && make deploy`) and the backend test suite (`8/8` test files, `68/68` tests) pass after the final edits.

---

## 1. Product Override: Admin-Controlled In-Meeting Chat Visibility (No Subdomain Split)

Per updated requirements, all temporary `meet.faceonn.com` subdomain and open-meeting changes were reverted (`react/features/base/util/subdomain.ts` and `backend/src/db/repositories/open-meeting-repository.ts` deleted; `open-instant` / `openJoin` routes removed), and login-required meeting creation remains unchanged.

Chat visibility is now controlled centrally from the Faceonn Admin Panel and enforced in signed Jitsi JWTs:

| Layer | File(s) Modified | Behavior |
|---|---|---|
| Admin Store Default | `backend/src/db/repositories/admin-store.ts` | Default `in_meeting_chat` feature flag set to `enabled_globally: false` so in-meeting chat remains hidden in production until an Admin toggles it ON. |
| Backend Policy & Lifecycle | `backend/src/meetings/meeting-service.ts` | Added `resolveEffectiveChatEnabled(meeting)` checking `configService.isFeatureEnabled('in_meeting_chat', meeting.organization_id)` alongside `meeting.settings.allowChat !== false`, applied across `startMeeting`, `getMeetingOrJoin`, `guestJoinMeeting`, and `createMeeting`. |
| Jitsi JWT Minting | `backend/src/auth/tokens.ts` | `generateJitsiMeetingToken` explicitly mints `'in-meeting-chat'`, `'send-groupchat'`, and `'send-private-message'` feature claims gated by `params.meetingSettings?.allowChat === true`. |
| Admin UI Toggle | `react/features/admin/components/pages/CommunicationPage.web.tsx` | Upgraded the `chat-management` card with an `"In-Meeting Chat Visibility"` control, live Visible/Hidden badge, `"Show Chat in Meetings"` / `"Hide Chat in Meetings"` toggle button, loading state, and error handling. |
| Frontend Enforcement | `react/features/base/participants/types.ts`, `react/features/base/jwt/constants.ts`, `react/features/chat/functions.ts`, `react/features/toolbox/constants.ts` | Added `MEET_FEATURES.IN_MEETING_CHAT` (`'in-meeting-chat'`), restored `'chat'` to the toolbox order in `react/features/toolbox/constants.ts`, and updated `isChatDisabled(state)` to return `true` whenever `config.disableChat` is set or `'in-meeting-chat'` is disabled in the JWT. |
| Backend API (Pre-Call TURN) | `backend/src/routes/meeting-routes.ts` | Kept `GET /api/meetings/turn-config` for pre-call TURN connectivity testing while removing all open/subdomain endpoints. |

---

## 2. Phase 1 — Restored Chat, Audio/Device UX & Pre-Call Diagnostics

### Restored & Upgraded Chat
- Synchronized web/common modules in `react/features/chat/` and shared UI hooks (`react/features/base/ui/hooks/usePanelResize.web.ts`, `useFocusFirstItem.ts`, `useMenuFocusTrap.ts`, `react/features/base/tooltip/components/DisabledReasonTooltip.tsx`).
- Brought in upstream message actions (edit, delete/retract, emoji reactions, message search, moderator deletion, `openChatTab`, accurate unread badge handling).
- **Preserved Faceonn logic:** Retained the `FakeParticipant.LoadTest` filter in `react/features/chat/components/web/Chat.tsx` and JWT gating via `isChatDisabled(state)`.

### Audio, Device Selection, Permissions & Pre-Call Diagnostics
- **`AudioOutputManager` & Speaker Switching:** Updated `react/features/base/devices/`, `react/features/device-selection/`, `react/features/base/media/components/web/AudioTrack.tsx`, `react/features/notifications/constants.ts` (`AUDIO_OUTPUT_NOTIFICATION_ID`, `AUDIO_PLAYBACK_BLOCKED_NOTIFICATION_ID`), and `react/features/base/config/configType.ts` (`audioOutput.manager`, `audioOutput.switchTimeout`).
- **Audio Self-Test (`AudioTest.web.tsx`):** Integrated loopback recording/playback testing in audio device settings and inline on pre-join (`Prejoin.tsx` passes `previewContent = { showAudioTest && <AudioTest inline = { true } /> }`).
- **Device Permissions Guidance:** Added `react/features/device-permissions/` and `config.disablePermissionGuidanceDialog` / `config.disablePermissionPromptDialog`.
- **Pre-Call TURN Connectivity Check (`PreCallTest`):** Updated `react/features/prejoin/` (`middleware.web.ts`, `actions.web.ts`, `country-picker/`, `dialogs/`) + `react/features/base/premeeting/` + `react/features/lobby/` + `IJitsiConference.getMediaConnectivity`, paired with Faceonn's `GET /api/meetings/turn-config`.
- **Preserved Faceonn Custom UI:** Maintained Faceonn's custom 2-column layout in `react/features/base/premeeting/components/web/PreMeetingScreen.tsx` (using dynamic `authUser?.name || settingsDisplayName || 'Guest'`) and `react/features/prejoin/components/web/Prejoin.tsx`.

---

## 3. Phase 2 — Participant Management, Media Controls & Accessibility

- **Local "Mute for me" Control:** Updated `react/features/video-menu/components/web/VolumeSlider.tsx`, `react/features/filmstrip/actionTypes.ts`, `react/features/filmstrip/actions.web.ts` (`SET_VOLUME_MUTED` / `setVolumeMuted`), and `react/features/filmstrip/reducer.ts` (`participantsVolumeBeforeMute`) to mute/restore individual remote participants locally. Added Prosody rate-limit protection in `react/features/video-menu/actions.any.ts` (`MUTE_ALL_IQS_PER_SECOND`, `MUTE_ALL_MESSAGES_PER_SECOND`).
- **Virtualized Participants Pane (`react-window`):** Ported upstream virtualization across `react/features/participants-pane/` (`MeetingParticipants.tsx`, `MeetingParticipantItems.tsx`, `MeetingParticipantItem.tsx`) while **merging and preserving Faceonn's custom `FakeParticipant.LoadTest` management UI** (input, Add/Remove/Remove All/Stop buttons, pending add/remove counters, `getSortedParticipantIds`, `StatusIndicators.tsx`, `Thumbnail.tsx` bottom indicators, and `FakeParticipantContextMenu.tsx` Remove action).
- **Screen-Share Moderation Fix:** Updated `react/features/base/tracks/actions.web.ts` so stopping a screen share is permitted even when desktop A/V moderation restricts starting a new share.
- **Audio Translation & E2EE Mutual Exclusion:** Synchronized `react/features/audio-translation/`, `react/features/e2ee/`, and `react/features/subtitles/` (removable `enableSendingChangeEvents`, configurable `translationLanguages` / `translationLanguagesHead`, `isE2EEOnInMeeting`, `isAsyncTranscriptionActive`).
- **Recording, Live Streaming & Browser PiP:** Synchronized `react/features/recording/` (local recording cleanup/mic-follow fixes, service-agnostic RTMP stream key flow), `react/features/pip/` (opt-in browser PiP), and `react/features/settings/` (`ExperimentalTab.tsx`, `configOptions.web.ts`, `middleware.ts`, `storeUserSelectedLanguage`).
- **Accessibility & Large-Video Helpers:** Updated `react/features/base/toolbox/`, `react/features/base/ui/` (including `headingLabel` and focus/keyboard improvements), `react/features/base/avatar/`, `react/features/base/popover/`, `react/features/base/util/keyboardNavigation.web.ts`, `react/features/conference/`, `react/features/display-name/`, and `react/features/large-video/` (`LargeVideoAvatar.web.tsx`). Removed upstream `voice-agents` action dependency from `modules/API/API.js` so optional agent components are not pulled into the bundle.

---

## 4. Phase 3 — Server Capabilities & Prosody Plugins

### Client-Side Capability & Moderator Controls
- Added `CONNECTION_SERVER_FEATURES_UPDATED` and `isServerFeatureSupported` in `react/features/base/connection/`.
- Updated `react/features/polls/`, `react/features/breakout-rooms/` (`isBreakoutRoomJoinAllowed`), `react/features/shared-video/`, `react/features/visitors/`, `react/features/av-moderation/`, `react/features/follow-me/`, `react/features/settings/functions.any.ts`, and `react/features/settings/components/web/ModeratorTab.tsx`.
- Merged `react/features/base/conference/middleware.any.ts` cleanly, preserving Faceonn's `fcHostWaitingRoom`, `fcHostRequirePasscode`, and `fcHostLiveTranscription` host initialization logic while adding upstream `_participantLeft` / `_pinParticipant` / `getPageUnloadEventName` improvements.
- **Safe Default Gating:** In `config.js`, Prosody-dependent UI toggles (`showPollSingleAnswerSetting`, `showEndPollButton`, `showChatPermissionsModeratorSetting`, `showSharedVideoPermissionsModeratorSetting`, `showBreakoutRoomJoinPermissionsModeratorSetting`) remain **disabled/commented by default** and are additionally gated in the client on `isServerFeatureSupported(...)` so users never see unbacked controls before matching Prosody modules are deployed.

### Prosody Plugin Sync (`resources/prosody-plugins/`)
Synchronized all upstream Lua plugins (validated via `luajit -bl`), including:
- `mod_features_identity.lua` (advertises server capabilities to clients)
- `mod_filter_messages.lua` & `mod_filter_direct_messages.lua` (group, private, and shared-video permission filtering)
- `mod_polls_component.lua` (single-answer polls & closing polls)
- `mod_muc_breakout_rooms.lua` (assigned breakout room join restrictions)
- `mod_muc_message_moderation.lua`, `mod_muc_lobby_rooms.lua`, `mod_muc_wait_for_host.lua`, `mod_muc_displayname.lua`, `mod_time_restricted.lua`, `mod_rate_limit.lua`, `mod_hot_path_cache.lua`, `util.lib.lua`, and `token/util.lib.lua`.

### Localization & Config
- Recursively merged **86 missing translation keys** from upstream `lang/main.json` into `lang/main.json` without overwriting existing Faceonn strings; validated all 62 JSON bundles.
- Updated `config.js` with Phase 1–3 documented options while preserving Faceonn's `defaultLogoUrl: ''` and active `whiteboard` settings.

---

## 5. Protected Faceonn Customizations Verified

Diffed against `9cdfdc70a`:
- `react/features/app/getRouteToRender.web.ts`: untouched (custom routing preserved).
- `react/features/auth/*` and `backend/src/auth/*`: custom auth/refresh-token flows untouched (only JWT feature claims added in `backend/src/auth/tokens.ts`).
- `react/features/toolbox/components/web/EndConferenceButton.tsx`: untouched.
- `react/features/base/participants/actions.ts`, `middleware.ts`, `reducer.ts`: untouched (`FakeParticipant.LoadTest` & role clamp intact).
- `react/features/prejoin/components/web/Prejoin.tsx` & `react/features/base/premeeting/components/web/PreMeetingScreen.tsx`: Faceonn layout preserved alongside inline `<AudioTest />` and audio output selection.

---

## 6. Verification Results (Run After Final Edits)

| Check | Command | Result |
|---|---|---|
| Frontend TypeScript | `npm run tsc:web` | **Passed** (0 errors) |
| ESLint (modified custom/merged web files) | `npx eslint --max-warnings 0 ...` | **Passed** (0 errors, 0 warnings across 11 targeted files) |
| i18n JSON Validation | `python3` `json.load` over `lang/*.json` | **Passed** (62/62 JSON files valid) |
| Prosody Lua Syntax Check | `luajit -bl` over `resources/prosody-plugins/**/*.lua` | **Passed** (86/86 `.lua` files valid, 0 errors) |
| Backend Build | `cd backend && npm run build` | **Passed** |
| Backend Test Suite | `cd backend && npm test` | **Passed** (`8/8` test files, `68/68` tests passed, including Admin `in_meeting_chat` toggle -> JWT verification and `/api/meetings/turn-config`) |
| Production Frontend Bundle & Deploy | `make compile && make deploy` | **Passed** (compiled `app.bundle.min.js`, `external_api.min.js`, workers, `css/all.css`, and deployed `libs/`) |

---

## 7. Deployment Requirements & Pending Live QA

### Prosody / Server Deployment Notes (When Enabling Phase 3 Controls)
1. Deploy updated `resources/prosody-plugins/*.lua` to Prosody and enable `mod_features_identity` on the main virtual host plus `mod_filter_messages` / `mod_filter_direct_messages` on main & breakout MUC components if using chat/shared-video/poll restrictions.
2. Pair Prosody updates with the desired flags in runtime `config.js` (`audioOutput.manager`, `prejoinConfig.showAudioTest`, `prejoinConfig.preCallTestEnabled`, `showPollSingleAnswerSetting`, `showEndPollButton`, `showChatPermissionsModeratorSetting`, `showSharedVideoPermissionsModeratorSetting`, `showBreakoutRoomJoinPermissionsModeratorSetting`).
3. Ensure Redis / Postgres migrations from Faceonn backend are up to date; `in_meeting_chat` defaults to `false` globally until toggled in **Admin Panel -> Communication -> Chat Management**.

### Pending Live / Manual QA (Not Executed in Offline Build Environment)
- End-to-end live browser conference testing (Chrome/Firefox/Safari) with Prosody + Jicofo + JVB:
  - Toggle `in_meeting_chat` ON/OFF in Admin Panel and verify toolbar chat visibility & server-enforced JWT claims on fresh joins.
  - Pre-call loopback AudioTest, Bluetooth headset switching (`AudioOutputManager`), and TURN pre-call check against live coturn.
  - Local "Mute for me" audio slider, virtualized participant list with `LoadTest` participants, screen-share moderation stop, browser PiP, and Prosody-enforced single-answer polls / breakout room restrictions.

---

## 8. Rollback Instructions

- **Switch back to Phase 0 baseline:** `git checkout phase-0/jitsi-foundation-security` (commit `80638a68b`)
- **Switch back to pre-integration Faceonn state:** `git checkout backup/pre-phase0-9cdfdc70a` (commit `9cdfdc70a`)
- **Instant chat hide in production (without code rollback):** Toggle `"Hide Chat in Meetings"` (`in_meeting_chat = false`) in the Admin Panel Communication page.
