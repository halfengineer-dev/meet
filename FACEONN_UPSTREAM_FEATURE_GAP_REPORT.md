# Faceonn — Upstream Jitsi Feature Gap Analysis & Selective Integration Plan

**Report Date:** December 21, 2026  
**Faceonn Repository State:** `main` @ `9cdfdc70a` (baseline audit in [FACEONN_CUSTOM_DEVELOPMENT_AUDIT.md](file:///Users/sourav/Desktop/work/meet/FACEONN_CUSTOM_DEVELOPMENT_AUDIT.md))  
**Faceonn Fork Baseline:** `63f2b2713a2fe220d8dbab075e70eb2856257916` (tag `jitsi-meet_11302` / `9486`, `2026-09-28`)  
**Upstream Repositories Inspected:**
- `https://github.com/jitsi/jitsi-meet` -> `579e2d4` (tag `jitsi-meet_11657` / `9758`, **713 commits** after baseline)
- `https://github.com/jitsi/lib-jitsi-meet` -> `c7e14ff` (tag `v2288.0.0+c7e14fff`, **77 commits** after `v2214.0.0+d18b02a4`)
- `https://github.com/jitsi/docker-jitsi-meet` -> `f3d5ea3` (covering `stable-11248-1` through `stable-11509-2` + master)
- `https://github.com/jitsi/jitsi-meet-release-notes` -> `CHANGELOG-WEB.md` through `2.0.11509` (`2026-11-16`) + subsequent master commits

> **Scope & Guardrails:** This is a read-only investigation and integration blueprint. **No project source code was modified.** All recommendations preserve Faceonn's authoritative backend (auth, meetings, occurrences, isolated sessions, host-in-room guards, Jitsi JWT minting, organization policies, and Enterprise Admin Control Center) and isolate restored chat + open meeting creation strictly to the planned `meet.faceonn.com` subdomain while keeping `faceonn.com` production behavior untouched.

---

## 1. Executive Summary

Between Faceonn's fork point (`63f2b271` / `jitsi-meet_11302`) and current upstream `master` (`579e2d4` / `jitsi-meet_11657`), Jitsi shipped **713 commits** in `jitsi-meet` and **77 commits** in `lib-jitsi-meet` (`v2214` -> `v2288`). Because Faceonn forked recently (`2026-09-28`), it **already contains** several capabilities commonly thought of as "new Jitsi" — notably web chat message editing, retraction, moderator deletion, emoji reactions, chat search, and private chat restrictions (PRs `#17554`, `#17763`, `#17838`), though Faceonn later hid chat from the UI.

Since `63f2b271`, upstream Jitsi focused heavily on six high-value engineering areas:
1. **WebRTC, ICE, Codec & SDP Hardening (`lib-jitsi-meet` v2214 -> v2288):** Media connectivity monitoring during ICE (`#3152`), configurable JVB ICE recovery (`19e6528`), ICE retries reset (`452ea99`), 8 KB TURN-only pre-call check (`e864d72` / `5e7de1a`), exact SDP/SSRC token matching (`#3208`, `#3209`), Firefox 134+/154-162/AV1 fixes, and E2EE key/mimeType fixes (`#3179`, `#3195`, `3652d82`).
2. **Audio Output, Mic/Speaker Self-Test & Permission Guidance:** Centralized `AudioOutputManager` (`#3182` / `cd16bbf`), pre-call/settings 5-second mic-to-speaker loopback `AudioTest` (`e24acfd`), audio processing toggles exposed on prejoin (`452dc04`), and OS/browser-aware mic/camera `device-permissions` guidance (`45d9e22` / `#3177`).
3. **Chat Polish & Hardening:** Clearing moderated/deleted message text from state & search (`9df588f`, `#18007`), keyboard-accessible message actions & search (`#18121`, `bc58200`), accurate unread badge counting across side-panel tabs (`#18845`), closing edit state on panel close/Escape (`#18819`), hiding orphaned private message actions (`#18807`), and Prosody spoof/author-ID hardening (`#18333`, `#18570`).
4. **Participant Moderation, Polls & Scale:** Local "Mute for me" button on `VolumeSlider` (`59fbb16`), virtualized participants list for large calls (`a3cf7c2`), screen-share moderation cleanup (`#18861`), single-answer and closable polls (`#17993`, `#17994`), breakout-room join restrictions (`#17985`), and Prosody server-feature advertisement (`#18025`).
5. **Security Hardening:** Removing `watchRTC` URL config overrides (`#18571`), stripping JWT/client-spoofed display names & XMPP namespace spoofing (`#3185`, `4dc1516`, `#18333`), limiting JWT `room` regex patterns (`#18168`), locking direct client-to-client XMPP messages via `mod_filter_direct_messages` (`#2329`), and resetting stale JWT metadata on token swap (`#18760`).
6. **Virtual Backgrounds & Media Resilience:** V2 made default, Safari image-only gating + per-track effect queuing (`#18834`), concurrent `init()` deduplication (`#18820`), worker termination on dropped effects (`ec47fab`), and keeping the active mic alive until replacement succeeds (`#18172`).

### Subdomain Split Strategy (`faceonn.com` vs. `meet.faceonn.com`)

Per your production requirement:
- **`faceonn.com` (Enterprise Portal — Unchanged UX):** Retains login-required meeting creation, closed signup, dashboard/scheduling/admin workflows, and **keeps in-meeting chat disabled** in the UI.
- **`meet.faceonn.com` (Open Conferencing Subdomain — Full Features):** Serves the same codebase with runtime host-aware behavior (or `config.js` override) that **restores upgraded Jitsi Chat** and **allows open instant meeting creation** without requiring a Faceonn account login, while still benefiting from all upstream WebRTC, audio/device, moderation, and security upgrades.

---

## 2. Upstream Changes Since Fork

| Upstream Repo | Baseline | Current HEAD | Commits Delta | Major Themes |
|---|---|---|---|---|
| `jitsi/jitsi-meet` | `63f2b271` (`jitsi-meet_11302`) | `579e2d4` (`jitsi-meet_11657`) | **713** | Chat fixes, `AudioTest`, `device-permissions`, `media-connectivity`, `AudioOutputManager`, `VolumeSlider` mute, virtualized participants pane, polls (`singleAnswer`/`closePoll`), breakout join lock, `voice-agents`, `custom-panel`, browser PiP setting, Prosody security/feature discovery, `vitest` unit test suite (`react/features/**/*.test.*`). |
| `jitsi/lib-jitsi-meet` | `v2214.0.0+d18b02a4` | `v2288.0.0+c7e14fff` | **77** | `AudioOutputManager` (`#3182`), `MediaPermission` (`#3177`), `MediaConnectivityMonitor` (`#3152`), `IceConnectivityCheck` (`e864d72`), `MediaRecovery` (`19e6528`), `SERVER_FEATURES_UPDATED` (`#3140`), `closePoll`/`singleAnswer` (`#3138`, `#3139`), SDP exact SSRC matching (`#3208`, `#3209`), XMPP direct-child & namespace hardening (`#3185`, `4dc1516`), E2EE fixes (`#3179`, `#3195`). |
| `jitsi/docker-jitsi-meet` | `2026-09-28` | `f3d5ea3` | **31** | `ENABLE_AUDIO_OUTPUT_MANAGER`, `ENABLE_PRECALL_TEST`, `ENABLE_RTP_MID_DEMUX`, opt-out env vars (`#2369`), `mod_filter_direct_messages` (`#2329`), Prosody `muc_resource_validate` on breakout/visitor MUCs (`#2357`), `s2s_whitelist` on main MUC (`#2354`), Node 26 base image, `web` HTTP/2 disable (`84f3b68`). |
| `jitsi/jitsi-meet-release-notes` | `~9486` | `2.0.11509` (`2026-11-16`) | — | Documents stable web releases up to `jitsi-meet_11509`; commits from `11510` to `11657` (`AudioTest`, `device-permissions`, `AudioOutputManager`, `VolumeSlider` mute, virtualized participant list, SDP/ICE fixes) are on upstream `master` after `2.0.11509`. |

---

## 3. New Features Worth Adopting (Detailed Classification)

Every discovered feature is classified into the 7 required buckets: **Ready to Integrate**, **Requires Adaptation**, **Requires Backend Changes**, **Requires Infrastructure Changes**, **Already Exists in Faceonn**, **Not Relevant**, or **Experimental or Not Production Ready**.

### 3.1 Chat & Collaboration Features

#### 1. Chat Restoration + Post-Fork Chat Reliability & Keyboard/Security Upgrades
- **Classification:** **Requires Adaptation** (restoration scoped strictly to `meet.faceonn.com`, keeping `faceonn.com` chat disabled)
- **Upstream Repo & Refs:** `jitsi/jitsi-meet` — `9df588f`, `74ff292` (`#18007`), `4d6ec9c`, `39b4415`, `4689b86` (`#18121`), `2cbad01` (`#18197`), `7841814` (`#18287`), `7787f4b` (`#18300`), `5f03a9b`, `bc58200`, `674420b`, `9ff9e17` (`#18650`), `b941554` (`#18661`), `f03a438` (`#18723`), `9ab789b` (`#18726`), `15c04e1`, `8056498` (`#18845`), `ec4b3d3` (`#18807`), `6af0cf0` (`#18819`), `56110a9` (`#18888`), plus Prosody `73ecf62` (`#17965`), `b4e92e2` (`#18333`), `0a040f5` (`#18570`).
- **Original Implementation (at Faceonn baseline `63f2b271`):** Message editing, retraction, moderator deletion, emoji reactions (`👍 ❤️ 😂 😮 🔥`), message copying, message search, and private-chat restrictions already exist in `react/features/chat/`! However, Faceonn disabled the chat button globally in `ChatButton.tsx` (`visible: false`), `ChatButton.ts` (`visible: false`), `hooks.web.ts` (`return undefined`), and `toolbox/constants.ts` (removed `'chat'`). Baseline also had bugs: moderated messages kept text in state/search, unread counts were wrong when closed or on another tab, editing persisted on close, and private message actions remained clickable after sender left.
- **Current Upstream Implementation:**
  - Clears `message` text on `MODERATE_MESSAGE`, excludes deleted/moderated messages from `getChatSearchMatches`, ignores edits/reactions on removed messages, and handles out-of-order moderation stanzas (`9df588f`, `#18007`).
  - Tracks unread counts accurately across side-panel tabs and closed chat (`#18650`, `#18845`), cancels search debounce on tab switch (`#18661`), hides private-reply menu when sender left (`#18807`), clears in-progress edit on close/Escape (`#18819`), and adds full keyboard navigation (`useFocusFirstItem.ts`, `useMenuFocusTrap.ts`, `#18121`, `bc58200`).
  - Restricts group chat/poll UI using `permissions.groupChatRestricted` from room metadata (`4d6ec9c`) and enforces XEP-0421 occupant ID checks in Prosody (`#18570`).
- **Faceonn's Existing Implementation:** Chat disabled across all rooms (`react/features/chat/components/web/ChatButton.tsx`, `react/features/chat/hooks.web.ts`, `react/features/toolbox/constants.ts`). Backend `IMeetingSettings.allowChat` and `in_meeting_chat` feature flag exist (`backend/src/meetings/meeting-service.ts`, `backend/src/admin/organization-service.ts`), and `generateJitsiMeetingToken` passes `features`, though `allowChat` is not yet wired to `send-groupchat` / `send-private-message` JWT claims.
- **Exact Files Affected:** `react/features/chat/components/web/{Chat.tsx,ChatButton.tsx,ChatHeader.tsx,ChatInput.tsx,ChatMessage.tsx,EmojiSelector.tsx,MessageContainer.tsx,MessageMenu.tsx,ReactButton.tsx,useFocusFirstItem.ts,useMenuFocusTrap.ts}`, `react/features/chat/{actions.any.ts,actions.web.ts,functions.ts,hooks.web.ts,middleware.ts,reducer.ts,types.ts}`, `react/features/toolbox/constants.ts`, `react/features/base/conference/reducer.ts`, `resources/prosody-plugins/{mod_muc_message_moderation.lua,mod_muc_displayname.lua}`.
- **Dependencies:** `lib-jitsi-meet` (for room permission metadata & XMPP fixes); `usePanelResize.web.ts` if adopting `Chat.tsx` drag refactor; `mod_muc_message_moderation.lua` for server-side retraction/moderation.
- **Compatibility Concerns:** Must **NOT** re-enable chat on `faceonn.com`. Must gate `ChatButton` / `useChatButton()` / `TOOLBAR_BUTTONS` on domain or `config.disableChat` so `faceonn.com` keeps `disableChat: true` (or host-scoped check) while `meet.faceonn.com` enables chat. Also preserve Faceonn's `FakeParticipant.LoadTest` filter in `Chat.tsx:307`.
- **Security Implications:** High positive impact — `#18570` stops occupant-nick impersonation for message edits/retractions; `#18333` stops groupchat display-name spoofing; `4dc1516` prevents spoofed XMPP `<body>` namespace injection; `9df588f` prevents deleted/moderated text from leaking in search state.
- **Complexity:** Medium (1–2 days for web chat fixes + host-scoped restoration).
- **Expected User Benefit:** Full modern Zoom/Meet chat on `meet.faceonn.com` (edit, delete, react, copy, search, moderator delete, private chat) with zero regression on `faceonn.com`.

#### 2. Mobile Chat Message Menu (Copy, Edit, Delete, Reactions)
- **Classification:** **Not Relevant** (unless Faceonn ships React Native mobile apps)
- **Upstream Repo & Refs:** `jitsi/jitsi-meet` — `7787f4b` (`#18300`).
- **Details:** Adds `MessageMenu.tsx`, `EmojiSelector.tsx`, `MessagePreview.tsx`, `ModerateMessageDialog.tsx` under `react/features/chat/components/native/`. Faceonn is web-focused (`backend/`, `.web.tsx` routes); only bring along if mobile SDK parity is desired.
- **Complexity:** Low (if copying `react/features/chat/` wholesale, though native deps must compile).

---

### 3.2 Audio, Video & Device Management Features

#### 3. AudioOutputManager & Reliable Speaker Switching
- **Classification:** **Ready to Integrate** (requires `lib-jitsi-meet` upgrade + `config.audioOutput.manager: true`)
- **Upstream Repo & Refs:** `jitsi/lib-jitsi-meet` `3459f80` (`#3182`), `jitsi/jitsi-meet` `cd16bbf`, `jitsi/docker-jitsi-meet` `fb53ee6`.
- **Original Implementation:** Each `AudioTrack` / `setAudioOutputDeviceId` switched HTML `<audio>` `sinkId` independently; partial or failed switches still overwrote Redux settings, leaving UI out of sync with reality.
- **Current Upstream Implementation:** `AudioOutputManager` centrally tracks all active audio elements, rolls back/preserves the previous device if `setSinkId` fails, handles overlapping user vs app switches, enforces `switchTimeout` (5000ms), and surfaces targeted warning notifications (`notify.audioOutputChangeFailedTitle`, `notify.audioOutputPartlyChangedTitle`, `notify.audioOutputAttachFailedTitle`).
- **Faceonn's Existing Implementation:** Uses baseline `setAudioOutputDeviceId`; `Prejoin.tsx` and `JoinMeetingView.web.tsx` dispatch `updateSettings({ audioOutputDeviceId })`.
- **Exact Files Affected:** `package.json` (`lib-jitsi-meet`), `config.js`, `lang/main.json`, `react/features/base/devices/{actions.web.ts,functions.web.ts,middleware.web.ts}`, `react/features/base/media/components/web/AudioTrack.tsx`, `react/features/device-selection/{actions.web.ts,functions.web.ts}`, `react/features/notifications/constants.ts`.
- **Dependencies:** `lib-jitsi-meet` >= `v2257.0.0+3459f805`.
- **Compatibility Concerns:** Fully compatible with Faceonn; `JoinMeetingView.web.tsx` and `Prejoin.tsx` custom `<select>` elements should dispatch `setAudioOutputDevice(e.target.value)` instead of raw `updateSettings({ audioOutputDeviceId })` to benefit.
- **Security Implications:** None.
- **Complexity:** Low.
- **Expected User Benefit:** Eliminates silent "wrong speaker / headset disconnected" bugs.

#### 4. Mic-to-Speaker Loopback Audio Test (`AudioTest.web.tsx`)
- **Classification:** **Requires Adaptation**
- **Upstream Repo & Refs:** `jitsi/jitsi-meet` `e24acfd`, `jitsi/docker-jitsi-meet` `05525e9`.
- **Original Implementation:** Settings > Audio only had a static speaker test chime; prejoin had no loopback self-test.
- **Current Upstream Implementation:** `AudioTest.web.tsx` (1,093 lines) records 5 seconds from the selected mic and plays it back through the selected speaker (preventing acoustic feedback), offers symptom-based troubleshooting, and prompts once on prejoin (`AudioTestPrompt.web.tsx` inside `PreMeetingScreen` -> `Preview` children).
- **Faceonn's Existing Implementation:** Faceonn heavily customized `PreMeetingScreen.tsx` (2-column layout with hardcoded `'Sourav ▾'` header) and `Prejoin.tsx`. `Preview` inside `PreMeetingScreen.tsx` does not currently render `{previewContent}` children.
- **Exact Files Affected:** `react/features/device-selection/components/{AudioTest.web.tsx,AudioTestPrompt.web.tsx,AudioDevicesSelection.web.tsx,AudioInputPreview.web.tsx}`, `react/features/device-selection/{actions.web.ts,functions.web.ts}`, `react/features/base/premeeting/components/web/{PreMeetingScreen.tsx,Preview.tsx}`, `react/features/prejoin/components/web/Prejoin.tsx`, `lang/main.json`, `config.js`.
- **Dependencies:** `react/features/base/icons/svg/replay.svg`, `prejoinConfig.showAudioTest`.
- **Compatibility Concerns:** Works cleanly in Settings > Audio (`AudioDevicesSelection.web.tsx`) immediately; prejoin prompt requires adapting Faceonn's custom `PreMeetingScreen.tsx` to pass `previewContent` into `<Preview>` (or placing a "Test Audio" button in Faceonn's right-hand panel).
- **Security Implications:** None (local MediaRecorder loopback only; never leaves browser).
- **Complexity:** Medium (1 day including custom `PreMeetingScreen` adaptation).
- **Expected User Benefit:** Users verify how they sound *before* joining, drastically reducing "can you hear me?" support issues.

#### 5. Device Permission State & OS/Browser Guidance (`device-permissions`)
- **Classification:** **Requires Adaptation**
- **Upstream Repo & Refs:** `jitsi/lib-jitsi-meet` `65567d3` (`#3177`), `jitsi/jitsi-meet` `45d9e22`, `jitsi/docker-jitsi-meet` `05525e9`.
- **Original Implementation:** Mic/camera denials were treated as generic booleans (`gumPermissionDenied`), giving users no distinction between browser site-block, dismissed prompt, or macOS/Windows OS privacy settings.
- **Current Upstream Implementation:** New `react/features/device-permissions/` module (with `PermissionPromptDialog`, `PermissionBlockedDialog`, `BlockedGuide`, `PermissionPromptPopover`) + `lib-jitsi-meet` `MediaPermission` reporting `granted`/`denied`/`prompt` and exact denial reason (`USER`, `BROWSER`, `SYSTEM`). Suppresses redundant `DeviceStatus` banner when a dialog explains the issue.
- **Faceonn's Existing Implementation:** `Prejoin.tsx` removed `DeviceStatus` and `ActionButton` UI; `conference.js` and `base/tracks/middleware.{any,web}.ts` are untouched by Faceonn.
- **Exact Files Affected:** `react/features/device-permissions/*`, `react/features/base/devices/*`, `react/features/base/tracks/middleware.{any,web}.ts`, `conference.js`, `react/features/app/{middlewares.web.ts,reducers.web.ts,types.ts}`, `react/features/prejoin/reducer.ts`, `lang/main.json`, `config.js`.
- **Dependencies:** `lib-jitsi-meet` >= `v2261.0.0+65567d3e`.
- **Compatibility Concerns:** Because Faceonn has custom `Prejoin.tsx` and `MeetingWaitingRoom.web.tsx`, verify modal z-index and CSS interactions (and keep `disablePermissionPromptDialog` / `disablePermissionGuidanceDialog` configurable if Faceonn prefers silent prejoin).
- **Security Implications:** None.
- **Complexity:** Medium (1–2 days).
- **Expected User Benefit:** Clear step-by-step recovery when Chrome/Safari/macOS blocks mic or camera access.

#### 6. Lightweight 8 KB TURN Pre-Call Connectivity Check (`IceConnectivityCheck`)
- **Classification:** **Ready to Integrate** (requires configuring `preCallTestICEUrl`)
- **Upstream Repo & Refs:** `jitsi/lib-jitsi-meet` `e864d72`, `jitsi/jitsi-meet` `5e7de1a`, `jitsi/docker-jitsi-meet` `a68cda1`.
- **Original Implementation:** Old `preCallTestEnabled` sent ~2.7 MB through TURN on every prejoin load and displayed confusing banners.
- **Current Upstream Implementation:** `JitsiMeetJS.runIceConnectivityCheck` opens two local `RTCPeerConnection`s using relay-only candidates (~8 KB, <1s). Silent on UDP success; warns only on TCP-only ("Your network may affect call quality") or blocked UDP/TCP ("Your network may be blocking calls"), with optional `preCallTestHelpUrl`.
- **Faceonn's Existing Implementation:** `PreMeetingScreen.tsx` currently skips `<ConnectionStatus />`; Faceonn already runs Coturn at `turn.faceonn.com`.
- **Exact Files Affected:** `react/features/base/premeeting/{actions.web.ts,constants.ts,functions.ts,types.ts,components/web/ConnectionStatus.tsx}`, `react/features/base/premeeting/components/web/PreMeetingScreen.tsx`, `config.js`, `live-config.js`.
- **Dependencies:** `lib-jitsi-meet` >= `v2269.0.0+e864d721` + an endpoint serving `{ iceServers: [...] }` for `preCallTestICEUrl` (can be a simple public endpoint on Faceonn's backend returning `turn.faceonn.com` creds!).
- **Complexity:** Low–Medium (1 day including mounting `<ConnectionStatus />` in Faceonn's `PreMeetingScreen` and exposing `/api/turn/ice-servers` if desired).

#### 7. Audio Processing Settings on Pre-Join + Media Connectivity Notifications
- **Classification:** **Ready to Integrate**
- **Upstream Refs:** `452dc04` (audio settings on pre-join persisted in browser), `57952ee` + `#3152` (`react/features/media-connectivity/middleware.ts`, `lib-jitsi-meet` `MediaConnectivityMonitor`).
- **Details:** `452dc04` fixes audio processing options (AEC, AGC, noise suppression, stereo) on prejoin; `57952ee` notifies users cleanly after 5s of sustained media connectivity degradation/interruption (avoiding false alarms during P2P-to-JVB switch).
- **Compatibility:** Zero conflict with Faceonn auth or meeting lifecycle. `media-connectivity` is purely additive (`middlewares.any.ts` + `lib-jitsi-meet`).
- **Complexity:** Low.

#### 8. Phone Audio Choice on Pre-Join (`disableAudioChoice`)
- **Classification:** **Not Relevant** (unless Faceonn deploys Jigasi SIP/dial-in)
- **Upstream Refs:** `78cf40e` (`Prejoin.tsx`, `PhoneAudioDialog.tsx`, `PhoneDialInDialog.tsx`).
- **Details:** Requires Jigasi (`guestDialOutUrl` / `dialInNumbersUrl`), which Faceonn does not deploy (`docker-compose.yml` has no Jigasi).

#### 9. Native Video Frame Processor SDK Hook
- **Classification:** **Not Relevant** (mobile iOS/Android SDK only)
- **Upstream Refs:** `31326f1` (`#18560`), `JitsiMeet.java`, `JitsiMeet.h/m`, `base/tracks/middleware.native.ts`.

---

### 3.3 Participant Management, Polls & Moderation Features

#### 10. Per-Participant "Mute for me" Toggle in Volume Slider
- **Classification:** **Ready to Integrate**
- **Upstream Refs:** `59fbb16` (`react/features/filmstrip/{actionTypes.ts,actions.web.ts,reducer.ts}`, `react/features/video-menu/components/web/{ParticipantContextMenu.tsx,VolumeSlider.tsx}`).
- **Details:** Turns the speaker icon on each participant's context-menu volume slider into a local mute/unmute button, remembering their prior volume level and fixing a stale-participant bug in the participants pane drawer.
- **Compatibility:** 100% compatible with Faceonn's `ParticipantContextMenu` and `FakeParticipant.LoadTest` changes.
- **Complexity:** Low (<0.5 day).

#### 11. Virtualized Participants Pane List (`react-window` / memoization)
- **Classification:** **Requires Adaptation**
- **Upstream Refs:** `a3cf7c2`, `236cb91`, `fc0d72c`, `f5c2a6b`, `cfd3dca` (`react/features/participants-pane/components/web/{MeetingParticipants.tsx,MeetingParticipantItems.tsx,MeetingParticipantItem.tsx}`, `participants-pane/functions.ts`).
- **Compatibility Concerns:** Faceonn modified `MeetingParticipants.tsx` (added dummy-participant input/buttons), `MeetingParticipantItem.tsx` (ellipsis menu for `FakeParticipant.LoadTest`), and `participants-pane/functions.ts` (`getSortedParticipantIds` appends `LoadTest` fake participants). Must preserve Faceonn's `LoadTest` hooks while porting the virtualization & `React.memo` fixes.
- **Complexity:** Medium (1 day).

#### 12. Screen-Share Moderation Cleanup & Shared-Video Moderation
- **Classification:** **Requires Adaptation** (`shared-video` requires Prosody `mod_filter_messages`)
- **Upstream Refs:** `3bba18d` (`#18861` — allow stopping screen share even after moderation turns on, **Ready to Integrate**); `c1c5cc0` (`#17981` — restrict `shared-video` via `share-video` permission, **Requires Infrastructure Changes** for Prosody `mod_filter_messages` + `mod_features_identity`).
- **Compatibility:** `3bba18d` touches only `react/features/base/tracks/actions.web.ts` (untouched by Faceonn) — safe immediate win.

#### 13. Single-Answer Polls & Creator/Moderator Close Poll
- **Classification:** **Requires Infrastructure Changes** (Prosody `mod_polls_component` update required)
- **Upstream Refs:** `d9a7e2c` (`#17993`), `1380ca3` (`#17994`), `15c04e1`, `8dc2998`, `a2a1642`, `bec0fec`, `c02a1b4`; `lib-jitsi-meet` `#3138`, `#3139`.
- **Details:** Adds radio-button single-answer polls (`showPollSingleAnswerSetting`) and "End poll" confirmation (`showEndPollButton`). Both are gated behind `config.js` flags + Prosody `mod_features_identity` advertisement because older `mod_polls_component.lua` ignores `singleAnswer` and `closePoll`.
- **Faceonn Impact:** Safe to integrate on client behind flags (off until Prosody image/plugins are updated), while the bugfixes (`15c04e1`, `a2a1642`, `bec0fec`, `00d6aca`, `453f2f5`) are **Ready to Integrate** immediately.

#### 14. Breakout Room Assigned-Only Join Restriction
- **Classification:** **Requires Infrastructure Changes** (Prosody `mod_muc_breakout_rooms` + `mod_features_identity`)
- **Upstream Refs:** `bcad561` (`#17985`), `496222b`, `97b37d0`, `74b3535`.
- **Details:** Prevents non-moderators from freely hopping between breakout rooms unless moved by a moderator (`permissions.breakoutRoomJoinRestricted`). Also includes pure frontend bugfixes (`496222b` memoization, `74b3535` listener re-registration on direct conference replacement, `ecc407a` breakout etherpad move).

#### 15. Visitors List Performance, Promotion IFrame API & Moderation Fixes
- **Classification:** **Requires Infrastructure Changes** (Visitors require multi-Prosody S2S setup; `e70cb96` adds IFrame API only)
- **Upstream Refs:** `cfd3dca`, `e70cb96`, `1aebc7a`, `0a6016b`, `ee8d41c`, `f03a438`, `fd5fb06`.

---

### 3.4 Translation, Accessibility & Recording/Streaming

#### 16. E2EE vs. Server-Side Transcription/Translation Mutual Exclusion & Configurable Translation Languages
- **Classification:** **Ready to Integrate** (`7905e7c` exclusion + `a1744cc` configurable languages; `6e371fb` live translation indicator already present at baseline? Let's note `6e371fb` was Oct 7 after `63f2b271`)
- **Upstream Refs:** `7905e7c`, `a1744cc` (`#18142`), `6e371fb`, `7ebc4a8`, `fe1a5c0`, `74fc86a`.
- **Details:** Prevents broken UX by disabling E2EE when server-side transcription/live translation is active (and vice versa) with clear tooltips (`DisabledReasonTooltip.tsx`), allows custom BCP-47 `audioTranslation.translationLanguages` lists, and surfaces the translation indicator in the conference label.
- **Compatibility:** Compatible with Faceonn; Faceonn does not modify `e2ee/`, `subtitles/`, or `audio-translation/`.

#### 17. Accessibility (WCAG Keyboard Navigation & ARIA Fixes)
- **Classification:** **Ready to Integrate**
- **Upstream Refs:** `4689b86` (`#18121`), `ff04fd0` (`#18112`), `f885bc2` (`#17979`), `c9a04bf` (`#18576`), `18830d8` (`#18433`), `dffe603` (`#18501`), `45f4ce3` (`#18653`), `2bdcaf4` (`#18645`), `48bb4a5` (`#18715`), `a5d317b` (`#18656`), `687d870` (`#18674`), `7927abc` (`#18878`).
- **Details:** Fixes Space/Enter double-trigger, `onKeyDown` auto-repeat, popover focus trapping/return, Settings tab-order, disabled toolbox button Enter-key activation, and ARIA labels across chat, polls, subtitles, and filmstrip.

#### 18. Service-Agnostic Live Streaming Dialog, Local Recording Fixes & Recording Error Specificity
- **Classification:** **Requires Adaptation / Infrastructure Changes**
- **Upstream Refs:** `7b4f3f5` (`#17870` — service-agnostic RTMP/RTMPS live-streaming dialog), `1e528af` (`#18166` — invalid recording error), `ab58977` (`#17877`), `33bf0d5` (`#18796` — local recording resource cleanup & write error handling), `e911334`, `78d6376` (follow live mic in local recordings), `953bfc2`, `b8b0302` / `adafbdd` (Prosody Jibri session/metadata security), `05ac0f5` (LJM `#3217` forbidden recording error).
- **Compatibility:** Local recording fixes (`33bf0d5`, `e911334`, `78d6376`) and `7b4f3f5` are **Ready to Integrate** on web; Jibri cloud recording (`#17975`, `#17907`) requires Faceonn to deploy Jibri (which `FACEONN_CUSTOM_DEVELOPMENT_AUDIT.md` noted is not yet deployed) and wire webhooks to `backend/src/admin/recording-service.ts`.

---

### 3.5 Other Upstream Features

| Feature | Upstream Refs | Classification | Notes |
|---|---|---|---|
| **Preload Script (`preload.min.js`)** | `754`? (`CHANGELOG-WEB.md`: `preload` fetch of `config.js` & branding before `app.bundle`) | **Already Exists in Faceonn** / Minor fixes | Wait — let's check: the `preload` entries in `CHANGELOG-WEB.md` (`feat(preload): fetch config.js and dynamic branding...`) were in `2.0.11509` *or* earlier? Notice `webpack.config.js` in Faceonn ALREADY has `entry: { preload: './react/features/preload/preload.web.ts' }` and `index.html` ALREADY loads `libs/preload.min.js`! Only post-fork fixes (`ee45ad6`, `13f496c`, `fb8e2c9`) came after `63f2b271`. |
| **User-Controlled Browser PiP + Experimental Settings Tab** | `d0e34a1`, `9b09691`, `ffe4e9b`, `b618c8e` | **Ready to Integrate** | Lets end-users opt into browser Picture-in-Picture from Settings > Experimental when `pip.enableBrowserPiP` is unset in `config.js`. |
| **System-Wide User Notification (`config.systemWideUserNotification`)** | `b576a7f` (`#17946`) | **Not Relevant** (Already Exists via Admin) | Faceonn has a database-backed Platform Announcements system in `backend/src/admin/comms-service.ts` + Admin Control Center; `config.js` static banner is redundant. |
| **Custom Panel / AI Assist (`customPanel`)** | `a17b19f`, `660b507` | **Not Relevant** (unless integrating external AI advisor) | Faceonn baseline already had initial `custom-panel`; upstream added mobile WebView transport and meeting URL passing. |
| **Voice Agents (`react/features/voice-agents/`, `mod_voice_agent_component.lua`)** | `d613213` (`#17869`), `5444554`, `9d1eb89`, `ff5abc5` | **Experimental or Not Production Ready** (for Faceonn) | Heavy Prosody + JWT + external AI agent backend dependency; conflicts with Faceonn's `ParticipantContextMenu` / `StatusIndicators` unless Faceonn plans AI voice-bot participants. |
| **WebHID Removal** | `012104b` (`#11415`) | **Ready to Integrate** | Upstream removed `react/features/web-hid` & `@types/w3c-web-hid` (call-control USB headsets). Low-priority cleanup. |
| **Prosody Server Feature Advertisement (`mod_features_identity`, `mod_jiconop`)** | `92d008a` (`#18025`), LJM `22d82dc` (`#3140`) | **Requires Infrastructure Changes** | Enables client UI to auto-detect Prosody module capabilities (`SERVER_FEATURES_UPDATED`). Requires updating Prosody container image/plugins. |
| **Vitest Unit Test Infrastructure** | `package.json` (`vitest`, `happy-dom`, `jsdom`), `**/*.test.ts(x)` | **Ready to Integrate** | Upstream added `vitest` (`test:unit`) and ~40+ unit test suites for reducers/functions/middleware, matching Faceonn's `backend/` Vitest setup. |

---

## 4. Important WebRTC, Stability & Security Bug Fixes (High-Priority Backports)

Regardless of visible UI features, the following upstream fixes directly harden Faceonn's production reliability and security:

### WebRTC, ICE, Codec & Track Stability (`lib-jitsi-meet` + `jitsi-meet`)
1. **Media Connectivity Assessment & Delayed Notification (`LJM #3152` + `JM 57952ee`):** Detects stalled/degraded/interrupted ICE media paths in real time and notifies users only after 5 seconds (ignoring transient P2P->JVB switches).
2. **Configurable JVB ICE Recovery (`LJM 19e6528`) & ICE Retry Reset (`LJM 452ea99`):** Fixes ICE retry exhaustion after long calls by resetting retry counters once connectivity stabilizes (`452ea99`) and allowing configurable recovery (`19e6528`).
3. **Exact SDP & SSRC Token Matching (`LJM #3208`, `#3209`):** Fixes `String.indexOf` substring bugs in `removeGroupsWithSSRC` and SDP parsing that accidentally stripped valid SSRCs whose digits were prefixes of another SSRC.
4. **Streaming Status on Signaling Mute (`LJM #3210`):** Prevents stuck `INACTIVE` video tiles when video mute arrives after source removal on Chrome 144+, Firefox, and Safari (including Electron 42+ / Chromium 148 detection).
5. **Keep Local Mic Alive Until Replacement Succeeds (`JM #18172`):** Stops `_onDeviceListChanged` from killing the working microphone before the replacement track is verified and active.
6. **Prevent Bluetooth Profile Leak on Audio Picker Close (`JM #17667`):** Disposes temporary audio preview tracks when closing audio settings so Bluetooth headsets switch back from HFP call mode to A2DP.
7. **Stop Late `getUserMedia` Streams & Fix Permission Cache (`LJM 55f4704`):** Prevents orphaned camera/mic indicator lights if a user cancels or leaves before gUM resolves.
8. **Firefox Codec & Simulcast Fixes (`LJM 0647ae2`, `0af20c0`, `453b5ba`, `d0a6d27`):** Keeps Firefox 134+ simulcast encoding order intact, avoids broken VP9 sending on Firefox 154–162, disables AV1 decode on Firefox 156, and stops mobile CPU-constrained switches to AV1.
9. **Virtual Background Stability (`JM #18834`, `#18820`, `ec47fab`, `a6b1bd9`, `6db1b14`):** Deduplicates concurrent V2 `init()`, terminates dropped inference workers (fixing memory/WASM leaks), exits insertable-streams loops cleanly, and gates Safari to image-only backgrounds (no blur crash).
10. **P2P ICE Server Preservation (`LJM 5f608d9`) & Invalid P2P Offer Rejection (`LJM #3183`).**

### Security & Privacy Fixes
1. **Remove `watchRTC` URL Override (`JM #18571`):** Removes `analytics.watchRTCEnabled`, `watchRTCConfigParams.rtcApiKey`, and `watchRTCConfigParams.rtcToken` from `configWhitelist.ts` so malicious meeting links cannot exfiltrate call telemetry to an attacker's WatchRTC account.
2. **XMPP Stanza & Namespace Spoofing Fixes (`LJM #3185`, `4dc1516`, `bf7133a`, `9b1c506`):** Reads `<body>`, `<subject>`, `<muc#user>`, `<jingle>`, and moderation elements only as direct children in their proper XML namespaces.
3. **JWT Cleanup & Regex Hardening (`JM #18760`, `b3b5ee8` `#18161`, `#18168`):** Clears stale participant metadata/features when JWT is swapped (`78e5309`); Prosody restricts `room` JWT wildcard regexes to single `.*` (`3692aa5`) and blocks reserved MUC resources.
4. **Block Direct Client-to-Client XMPP Messages (`Docker #2329` + `mod_filter_direct_messages`):** Prevents bypassing MUC chat restrictions via direct account JIDs.
5. **E2EE Double-Key Exchange Fix (`LJM #3179`) & Threshold Disable Fix (`JM #18859`):** Eliminates $O(N^2)$ redundant Olm key messages when E2EE toggles on and properly disables E2EE when `e2ee.maxMode` participant threshold is reached.
6. **Do Not Render i18n Strings as HTML (`JM ee45ad6`):** Eliminates potential XSS surface in translated strings.
7. **Dependency Security Bumps:** `dompurify` `3.4.12` -> `3.5.0`, `i18next-http-backend` `2.2.1` -> `4.0.2`, `semver` `7.5.4` -> `7.8.6`.

---

## 5. Compatibility Analysis With Faceonn & `meet.faceonn.com` Split

### 5.1 Core Conflict Matrix (Faceonn Files vs. Upstream)

| Faceonn File / Module | Faceonn Custom Logic | Upstream Impact & Required Preservation Strategy |
|---|---|---|
| `react/features/app/getRouteToRender.web.ts` | Authoritative SaaS router (`/login`, `/signup` redirect, `/dashboard`, `/admin/*`, `/<roomId>` -> `/public-info` -> `MeetingWaitingRoom` vs JWT-bound `Conference`). | **Never replace.** For `meet.faceonn.com`, add a host-aware branch (see §5.2) so `meet.faceonn.com/` opens meeting creation while `faceonn.com/` remains strictly login-gated. |
| `react/features/auth/*` & `backend/src/auth/*` | Argon2id auth, rotating refresh cookies, closed signup (`403 SIGNUP_DISABLED`), `activeMeetingSession`, `CONFERENCE_JOINED` `host-joined` callback. | **Untouchable.** Upstream `react/features/authentication/*` (OIDC/Prosody login dialog) must remain bypassed/unused on `faceonn.com`. |
| `react/features/base/participants/*` | `FakeParticipant.LoadTest` (`names.json`, gradual add/remove, XMPP `ADD_FAKE_PARTICIPANTS`) + **`participantRoleChanged` anti-takeover guard** (`!activeSession.isHost` forces `participant`). | **Critical Merge Care:** When porting upstream `participants/functions.ts` or `middleware.ts`, **strictly preserve** Faceonn's `participantRoleChanged` moderator-clamp and `LoadTest` count/sync logic. |
| `react/features/chat/*` & `react/features/toolbox/constants.ts` | Disabled `ChatButton` (`visible: false`), `useChatButton()` -> `undefined`, removed `'chat'` from `TOOLBAR_BUTTONS` & `THRESHOLDS`, allowed `LoadTest` in `Chat.tsx`. | **Domain-Gated Restoration:** Restore `'chat'` in `toolbox/constants.ts`, `useChatButton()`, and `ChatButton.tsx` **only when running on `meet.faceonn.com`** (or `config.disableChat !== true`, with `faceonn.com` setting `disableChat: true`). |
| `react/features/prejoin/components/web/Prejoin.tsx` & `PreMeetingScreen.tsx` | Heavily rewritten 2-column `.faceonn-prejoin-wrapper`, custom `<select>` device pickers, hardcoded `'Sourav ▾'` header, `"Touch up"` UI toggle. | **High Conflict Area:** Do **not** overwrite with upstream `Prejoin.tsx`. Port upstream hooks (`setAudioOutputDevice`, `AudioTest` modal trigger, `<ConnectionStatus />`, `device-permissions`) selectively into Faceonn's JSX. *(Also fix the hardcoded `'Sourav ▾'` header!)* |
| `react/features/base/conference/middleware.any.ts` | Commented out `meetingTimeLimitReached` errors; added `fcHostWaitingRoom` / `fcHostRequirePasscode` / `fcHostLiveTranscription` settings apply. | Keep Faceonn's hooks; selectively cherry-pick upstream `pagehide` (`_getUnloadHandlerOptions`) fix cleanly. |
| `react/features/toolbox/components/web/EndConferenceButton.tsx` | Checks `activeSession.isHost`, prompts `EndMeetingConfirmDialog` for recurring series, calls `endOccurrence`/`endSeries`. | **Untouchable.** Upstream made no conflicting changes here. |
| `backend/src/meetings/*` & `backend/src/admin/*` | Occurrence lifecycle, isolated rooms (`faceonn-<roomId>-<hex>`), RBAC, org policy enforcement (`allowChat`, `allowScreenSharing`). | **Authoritative.** For `meet.faceonn.com` open meeting creation, either add a dedicated open-room/anonymous-session endpoint or allow `meet.faceonn.com` to use Faceonn/Jitsi instant rooms per §5.2 without weakening `faceonn.com` guards. |

### 5.2 Architecture for `faceonn.com` vs. `meet.faceonn.com`

To guarantee **zero disruption to `faceonn.com`** (no chat UI, login strictly required to create meetings) while giving **`meet.faceonn.com` full Jitsi features + restored chat + open meeting creation**, two clean architectural choices exist — **Option A (Single Build, Runtime Config + Host Routing)** is strongly recommended over maintaining two divergent Git branches:

1. **NGINX & DNS (`deploy/nginx-faceonn.conf`):**
   - Add a second `server { server_name meet.faceonn.com; ... }` block (with Let's Encrypt cert for `meet.faceonn.com`) serving the same frontend root (`/usr/share/jitsi-meet`) and proxying `/xmpp-websocket`, `/http-bind`, `/api/`, and `/socket.io/` to the same Jitsi & Faceonn backend stack — **except** serving a subdomain-specific `/config.js` (e.g., `/etc/jitsi/web/config.meet.js` or NGINX `sub_filter`/location override) where `disableChat: false` on `meet.faceonn.com` and `disableChat: true` on `faceonn.com`.
2. **Backend Domain & CORS Allowlist (`backend/src/server/http.ts`, `backend/src/auth/tokens.ts`):**
   - Add `https://meet.faceonn.com` to `ALLOWED_ORIGINS` (default list + `.env`).
   - Keep `PUBLIC_DOMAIN` / Prosody virtual host aligned (`faceonn.com` / `meet.jitsi`) so both domains share the same Jicofo/JVB/Prosody cluster seamlessly.
3. **Frontend Host-Aware Behavior (Zero Regression on `faceonn.com`):**
   - **Chat Gating:** In `ChatButton.tsx`, `useChatButton()`, and `toolbox/constants.ts`, replace hardcoded `visible: false` / `return undefined` with standard `!isChatDisabled(state)` (and `config.disableChat = true` on `faceonn.com`, `disableChat = false` on `meet.faceonn.com`), or explicitly check `isMeetSubdomain()` (`window.location.hostname === 'meet.faceonn.com'`). Checking both `config.disableChat` and `isMeetSubdomain()` ensures `faceonn.com` **can never accidentally show chat** even via URL `#config.disableChat=false`!
   - **Open Meeting Creation on `meet.faceonn.com`:**
     - On `faceonn.com`, keep `LandingPage.web.tsx` (`_onStartMeeting` -> `/login?redirect=/dashboard`), `getRouteToRender.web.ts` (`/signup` -> `/login`, `/<roomId>` -> backend `/public-info` gate), and `POST /api/meetings` (`requireAuth`).
     - On `meet.faceonn.com`, `_getRouteToRender` can route `/` to an open instant-meeting launcher (e.g., Faceonn's branded `WelcomePage` / `JoinMeetingView` / `HostMeetingView` or an unauthenticated `LandingPage` variant that generates a room via `generateRoomWithoutSeparator()` and navigates directly to `/<roomId>`), and for `meet.faceonn.com/<roomId>` either:
       - **(Recommended for Enterprise Safety):** Introduce a dedicated backend endpoint `POST /api/meetings/open-instant` (enabled only when request `Origin`/`Host` is `meet.faceonn.com`, rate-limited) that creates a scoped instant meeting + issues a temporary host/participant Jitsi JWT for that room (prefixed e.g. `open-<roomId>` so it can never collide with or take over `faceonn.com` scheduled meetings!), **OR**
       - Route `meet.faceonn.com` to a separate Prosody guest/open MUC subdomain (`open.meet.jitsi`) if `faceonn.com` Prosody requires JWT on all rooms (`ENABLE_AUTH=1`). *(Note: verifying whether Prosody currently runs `token_verification` with `allow_empty_token = false` is essential before finalizing the Prosody step for open rooms!)*

---

## 6. Potential Breaking Changes & Integration Risks

1. **`lib-jitsi-meet` Upgrade (`v2214` -> `v2288`):**
   - Adds new exported constants (`JitsiMediaConnectivityStatus`, `JitsiMediaPermissionStatus`, `MediaRecovery`, `SERVER_FEATURES_UPDATED`). Must update `package.json`, `package-lock.json`, and `react/features/base/lib-jitsi-meet/index.ts` re-exports together.
   - Verify `AudioOutputManager` is opt-in (`config.audioOutput.manager = true`) so it can be toggled safely if any browser edge case appears.
2. **Server vs. Client Version Skew (Prosody Modules):**
   - Upstream `singleAnswer` polls (`#17993`), `closePoll` (`#17994`), `breakoutRoomJoinRestricted` (`#17985`), `share-video` permission (`#17981`), and `mod_filter_direct_messages` (`#2329`) depend on updated Prosody Lua plugins (`resources/prosody-plugins/`) from `jitsi/jitsi-meet` / `docker-jitsi-meet`. Until Prosody containers are updated, keep those UI toggles hidden (`showPollSingleAnswerSetting: false`, `showEndPollButton: false`, `showBreakoutRoomJoinPermissionsModeratorSetting: false`, `showSharedVideoPermissionsModeratorSetting: false`).
3. **Node.js & Build Toolchain:**
   - Upstream `.nvmrc` and `docker-jitsi-meet` moved to Node 24/26, while Faceonn's `deploy/meet` already builds in `node:24-bookworm` (`backend/Dockerfile` uses `node:22-bookworm-slim`). Upstream added `vitest` (`5.0.5`), `happy-dom`, `jsdom`, and `vite` (`8.4.4`) as devDependencies.
4. **Webpack & Bundle Size:**
   - Faceonn already raised `app.bundle` warning limit to `3.5 MiB` (`webpack.config.js`). Adding `AudioTest` (1,093 lines) + `device-permissions` (~1,700 lines) + `react-window` (if not already present) will modestly increase bundle size; test `make compile` and `npm run tsc:web`.
5. **Prejoin / Mobile Deep-Linking Customizations:**
   - Faceonn replaced `PreMeetingScreen.tsx` and `Prejoin.tsx` layouts; blindly merging upstream files would wipe Faceonn's custom branding and break `css/_custom_prejoin.scss`.
6. **Existing Faceonn Technical Debt to Address Alongside Integration:**
   - `PreMeetingScreen.tsx` hardcodes `'S'` and `'Sourav ▾'` in the header.
   - `backend/Dockerfile` omits `src/db/migrations/*.sql`.
   - `config.js` enables `whiteboard` with `example.com` URLs (while `live-config.js` disables it).

---

## 7. Prioritized Integration Roadmap

### Phase 0 — Foundation, Reliability, Security & Subdomain Prep (Week 1)
1. **Upgrade `lib-jitsi-meet` (`v2214` -> `v2288`)** and update `react/features/base/lib-jitsi-meet/index.ts`.
2. **Backport High-Value Security & Stability Fixes:**
   - `configWhitelist.ts` WatchRTC fix (`#18571`), `ee45ad6` i18n HTML fix, `dompurify` `3.5.0` bump.
   - `react/features/media-connectivity/middleware.ts` (`57952ee`).
   - `conference.js` mic-replacement safety (`#18172`) and `AudioSettingsContent.tsx` Bluetooth track disposal (`#17667`).
   - `virtual-background/` Safari gating, `init()` dedupe, and worker leak fixes (`#18834`, `#18820`, `ec47fab`).
   - `base/conference/middleware.any.ts` `pagehide` fix and `base/jwt/middleware.any.ts` stale metadata cleanup (`#18760`).
3. **Prepare `meet.faceonn.com` Infrastructure & Host-Aware Guards:**
   - Update `deploy/nginx-faceonn.conf`, SSL cert (`certbot`), `ALLOWED_ORIGINS`, and host-aware chat/meeting-creation guards so `faceonn.com` stays 100% locked down.

### Phase 1 — Chat Restoration (`meet.faceonn.com` Only) & Audio/Device UX (Week 2)
1. **Restore & Upgrade Chat for `meet.faceonn.com`:**
   - Gate chat visibility (`isMeetSubdomain()` + `!isChatDisabled(state)`), keeping `faceonn.com` forced to disabled.
   - Port all post-fork chat fixes (`9df588f`, `#18007`, `4d6ec9c`, `#18121`, `#18650`, `#18845`, `#18807`, `#18819`, `#18661`, `#18723`, `#18726`, `#18888`) while keeping Faceonn's `FakeParticipant.LoadTest` support.
   - Design and wire open instant-meeting creation on `meet.faceonn.com` (isolated `open-*` room namespace / Prosody guest config check).
2. **Audio Output & Pre-Call Diagnostics:**
   - Integrate `AudioOutputManager` (`cd16bbf`, `config.audioOutput.manager: true`).
   - Port `AudioTest.web.tsx` into Settings > Audio and adapt a clean trigger inside Faceonn's custom `PreMeetingScreen.tsx` (fixing the hardcoded `'Sourav ▾'` header at the same time).
   - Integrate `IceConnectivityCheck` (`5e7de1a`) backed by `turn.faceonn.com` ICE credentials endpoint, plus `452dc04` prejoin audio processing persistence.
   - Port `device-permissions` (`45d9e22`) with UI validation against Faceonn's prejoin modal styling.

### Phase 2 — Participant Moderation, Polls & Scale (Week 3)
1. **Participant Controls & Large-Call Performance:**
   - Port `VolumeSlider` "Mute for me" (`59fbb16`).
   - Port `3bba18d` (`#18861`) screen-share moderation fix.
   - Adapt virtualized participants pane (`a3cf7c2`, `236cb91`, `fc0d72c`, `cfd3dca`) around Faceonn's `FakeParticipant.LoadTest` controls.
2. **E2EE / Translation Exclusion & Accessibility:**
   - Port `7905e7c` (E2EE vs transcription/translation exclusion) + `a1744cc` configurable translation languages.
   - Port keyboard/ARIA accessibility fixes (`#18112`, `#17979`, `#18576`, `#18653`, `#18715`, `#18878`).
3. **Local Recording & Live-Streaming Polish:**
   - Port local recording leak/mic-follow fixes (`#18796`, `e911334`, `78d6376`) and service-agnostic live-streaming dialog (`#17870`).
   - Port user-controlled browser PiP (`d0e34a1`, `9b09691`).

### Phase 3 — Server/Prosody-Coupled Enhancements (Optional / Post-Cluster Update)
1. Upgrade Prosody Docker image / custom Lua plugins (`mod_features_identity`, `mod_filter_direct_messages`, `mod_muc_message_moderation` `#18570`, `mod_muc_displayname` `#18333`, `mod_polls_component`, `mod_muc_breakout_rooms`, `mod_token_verification` `#18168`).
2. Enable server-enforced single-answer polls (`#17993`), closable polls (`#17994`), breakout join restriction (`#17985`), and shared-video moderation (`#17981`).
3. Evaluate `voice-agents` (`#17869`) only if Faceonn launches AI voice participants.

---

## 8. Exact Files and Dependencies Affected

### NPM & Package Dependencies
- `package.json` / `package-lock.json`:
  - `lib-jitsi-meet`: `v2214.0.0+d18b02a4` -> `v2288.0.0+c7e14fff` (**Critical**)
  - `dompurify`: `3.4.12` -> `3.5.0` (**Security**)
  - `i18next-http-backend`: `2.2.1` -> `4.0.2`, `semver`: `7.5.4` -> `7.8.6`
  - Optional (for unit tests): `vitest`, `vite`, `happy-dom`, `jsdom`
  - Optional cleanup: remove `@types/w3c-web-hid` if removing `web-hid`

### Frontend Files by Area
- **Host/Subdomain Split & Routing:** `react/features/app/getRouteToRender.web.ts`, `react/features/auth/components/LandingPage.web.tsx`, `config.js`, `live-config.js`, `deploy/nginx-faceonn.conf`.
- **Chat Restoration & Upgrades (`meet.faceonn.com`):** `react/features/chat/{actions.any.ts,actions.web.ts,functions.ts,hooks.web.ts,middleware.ts,reducer.ts,types.ts}`, `react/features/chat/components/web/{Chat.tsx,ChatButton.tsx,ChatHeader.tsx,ChatInput.tsx,ChatMessage.tsx,EmojiSelector.tsx,MessageContainer.tsx,MessageMenu.tsx,ReactButton.tsx,useFocusFirstItem.ts,useMenuFocusTrap.ts}`, `react/features/toolbox/constants.ts`, `react/features/base/conference/reducer.ts`.
- **Audio, Devices & Prejoin:** `react/features/base/devices/*`, `react/features/device-selection/*`, `react/features/device-permissions/*`, `react/features/media-connectivity/*`, `react/features/base/premeeting/*`, `react/features/prejoin/components/web/Prejoin.tsx`, `react/features/base/media/components/web/AudioTrack.tsx`, `conference.js`, `react/features/settings/components/web/audio/AudioSettingsContent.tsx`, `react/features/base/tracks/{actions.web.ts,functions.any.ts,middleware.any.ts,middleware.web.ts}`.
- **Moderation, Filmstrip, Polls & A11y:** `react/features/video-menu/components/web/{ParticipantContextMenu.tsx,VolumeSlider.tsx}`, `react/features/filmstrip/{actionTypes.ts,actions.web.ts,reducer.ts}`, `react/features/participants-pane/components/web/{MeetingParticipants.tsx,MeetingParticipantItems.tsx,MeetingParticipantItem.tsx}`, `react/features/polls/*`, `react/features/breakout-rooms/*`, `react/features/e2ee/*`, `react/features/subtitles/*`, `react/features/audio-translation/*`.
- **Virtual Background & Security:** `react/features/virtual-background/*`, `react/features/stream-effects/virtual-background/*`, `react/features/base/config/configWhitelist.ts`, `react/features/base/jwt/middleware.any.ts`, `react/features/base/i18n/functions.web.ts`.

### Backend & Infrastructure Files Affected
- `backend/src/server/http.ts` (`ALLOWED_ORIGINS` for `https://meet.faceonn.com`)
- `backend/src/routes/meeting-routes.ts` & `backend/src/meetings/meeting-service.ts` (optional open-instant creation endpoint scoped to `meet.faceonn.com` + `/api/turn/ice-servers` if enabling `preCallTestICEUrl`)
- `deploy/nginx-faceonn.conf` & `deploy/meet` (add `meet.faceonn.com` vhost, SSL check, and config override)
- `docker-compose.yml` & server `.env` (Prosody plugins / env vars when upgrading cluster)

---

## 9. Final Master Feature Classification Table

| Feature | Priority | Compatibility | Complexity | Recommendation |
|---|---|---|---|---|
| **WebRTC/ICE/SDP/E2EE Fixes (`lib-jitsi-meet` v2288)** | P0 (Critical) | Ready to Integrate | Low | Upgrade `lib-jitsi-meet` to `v2288` + update re-exports immediately. |
| **Security Fixes (`watchRTC` whitelist, XMPP namespace, i18n XSS, JWT reset)** | P0 (Critical) | Ready to Integrate | Low | Cherry-pick into Faceonn immediately (`configWhitelist.ts`, `ee45ad6`, `#18760`). |
| **Track/Mic Retention, Bluetooth Leak & Virtual Background Stability Fixes** | P0 (Critical) | Ready to Integrate | Low | Port `#18172`, `#17667`, `#18834`, `#18820`, `ec47fab` into main repo. |
| **`meet.faceonn.com` Subdomain Split (Chat On + Open Create Meeting)** | P0 (Critical) | Requires Adaptation | Medium | Deploy single build with host/config gating: `faceonn.com` unchanged; `meet.faceonn.com` open + chat enabled. |
| **Chat Restoration + Post-Fork Chat Fixes & Keyboard A11y** | P1 (High) | Requires Adaptation | Medium | Restore chat **only on `meet.faceonn.com`** with all post-fork search/unread/moderation/edit fixes. |
| **AudioOutputManager (Reliable Speaker Switching)** | P1 (High) | Ready to Integrate | Low | Integrate `cd16bbf` + enable `config.audioOutput.manager`; wire Faceonn `<select>` pickers. |
| **Media Connectivity Problem Notifications (`media-connectivity`)** | P1 (High) | Ready to Integrate | Low | Add `react/features/media-connectivity/middleware.ts` (`57952ee`). |
| **Mic-to-Speaker Loopback Audio Test (`AudioTest.web.tsx`)** | P1 (High) | Requires Adaptation | Medium | Add to Settings > Audio and adapt a trigger into Faceonn's custom `PreMeetingScreen.tsx`. |
| **8 KB TURN Pre-Call Connectivity Check (`IceConnectivityCheck`)** | P1 (High) | Ready to Integrate | Low–Med | Integrate `5e7de1a` + expose TURN ICE config endpoint for `preCallTestICEUrl`. |
| **Participant Volume "Mute for me" (`VolumeSlider`)** | P1 (High) | Ready to Integrate | Low | Port `59fbb16` cleanly; compatible with Faceonn's `ParticipantContextMenu`. |
| **Device Permission State & OS/Browser Blocked Guide** | P2 (Medium) | Requires Adaptation | Medium | Port `react/features/device-permissions/` and verify styling with custom `Prejoin`. |
| **Screen-Share Moderation Stop Fix (`#18861`)** | P2 (Medium) | Ready to Integrate | Low | Port `react/features/base/tracks/actions.web.ts` fix (`3bba18d`). |
| **Virtualized Participants Pane List (`a3cf7c2`)** | P2 (Medium) | Requires Adaptation | Medium | Port virtualization while preserving Faceonn's `FakeParticipant.LoadTest` UI & sorting. |
| **E2EE vs. Transcription/Translation Mutual Exclusion & Config Languages** | P2 (Medium) | Ready to Integrate | Low | Port `7905e7c` and `a1744cc`. |
| **Accessibility (Keyboard Nav, Focus Traps, ARIA)** | P2 (Medium) | Ready to Integrate | Low–Med | Port `#18112`, `#17979`, `#18576`, `#18653`, `#18715`, `#18878`. |
| **Local Recording Stability & Service-Agnostic Live Streaming** | P2 (Medium) | Ready to Integrate | Low | Port `#18796`, `e911334`, `78d6376`, `#17870`. |
| **User-Controlled Browser PiP (Experimental Settings Tab)** | P3 (Low) | Ready to Integrate | Low | Port `d0e34a1`, `9b09691`. |
| **Single-Answer Polls, Close Poll, Breakout Join Lock & Shared-Video Mod** | P3 (Low) | Requires Infrastructure Changes | Medium | Defer UI toggles until Prosody image/plugins (`mod_polls_component`, `mod_muc_breakout_rooms`, `mod_filter_messages`, `mod_features_identity`) are upgraded. |
| **Prosody Security & Direct-Message Filtering (`#2329`, `#18570`, `#18333`)** | P1 (Infra) | Requires Infrastructure Changes | Low–Med | Update Prosody container/plugins (`docker-jitsi-meet` >= `stable-11509` + latest plugins). |
| **Voice Agents (`voice-agents` + `mod_voice_agent_component`)** | P4 (Defer) | Experimental / Not Prod Ready | High | Defer; requires specialized AI voice-agent backend & Prosody component. |
| **System-Wide Config Notification (`#17946`)** | — | Not Relevant | — | Already Exists in Faceonn (Admin Announcements system). |
| **Preload Script (`preload.min.js`)** | — | Already Exists in Faceonn | — | Already present in baseline; port only minor `ee45ad6`/`fb8e2c9` fixes. |
| **Phone Audio on Prejoin (`78cf40e`) & Native Video Frame Hook (`31326f1`)** | — | Not Relevant | — | Faceonn does not deploy Jigasi SIP dial-in/out or native mobile SDK apps. |
