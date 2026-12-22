# Faceonn vs. Original Jitsi Meet — Comprehensive Technical Audit

**Audit Date:** December 21, 2026  
**Repository Audited:** `/Users/sourav/Desktop/work/meet` (`main` @ `9cdfdc70a`)  
**Upstream Baseline:** `origin/master` @ `63f2b2713a2fe220d8dbab075e70eb2856257916` (tag `jitsi-meet_11302`, `9486`)  
**Scope:** Read-only forensic codebase comparison against the exact historical fork point.

---

## 1. Executive Summary

**Faceonn** (originally prototyped as **FreshCall** before being rebranded in commit `7a7e06b68`) is not merely a re-skinned Jitsi Meet deployment. While it retains Jitsi Meet's core WebRTC media stack (`lib-jitsi-meet` v`2214.0.0+d18b02a4`, Prosody XMPP, Jicofo, JVB, React/Redux conference room, virtual backgrounds, and participant tiles) as its live conferencing engine, it adds a substantial full-stack SaaS and enterprise control plane around and on top of Jitsi Meet.

Across **89 Faceonn engineering commits** (plus 2 upstream Dependabot CI bumps) on top of the exact Jitsi Meet baseline (`63f2b2713a2fe220d8dbab075e70eb2856257916`), development encompasses **212 source files** (**151 added**, **61 modified**, **0 deleted**) totaling **+49,693 / -464 lines of source code** (excluding compiled bundles, `css/all.css`, lockfiles, and binary image assets).

Key engineering pillars independently built in Faceonn:

1. **Custom Authentication, Session Security, and Admin Onboarding (`backend/src/auth/`, `react/features/auth/`):** Argon2id password hashing, 15-minute JWT access tokens, rotating HttpOnly refresh cookies with token-family reuse detection, RBAC enrichment, and closed admin-only user onboarding (`POST /api/auth/register` returns `403 SIGNUP_DISABLED`).
2. **Zoom-Style Meeting Lifecycle, Scheduling, and Occurrence Isolation (`backend/src/meetings/`, `backend/src/db/`):** Instant, scheduled, and recurring meetings (RFC 5545 `RRULE` with DST-safe timezone wall-clock expansion), rolling 90-day occurrence materialization, isolated per-session Jitsi room names (`faceonn-<roomId>-<hex>`), host-in-room entry guards, alternative hosts, passcode hashing, guest join without accounts, and `.ics`/Google/Outlook calendar integrations.
3. **Enterprise Admin Control Center (`react/features/admin/`, `backend/src/admin/`):** A 40+ section administrative console backed by **91 `/api/admin/*` endpoints**, 5 platform admin roles + 5 organization roles across 45 granular permissions, organization policy enforcement, billing/subscription/invoice/coupon ledger, support ticketing with SLA tracking, moderation, announcements, audit logging with CSV export, security monitoring, API key management, feature flags, and infrastructure telemetry.
4. **Custom Pre-Meeting, Landing, Dashboard, and Build-Update UX (`react/features/app/`, `react/features/welcome/`, `react/features/prejoin/`):** Complete replacement of Jitsi's default entry routing with a SaaS landing page, user dashboard, pre-start/waiting-for-host/passcode gate screens, redesigned prejoin screen, build-version drift detector (`BuildUpdatePrompt.web.tsx` + `EmitBuildVersionPlugin`), and gradual synthetic/dummy participant injection.
5. **Infrastructure & Deployment Automation (`deploy/`, `docker-compose.yml`, `backend/Dockerfile`):** Multi-container Jitsi + Coturn + NGINX + Node.js backend + PostgreSQL orchestration and automated `deploy/meet` build/deploy/rollback/healthcheck CLI.
6. **Dormant/Detached Subsystems:** A standalone Mediasoup SFU + Socket.IO signaling server (`backend/src/media/`, `backend/src/rooms/`, `backend/src/signaling/`) and two in-meeting collaboration modules (`react/features/shared-browser/`, `react/features/shared-pdf/`) exist in the repository but are currently unreferenced or detached from the active conference UI.

---

## 2. Original Jitsi Meet Baseline

### 2.1 Fork Point Verification

Git history from upstream `jitsi/jitsi-meet` is **fully preserved** in the local repository (`14,381` total commits on `main`).

- **Exact Merge Base (`git merge-base main origin/master`):** `63f2b2713a2fe220d8dbab075e70eb2856257916`
- **Upstream Tags at Base:** `jitsi-meet_11302`, `9486` (`origin/master`, `origin/HEAD`)
- **Base Commit:** `fix(logging): strip JWT signatures before logging (#17900)` by `bgrozev <boris@jitsi.org>` (date: `2026-09-28 16:13:09 -0500`)
- **First Divergence Commit:** `934b03773` (`UI Customizations for Fresh Call`, `2026-09-29 13:45:32 +0530`), whose direct parent is `63f2b2713a2fe220d8dbab075e70eb2856257916`.
- **Total Commits Since Baseline:** `91` commits (`89` Faceonn commits by `halfengineer` + `2` Dependabot commits updating `actions/upload-artifact` to `v7.0.1`: `eb1c7596c`, `067e44f7a`).
- **Time Span of Custom Development:** `2026-09-29` through `2026-11-19`.

### 2.2 Baseline Assumptions & Limitations

1. All comparisons in this audit are computed directly against commit `63f2b2713a2fe220d8dbab075e70eb2856257916` (`origin/master`), avoiding false positives from later upstream Jitsi changes.
2. External container images (`ghcr.io/jitsi/web`, `prosody`, `jicofo`, `jvb` in `docker-compose.yml`) and upstream `resources/prosody-plugins/*.lua` were **not** modified in Git; server-side Prosody/JVB `.env` runtime files live outside the repository on the host (`STACK_DIR` in `deploy/meet`).
3. Root `package.json` retains Jitsi's `name: "jitsi-meet"` and `lib-jitsi-meet` (`v2214.0.0+d18b02a4`), with only `lucide-react` (`^1.48.0`), `react-pdf` (`^11.0.0`), and `test:backend`/`test:e2e` scripts added.

---

## 3. Faceonn Architecture Overview

Faceonn operates as a **hybrid dual-plane architecture**: a custom Node.js/Express/TypeScript SaaS control plane paired with Jitsi Meet's XMPP/WebRTC media plane.

```text
Browser (Jitsi React/Redux SPA + Faceonn Auth/Dashboard/Admin UI)
   │
   ├── HTTPS /api/* ──────────────────────► NGINX (/etc/nginx) ──► Faceonn Backend (Express :3000)
   │   (Auth, Scheduling, Lifecycle,                                    ├── PostgreSQL (or In-Memory fallback)
   │    Guest Join, Jitsi JWT Minting,                                  ├── Admin RBAC & 14 Domain Services
   │    Enterprise Admin Control Center)                                ├── Meeting & Recurrence Engine
   │                                                                    └── Dormant Socket.IO + Mediasoup SFU
   │
   └── WSS /xmpp-websocket + UDP :10000 ──► NGINX (:8000 / stream) ─► Jitsi Stack (Docker/Podman)
       (Conference Signaling + Media,                                   ├── Prosody (JWT Auth via APP_SECRET)
        authorized by backend-signed JWT)                               ├── Jicofo (Conference Focus)
                                                                        ├── JVB (Videobridge SFU)
                                                                        └── Coturn (TURN/TURNS :3478/:443)
```

### Architectural Evolution Observed in History

1. **Phase 1 — FreshCall Custom SFU Prototype (`934b03773`–`d51191649`):** Initial UI reskinning (`WelcomePage`, `HostMeetingView`, `JoinMeetingView`, `Prejoin`), followed by building a custom Express + Socket.IO + Mediasoup SFU backend (`backend/src/media/`, `backend/src/rooms/`, `backend/src/signaling/`) and temporarily bypassing Jitsi's `Conference` component (`d51191649`).
2. **Phase 2 — Return to Jitsi Media Plane (`80ab44539`–`9cdfdc70a`):** Commit `80ab44539` restored Jitsi's `Conference` UI while keeping the custom backend as the authoritative control plane. The backend mints Prosody-compatible HS256 JWTs (`generateJitsiMeetingToken` in `backend/src/auth/tokens.ts`), enforces room/occurrence lifecycles, and gates conference entry via `getRouteToRender.web.ts` and `MeetingWaitingRoom.web.tsx`.

---

## 4. Major Custom Features (End-to-End Execution Traces)

### 4.1 Authentication & Rotating Refresh Session System

- **Original Jitsi Behavior:** Jitsi Meet web has no built-in user account database, login UI, or session management; authentication relies on external OIDC/JWT providers or Prosody internal XMPP auth.
- **Faceonn Implementation:**
  1. On app mount (`react/features/app/components/AbstractApp.ts`), `AbstractApp.componentDidMount` dispatches `initAuth()` (`react/features/auth/actions.ts`) before `_openURL()` navigates.
  2. While `isAuthInitializing(state)` is `true`, `_getRouteToRender` (`react/features/app/getRouteToRender.web.ts`) renders `AuthLoadingScreen.web.tsx` to prevent UI flicker.
  3. `initAuth()` calls `POST /api/auth/refresh` (`authApiClient.refresh()`) with `credentials: 'include'`.
  4. `auth-routes.ts` reads the `faceonn_refresh_token` HttpOnly cookie, calls `authService.refresh()`, hashes the token with SHA-256 (`hashToken`), looks up the session in `session-repository.ts`, detects revoked-token reuse (revoking the entire `family_id` and recording a `token_reuse` security event), rotates the refresh token, issues a 15-minute HS256 access token (`generateAccessToken`), and enriches the user object (`enrichSafeUser`) with organization scope, `adminScope`, `platformRole`, `orgRole`, and `permissions`.
  5. Public registration (`POST /api/auth/register` and `/signup`) is disabled: `auth-routes.ts` returns `403 SIGNUP_DISABLED`, and `/signup` in `getRouteToRender.web.ts` redirects to `/login` or `/dashboard`. Users are provisioned solely by admins via `POST /api/admin/users` (`AdminOnboardingView.web.tsx` or `UsersPage.web.tsx`).

### 4.2 Authoritative Meeting Entry Gate, Waiting Room & Guest Join

- **Original Jitsi Behavior:** Navigating to `/<roomName>` immediately loads `Prejoin` or `Conference`, creating the MUC room on demand; the first participant in an unauthenticated room typically receives moderator privileges (`ENABLE_AUTO_OWNER`).
- **Faceonn Implementation:**
  1. Navigating to `/<roomId>` hits `_getRouteToRender` (`react/features/app/getRouteToRender.web.ts` lines 139–266).
  2. Before rendering `Conference` or connecting to Prosody, the frontend calls `GET /api/meetings/:roomId/public-info` (`authApiClient.getPublicMeetingInfo`).
  3. Backend `meetingAuthorizationService.resolveMeetingAccess()` (`backend/src/meetings/meeting-authorization-service.ts`) resolves series status (`cancelled`, `expired`, `disabled`), ensures/sweeps `meeting_occurrences`, checks active `meeting_sessions`, verifies `host_joined_at` / `joinBeforeHost`, and returns safe public metadata (never leaking passcodes or JWTs).
  4. If the meeting is not found, cancelled, expired, ended, or `waiting_for_host` (or if the user is unauthenticated), `_getRouteToRender` renders `MeetingWaitingRoom.web.tsx`.
  5. `MeetingWaitingRoom` renders state-specific Zoom-style screens:
     - **Host Pre-Start (`host_pre_start`):** Lets owner/alternative host preview participant view or click **Start Meeting** (`POST /api/meetings/:id/start`), which atomically creates an isolated session and mints a moderator JWT.
     - **Waiting for Host (`waiting_for_host`):** Displays live 1-second countdown and auto-polls `/public-info` every 5 seconds until the host actually joins the conference.
     - **Guest Join (`guest_join`):** Allows unauthenticated attendees (when `requireAuthentication` is false) to enter a display name (persisted in `localStorage.faceonn_guest_name`) and optional passcode, calling `POST /api/meetings/:roomId/guest-join` (`meetingService.guestJoinMeeting`), which mints a non-moderator JWT (`isModerator: false`).
     - **Passcode Gate (`passcode_required`):** Verifies passcode against SHA-256 `passcode_hash` via `crypto.timingSafeEqual`.

### 4.3 Host-in-Room Entry Guard & Anti-Takeover Protection

- **Original Jitsi Behavior:** Jitsi relies on XMPP/Prosody roles and `ENABLE_AUTO_OWNER`; a participant entering first could gain moderator rights or bypass dashboard start sequencing.
- **Faceonn Implementation:**
  1. `authApiClient.getMeetingToken()` passes `autoStart=false` from URL entry (`getRouteToRender.web.ts`), preventing passive link visits from auto-starting a scheduled meeting.
  2. When a host enters the actual Jitsi room (`CONFERENCE_JOINED` in `react/features/auth/middleware.ts`), the frontend calls `POST /api/meetings/:id/host-joined` -> `meetingService.recordHostJoined()` -> `meetingSessionRepository.markHostJoined()`, setting `host_joined_at` and `host_in_room = TRUE` (migrated via `002_host_joined_tracking.sql`). Leaving triggers `POST /api/meetings/:id/host-left`.
  3. Until `session.host_joined_at` is set (unless `joinBeforeHost` is enabled), `getMeetingOrJoin` and `guestJoinMeeting` reject non-hosts with `403 WAITING_FOR_HOST`.
  4. Client-side defense-in-depth in `react/features/base/participants/actions.ts` (`participantRoleChanged`, lines 407–414): if `state['features/auth']?.activeMeetingSession` marks `!activeSession.isHost`, any XMPP/MUC `moderator` role event for the local participant is downgraded to `PARTICIPANT_ROLE.PARTICIPANT`.

### 4.4 Enterprise Meeting Series, Recurring Occurrences & Isolated Jitsi Rooms

- **Original Jitsi Behavior:** Room names in URLs map 1:1 to Prosody MUC rooms; ending a meeting does not maintain occurrence history or prevent link reuse for past sessions.
- **Faceonn Implementation:**
  1. `ScheduleMeetingView.web.tsx` submits `POST /api/meetings/schedule` (`meetingService.scheduleMeeting`) with title, description, start time, IANA timezone, duration, recurrence (`daily`, `weekdays`, `weekly`, `monthly` by day-of-month or nth-weekday), PMI option, passcode, waiting room, `joinBeforeHost` + lead minutes, `muteOnEntry`, `allowScreenSharing`, `allowChat`, `allowRecording`, `requireAuthentication`, alternative hosts (verified Faceonn users via `GET /api/meetings/users/search`), and invitees.
  2. `meetingRecurrenceService` (`backend/src/meetings/meeting-recurrence-service.ts`) builds RFC 5545 `RRULE` strings and expands a rolling 90-day occurrence window using two-pass DST-safe `zonedWallClockToUtc()`.
  3. `meetingSessionRepository.buildIsolatedJitsiRoomName()` creates an internal random Jitsi room name (`faceonn-<cleanPublicRoomId>-<10hex>`) per active occurrence session, stored in `meeting_sessions` with a PostgreSQL partial unique index (`idx_unique_active_session_per_occurrence WHERE status = 'active'`). The backend mints the Jitsi JWT scoped to `session.jitsi_room_name` and dispatches `setRoom(jitsiRoomName)` in the browser.
  4. Clicking **End Conference** (`react/features/toolbox/components/web/EndConferenceButton.tsx`) checks `activeSession.isHost`; for recurring meetings it opens `EndMeetingConfirmDialog.web.tsx` allowing the host to choose **End Meeting** (`POST /api/meetings/:id/end-occurrence`, preserving future occurrences and resetting the series to `scheduled`) or **End Meeting Series** (`POST /api/meetings/:id/end-series`, cancelling all future occurrences and invalidating the link).

### 4.5 Enterprise Admin Control Center (`/admin/*`)

- **Original Jitsi Behavior:** None.
- **Faceonn Implementation:**
  - **Routing & Shell:** `getRouteToRender.web.ts` guards `/admin` and `/admin/*` using `isAuthenticated` and `isAdminUser`, rendering `AdminControlCenter.web.tsx`.
  - **RBAC (`backend/src/admin/rbac.ts`):** 5 platform roles (`super_admin`, `platform_admin`, `support_admin`, `billing_admin`, `technical_admin`), 5 organization roles (`org_owner`, `org_admin`, `meeting_admin`, `member`, `guest`), and **45 fine-grained permissions** (`ALL_PERMISSIONS`). Organization admins are strictly isolated via `assertOrgScope()`.
  - **Capabilities across 10 page modules & 14 backend services:** Overview KPIs & analytics charts (`AdminCharts.web.tsx`), Live Meeting Monitoring (`live/meetings`, `live/metrics`), User Management & CSV export, Organizations & Policy Enforcement (`enforceMeetingPoliciesForUser` automatically clamps meeting duration, enforces passcodes/waiting rooms/auth/feature flags per org), Invitations (single & bulk CSV), Meetings Directory & Admin Terminate/Disable, Recordings Metadata & Retention/Soft-Delete/Restore, Billing & Subscriptions/Payments/Refunds/Invoices/Coupons, Support Tickets with SLA tracking & internal notes, Moderation Reports, Platform Announcements, Security Events/Active Sessions/API Keys (`fck_live_...` SHA-256 hashed), Audit Logs & CSV export, Platform Settings & Feature Flags, and Infrastructure Telemetry (Mediasoup SFU, Express API latency/P95/P99, PostgreSQL pool, Socket.IO, plus optional external probes for Redis, JVB Colibri, Prosody, Jicofo, and Coturn).

### 4.6 Gradual Synthetic / Dummy Participants (`FakeParticipant.LoadTest`)

- **Original Jitsi Behavior:** Jitsi supports `FakeParticipant` variants (`LocalScreenShare`, `RemoteScreenShare`, `SharedVideo`, `Whiteboard`) but has no UI or XMPP sync mechanism for injecting synthetic named participants.
- **Faceonn Implementation:**
  - `react/features/base/participants/types.ts` adds `FakeParticipant.LoadTest`.
  - `react/features/base/participants/names.json` provides **292 Indian names**.
  - Moderators see controls in `MeetingParticipants.tsx` (`Add`, `Remove`, `Remove All`, `Stop`, plus pending add/remove counters from `reducer.ts`).
  - `addFakeParticipants()` / `removeFakeParticipants()` in `react/features/base/participants/actions.ts` queue entries and process them sequentially with randomized timers (`500–1500ms` initial, `1000–4000ms` subsequent), broadcasting the authoritative list to other clients over Jitsi XMPP commands (`conference.sendCommand('ADD_FAKE_PARTICIPANTS', ...)`), received in `base/participants/middleware.ts`.
  - `getParticipantCount()` in `base/participants/functions.ts` includes `LoadTest` participants in room count, `StatusIndicators.tsx` / `Thumbnail.tsx` render tile indicators, and `FakeParticipantContextMenu.tsx` lets moderators remove individual dummy participants.

### 4.7 Live Build Detection & Cache-Clearing Hard Refresh

- **Original Jitsi Behavior:** Static `?v=...` query strings in `index.html` without runtime drift detection.
- **Faceonn Implementation:**
  - `webpack.config.js` adds `EmitBuildVersionPlugin` emitting `build/version.json` (copied by `Makefile` to `libs/version.json`) and injects `__FACEONN_BUILD_VERSION__` via `webpack.DefinePlugin`.
  - `BuildUpdatePrompt.web.tsx` (mounted in `App.web.tsx`) polls `/libs/version.json` every 60 seconds (and on tab focus/visibility change with a 15s throttle). On mismatch, it shows a toast prompting **"Refresh Now"** (`performHardRefresh` purges `window.caches`, unregisters Service Workers, revalidates loaded same-origin scripts/CSS with `cache: 'reload'`, and navigates with `?_refresh=<version>`) or **"Later"** (5-minute snooze).

---

## 5. Frontend Customizations

### 5.1 Entry Routing, App Lifecycle & Global Styles

- `react/features/app/components/AbstractApp.ts`: Dispatches `initAuth()` on mount before `_openURL()`.
- `react/features/app/components/App.web.tsx`: Mounts `<BuildUpdatePrompt />`.
- `react/features/app/getRouteToRender.web.ts`: Replaces simple Welcome/Conference branching with full SPA routing: `/login`, `/signup` (redirected), `/dashboard`, `/admin/*`, `/` & `/test` (`DashboardPage` vs `LandingPage`), and `/<roomId>` (backend public-info check -> `MeetingWaitingRoom` or JWT-authorized `Conference`).
- `react/features/app/getRouteToRender.native.ts`: Minor signature compatibility adjustment (`_dispatch?: any`).
- `react/features/app/middlewares.any.ts`, `middlewares.web.ts`, `middlewares.native.ts`, `reducers.any.ts`, `reducers.web.ts`, `types.ts`: Register `auth`, `shared-browser`, and `shared-pdf` Redux slices and middlewares.
- `css/_base.scss`: Relaxes `overflow: hidden` on `html`/`body` for `.test-welcome-page-html`, `.faceonn-dash-html`, `.faceonn-auth-html` (and `.faceonn-admin-html` in `_custom_admin.scss`) so SaaS pages scroll naturally.
- `css/main.scss`: Imports 7 new SCSS partials (`_custom_welcome.scss`, `_custom_prejoin.scss`, `_custom_join_meeting.scss`, `_custom_test_welcome.scss`, `_custom_auth.scss`, `_custom_schedule.scss`, `_custom_admin.scss` — totaling **8,515 lines** of custom SCSS).

### 5.2 Custom Auth, Dashboard & Scheduling Components (`react/features/auth/`)

- `LandingPage.web.tsx` (1,070 lines): Full marketing landing page with navbar, hero, features, device showcase, modals (Join Meeting, Quick Schedule), newsletter form, and footer.
- `DashboardPage.web.tsx` (1,322 lines): Glassmorphism workspace with left sidebar (`Home`, `Meetings`, `Recordings` placeholder/info, `Users` -> `AdminOnboardingView`, `Settings`, `Profile`), dark/light theme toggle, New Meeting dropdown, Upcoming/Previous/Personal Meeting Room tabs, instant start, link/invite copy, cancel modal, and link to `/admin`.
- `ScheduleMeetingView.web.tsx` (974 lines), `EditMeetingView.web.tsx` (343 lines), `ScheduleConfirmationView.web.tsx` (221 lines), `MeetingDetailsView.web.tsx` (627 lines): Full scheduling, recurrence configuration, alternative host user search, invitee chips, occurrence list, `.ics`/Google/Outlook export (`utils/calendar.ts`, `utils/timezones.ts`).
- `MeetingWaitingRoom.web.tsx` (993 lines): Multi-state Zoom-style gate (`loading`, `waiting_for_host`, `host_pre_start`, `guest_join`, `auth_required`, `not_found`, `expired`, `passcode_required`, `cancelled`, `ended`, `entering`, `error`).
- `LoginPage.web.tsx` (163 lines), `SignUpPage.web.tsx` (249 lines, currently unreachable due to `/signup` redirect), `AdminOnboardingView.web.tsx` (471 lines), `UserMenu.web.tsx` (99 lines), `AuthLoadingScreen.web.tsx` (14 lines), `EndMeetingConfirmDialog.web.tsx` (103 lines), `PasscodePromptModal.web.tsx` (77 lines).

### 5.3 Modified Core Jitsi Conference & Pre-Meeting Components

| File | Original Jitsi Behavior | Faceonn Customization |
|---|---|---|
| `react/features/base/premeeting/components/web/PreMeetingScreen.tsx` | Jitsi pre-meeting card with room title, watermark, and side preview. | Redesigned 2-column layout (`.faceonn-prejoin-wrapper`) with Faceonn header, background effects pill, live time display, and `Toolbox`. Note: header hardcodes avatar `'S'` and `'Sourav ▾'`. |
| `react/features/prejoin/components/web/Prejoin.tsx` | Jitsi `ActionButton` with join-without-audio dropdown and device toolbox. | Replaced join controls with custom mic/camera/speaker `<select>` dropdowns, virtual background blur toggle, "Touch up my appearance" toggle (UI-only local state), and Cancel/Join buttons. |
| `react/features/deep-linking/components/DeepLinkingMobilePage.web.tsx` | Jitsi logo, "Join in app" button, mobile app download link, and "Join in browser" link. | Replaced logo with `Faceonn` heading, removed mobile app download/native-app buttons, renders single `"Join meeting"` button for supported mobile browsers. |
| `react/features/chat/components/web/ChatButton.tsx`, `native/ChatButton.ts`, `hooks.web.ts`, `toolbox/constants.ts` | Chat button visible when chat is enabled. | **Disabled from toolbar:** `visible: false` hardcoded on web & native `ChatButton`, `useChatButton()` returns `undefined`, and `'chat'` removed from `THRESHOLDS`, `NATIVE_THRESHOLDS`, `MAIN_TOOLBAR_BUTTONS_PRIORITY`, `TOOLBAR_BUTTONS`, `NATIVE_TOOLBAR_BUTTONS`, `VISITORS_MODE_BUTTONS`. |
| `react/features/chat/components/web/Chat.tsx` | Filters out all `fakeParticipant` entries from private chat dropdown. | Allows `FakeParticipant.LoadTest` in options filter (note: chat UI itself is hidden from toolbar). |
| `react/features/time-timer/functions.any.ts` | Returns `state['features/base/config']?.timeTimer?.enabled !== false`. | `isTimeTimerEnabled()` hardcoded to `return false;`. |
| `react/features/base/react/components/web/Watermarks.tsx` | Shows Jitsi watermark based on `SHOW_JITSI_WATERMARK` & room state. | `_showJitsiWatermark` hardcoded to `false`. |
| `react/features/base/icons/svg/screenshare.svg` | Standard Jitsi screenshare SVG icon. | Replaced with Zoom-style monitor + upward arrow SVG. |
| `react/features/conference/components/web/Conference.tsx` | Sets `document.title` using `interfaceConfig.APP_NAME`. | Hardcodes `document.title = \`${this.props._roomName} \| Faceonn\``. |
| `react/features/conference/middleware.any.ts` | Disables iframe embedding if `disableIframeAPI` is set (`_checkIframe`). | Changed `if (isEmbedded() && ...)` to `if (false)` so iframe embedding check never triggers. |
| `react/features/base/conference/middleware.any.ts` | Shows `meetingTimeLimitReached` error on `CONFERENCE_FAILED` / `CONNECTION_FAILED`; runs standard role-changed handling. | Commented out both `meetingTimeLimitReached` error dispatches; added `fcHostWaitingRoom`, `fcHostRequirePasscode`, `fcHostLiveTranscription` handling in `_participantRoleChanged` (coupled to `base/settings/reducer.ts` and legacy `HostMeetingView`). |
| `react/features/base/app/components/BaseApp.tsx` | Returns `null` when `this.state.hasError` is `true`. | Commented out `// return null;` inside `if (hasError)` block. |
| `react/features/toolbox/components/web/EndConferenceButton.tsx` | Visible to `_isLocalParticipantModerator`; dispatches `endConference()`. | Uses `activeSession.isHost` when available; opens `EndMeetingConfirmDialog` for recurring meetings or calls `authApiClient.endOccurrence()` before `endConference()`. |

### 5.4 Early / Superseded & Detached Frontend Modules

- **Legacy FreshCall Welcome Views (`react/features/welcome/components/`):** `WelcomePage.web.tsx` was rewritten into a FreshCall/Faceonn marketing shell with `HostMeetingView.web.tsx` (214 lines), `JoinMeetingView.web.tsx` (187 lines), and `TestWelcomePage.web.tsx` (1,018 lines). Since `getRouteToRender.web.ts` now routes `/` and `/test` directly to `LandingPage` or `DashboardPage`, these four views are largely superseded (reachable only if routing falls through to `_getWebWelcomePageRoute`).
- **Shared Browser (`react/features/shared-browser/`, 11 files, 859 lines):** Built in commits `e7e0b0bf2`–`7223d898f` using a Cloudflare Worker proxy (`https://browser-proxy.souravdubey754.workers.dev/`) and XMPP commands to sync URL/scroll/click across participants. UI/toolbar hooks and `LargeVideo.web.tsx` mounting were removed in commit `a9e991e8f`, though the Redux reducer and middleware remain registered in `reducers.any.ts` / `middlewares.any.ts`.
- **Shared PDF (`react/features/shared-pdf/`, 10 files, 870 lines):** Built in commits `9267b27c7`–`e8a6f9ad9` for synchronized PDF viewing (`react-pdf` dependency later replaced by native `<iframe>`). UI/toolbar hooks and `LargeVideo.web.tsx` mounting were also removed in `a9e991e8f`, while reducer and middleware remain registered.

---

## 6. Backend Customizations

The entire `backend/` directory (**70 added files**, **18,410 lines** including `package-lock.json`; **13,006 lines** excluding lockfile) is 100% custom Faceonn engineering built on Node.js, Express 5, TypeScript, PostgreSQL (`pg`), Argon2, `jsonwebtoken`, `socket.io`, `ioredis`, and `mediasoup`.

### 6.1 Module Breakdown (`backend/src/`, 54 files)

| Layer | Files | Purpose & Key Capabilities |
|---|---|---|
| **Entry & Servers** | `index.ts`, `server/http.ts`, `server/socket.ts`, `middleware/api-metrics.ts` | Bootstraps DB/migrations/seeds/bootstrap admin, Express REST server with CORS allowlist, `/health`, API latency/P95/P99 & rolling log capture, and authenticated Socket.IO server. |
| **Auth & Security** | `auth/auth-service.ts`, `auth/middleware.ts`, `auth/password.ts`, `auth/rate-limiter.ts`, `auth/tokens.ts` | Argon2id (`64MB`, `t=3`, `p=4`), password policy, in-memory IP rate limiters, JWT access tokens (15m), refresh rotation + family reuse revocation, Prosody JWT minting (`generateJitsiMeetingToken`). |
| **Database & Repos** | `db/database.ts`, `db/schema.sql`, `db/migrations/001_enterprise_admin.sql`, `002_host_joined_tracking.sql`, `db/types.ts`, 9 repository files (`*-repository.ts`, `admin-store.ts`) | Dual-mode persistence: transactional PostgreSQL with versioned migrations (`schema_migrations`) **plus** full in-memory fallback for tests/dev. Enforces single active session per occurrence via `FOR UPDATE` + partial unique index. |
| **Meetings & Scheduling** | `meetings/meeting-service.ts`, `meeting-authorization-service.ts`, `meeting-recurrence-service.ts`, `meeting-calendar-service.ts`, `meeting-events.ts` | Instant/scheduled/recurring lifecycle, RFC 5545 RRULE + DST-safe expansion, `.ics` generation with 75-octet line folding, Google/Outlook URLs, guest join, host entry guard, isolated Jitsi rooms. |
| **Enterprise Admin** | `admin/rbac.ts`, `admin-middleware.ts`, `admin-user-service.ts`, `admin-meeting-service.ts`, `organization-service.ts`, `analytics-service.ts`, `audit-service.ts`, `billing-service.ts`, `comms-service.ts`, `config-service.ts`, `global-search-service.ts`, `infrastructure-service.ts`, `recording-service.ts`, `security-service.ts`, `support-service.ts` | Full multi-tenant organization isolation, RBAC middleware, 15s cached KPI analytics, policy enforcement, recording metadata & retention, billing ledger, support SLA tickets, moderation, announcements, audit CSV export, API keys, and infra probes. |
| **Routes** | `routes/auth-routes.ts` (7), `routes/meeting-routes.ts` (30), `routes/admin-routes.ts` (91) + `/health` | **129 REST endpoints** covering auth, meetings, occurrences, calendar export, guest join, and enterprise administration. |
| **Dormant Media / SFU** | `media/codecs.ts`, `router-manager.ts`, `transport-manager.ts`, `worker-manager.ts`, `rooms/participant.ts`, `room-manager.ts`, `room.ts`, `signaling/handler.ts` | Multi-worker Mediasoup v3.27.1 SFU (1 worker/CPU core, UDP/TCP `10000–10100`) and Socket.IO WebRTC signaling (`room:join`, `media:create-transport`, `media:produce`, `media:consume`). Currently unused by frontend conference flow. |

### 6.2 Automated Test Suites (`backend/tests/`, `backend/e2e/`)

Nine test files totaling **2,588 lines** (Vitest + Supertest + `socket.io-client`, plus Playwright E2E):
- `auth.test.ts` (431 lines), `frontend-auth.test.ts` (169 lines), `meetings.test.ts` (169 lines), `scheduling.test.ts` (445 lines), `lifecycle.test.ts` (355 lines), `host-entry-guard.test.ts` (160 lines), `admin-enterprise.test.ts` (485 lines), `socket.test.ts` (98 lines), and `backend/e2e/faceonn-e2e.spec.ts` (276 lines). *(Note: test suites were inspected but not executed during this read-only audit.)*

---

## 7. Authentication and Security Changes

1. **Public Signup Lockdown:** `POST /api/auth/register` returns `403 SIGNUP_DISABLED`; `/signup` redirects to `/login`. Only admins can create user accounts (`POST /api/admin/users`) with optional 12-char cryptographically random temporary passwords.
2. **Password & Session Hardening:** Passwords use Argon2id (`memoryCost: 65536`, `timeCost: 3`, `parallelism: 4`). Refresh tokens are 256-bit random hex strings hashed with SHA-256 in `sessions` and delivered via `httpOnly`, `sameSite: 'lax'`, `secure` (in prod) cookies. Reusing a revoked token revokes the entire `family_id` and emits a `token_reuse` security event.
3. **Backend-Authoritative Jitsi JWT Minting (`generateJitsiMeetingToken`):** Only `owner` or verified `alternative_hosts` receive `context.user.moderator: true`. Guests and standard participants receive `moderator: false`. Features (`screen-sharing`, `lobby`) reflect meeting settings and organization policies.
4. **Meeting Access & Passcode Security:** Passcodes are hashed with SHA-256 and verified via `crypto.timingSafeEqual`; plaintext passcodes are stripped before persisting `settings` JSONB. Disabled (`is_disabled`), cancelled, or expired meetings are rejected at `/public-info`, `/token`, `/join`, and `/guest-join`.
5. **Host-In-Room Guard & Client Role Clamp:** Prevents attendees from entering before `host_joined_at` (when `joinBeforeHost` is off) and blocks client-side MUC auto-owner elevation in `participantRoleChanged`.
6. **Admin RBAC & Audit Trail:** Enforces `requireAuth` -> `requireAdminAccess` -> `requirePermission(...)` -> `assertOrgScope()`, rate-limits sensitive admin mutations (`adminSensitiveActionLimiter`, default 120 req/15m), attaches `X-Correlation-Id`, and logs admin actions to `audit_logs`.
7. **API Keys:** Generated as `fck_live_<48 hex>`, stored only as SHA-256 hash + 16-char prefix, with plaintext returned once on creation.

---

## 8. Meeting Management Enhancements

Compared to Jitsi Meet's ephemeral, stateless room-name model, Faceonn introduces a complete Zoom-equivalent meeting lifecycle:

- **Room Types:** Instant meetings (24h expiry), Scheduled one-time meetings, Personal Meeting ID (`users.pmi`), and Recurring Series (`daily`, `weekdays`, `weekly`, `monthly` by day-of-month or nth-weekday).
- **Occurrence & Session Separation:** A permanent public link (e.g., `/abc-def-ghi`) maps to individual `meeting_occurrences` rows, and each live start creates a unique `meeting_sessions` row with an isolated Jitsi room (`faceonn-abc-def-ghi-<hex>`), preventing participants from lingering in or reusing yesterday's Jitsi MUC room.
- **Missed Occurrence Sweeper:** `meetingAuthorizationService.sweepMissedOccurrences()` automatically marks overdue unstarted occurrences as `missed` after `MEETING_MISSED_GRACE_MINUTES` (default 30 min) without breaking recurring series continuity.
- **Alternative Hosts & Invitees:** Verified Faceonn users can be assigned as alternative hosts (`meeting_alternative_hosts`), allowing them to start/end occurrences without gaining full series-delete privileges (reserved for `owner_user_id`).
- **Calendar Exports:** RFC 5545 `.ics` download (`GET /api/meetings/:id/calendar.ics`) with `VALARM`, `RRULE`, and `ATTENDEE` lines, plus pre-formatted Google Calendar and Outlook Web deeplinks.

---

## 9. WebRTC and Communication Changes

- **Jitsi Core Media Stack:** Unchanged. `lib-jitsi-meet` (`v2214.0.0+d18b02a4`), JVB, Jicofo, Prosody Lua plugins (`resources/prosody-plugins/`), and Jitsi's WebRTC peer connection / simulcast / adaptive video pipeline remain at the exact upstream baseline.
- **Configuration Changes (`config.js`, `live-config.js`):**
  - `config.js`: Uncommented `whiteboard` block (`enabled: true`, still pointing to upstream placeholder `https://excalidraw-backend.example.com`) and set `defaultLogoUrl: ''`.
  - `live-config.js`: Captured deployment config pointing `bosh` to `https://faceonn.com/http-bind`, `websocket` to `wss://faceonn.com/xmpp-websocket`, `resolution: 720`, `codecPreferenceOrder: ["AV1", "VP9", "VP8", "H264"]`, `enableAdaptiveMode: true`, `virtualBackground.enableV2: true`, and `whiteboard.enabled: false`.
- **Standalone Mediasoup SFU & Socket.IO Signaling (Dormant):** `backend/src/media/` + `backend/src/rooms/` + `backend/src/signaling/handler.ts` implement an alternate Mediasoup SFU (`OPUS`, `VP8`, `H264`) and Socket.IO WebRTC transport/producer/consumer signaling flow, plus `meetingEventBus` real-time lifecycle rooms (`meeting-lifecycle:<roomId>` and `admin-live-monitoring`). However, `react/` contains no `socket.io-client` or `mediasoup-client` integration today; live conferences run exclusively through Jitsi Meet.

---

## 10. Admin Panel and Management Features

The **Faceonn Enterprise Admin Control Center** (`react/features/admin/`, `doc/faceonn-admin-control-center.md`) provides:

- **Overview & Telemetry:** `DashboardOverview.web.tsx` (KPI cards with period deltas, DAU/MAU, meeting minutes, charts via `AdminCharts.web.tsx`), `LiveMonitoring.web.tsx` (active sessions + live SFU/API metrics), and Platform Health.
- **Users & Organizations:** `UsersPage.web.tsx` (search, filter, onboard, role/status management, suspend/reactivate, session revocation, GDPR JSON/CSV export, delete) and `OrganizationsPage.web.tsx` (multi-tenant org creation, branding/policy editor, registered-user dropdown member assignment, single & bulk CSV invitations).
- **Meetings & Recordings:** `MeetingsPage.web.tsx` (all/live/scheduled/history/recurring/reports views, force end/cancel/disable, plus Recordings metadata table with retention days, soft delete, and restore).
- **Communication:** `CommunicationPage.web.tsx` (Support Tickets with priority SLAs, internal vs customer replies, CSAT; Moderation Reports; Platform Announcements; Chat Management policy flag view).
- **Billing:** `BillingPage.web.tsx` (Subscription Plans CRUD, Subscriptions assignment/cancel, Payments & Refunds, Invoices, Coupons, Revenue Analytics MRR/ARR).
- **Infrastructure, Security & Configuration:** `InfrastructurePage.web.tsx` (SFU, TURN, Jitsi, Redis/Socket.IO, API slow endpoints & P95/P99, System Logs, System Alerts), `SecurityPage.web.tsx` (Security Events, Suspicious IPs, Active Sessions revocation, Audit Logs + CSV export, API Keys, Access Policies), and `ConfigurationPage.web.tsx` (General, Meeting, Recording, Email, Notification settings, Feature Flags with per-org overrides, Maintenance Mode).
- **Shared UX Utilities:** `GlobalSearchModal.web.tsx` (`Cmd/Ctrl+K` across users, orgs, meetings, tickets), `NotificationDrawer.web.tsx`, and `ConfirmModal.web.tsx`.

---

## 11. Infrastructure and Deployment Changes

| File | Purpose & Key Changes |
|---|---|
| `docker-compose.yml` | Full Jitsi Meet compose stack (`web`, `prosody`, `jicofo`, `jvb`) bind-mounting `/root/custom-meet:/usr/share/jitsi-meet:Z`. |
| `deploy/meet` | 427-line operational Bash CLI (`redeploy`, `check`, `rollback`, `status`, `logs`, `restart`) automating Docker Node 24 frontend builds (`make source-package`), rsync to `/root/custom-meet`, backup tarballs, SSL cert expiry checks, nginx/backend/XMPP/Jicofo/JVB/Coturn health probes. |
| `deploy/nginx-faceonn.conf` | Reverse proxy routing `/api/` and `/socket.io/` to `127.0.0.1:3000`, `/xmpp-websocket` and `/` to Jitsi web `127.0.0.1:8000`. |
| `backend/Dockerfile` | Multi-stage `node:22-bookworm-slim` container compiling TypeScript and copying `schema.sql` (note: does not copy `src/db/migrations/*.sql` unlike `backend/package.json` `build` script). |
| `freshcall.magic.frpc.tech.conf` | Earlier NGINX vhost config from the FreshCall prototype domain. |
| `remote-env` | Production/staging environment variable template/snapshot for Jitsi Docker stack. |
| `webpack.config.js` & `Makefile` | Added `EmitBuildVersionPlugin` (`version.json` + `__FACEONN_BUILD_VERSION__`), raised `app.bundle` perf hint limit to `3.5 MiB`, and updated `Makefile` `deploy-appbundle` to copy `version.json`. |
| `index.html`, `fonts.html`, `title.html`, `manifest.json`, `interface_config.js` | Google Fonts (`Inter`, `Plus Jakarta Sans`), `faceonn.com` Open Graph/WhatsApp meta tags (`meeting_meta_image.jpg`), `APP_NAME: 'Faceonn'`, `PROVIDER_NAME: 'Faceonn'`, `SHOW_JITSI_WATERMARK: false`, cache-buster `?v=178`, and `static/*.html` `?v=140`. |

---

## 12. Performance Optimizations

1. **Analytics Overview Cache (`backend/src/admin/analytics-service.ts`):** 15-second in-memory TTL cache keyed by `userId:orgId:days` (disabled when `NODE_ENV === 'test'`).
2. **PostgreSQL Indexing & Pool Tuning (`database.ts`, `schema.sql`, `001_enterprise_admin.sql`):** Configurable `PG_POOL_MAX` (default 20), 3s connect timeout, query latency ring buffer (`MAX_LATENCY_SAMPLES = 200`), and targeted B-tree/partial-unique indexes on `room_id`, `scheduled_at`, `occurrence_id`, and `created_at DESC`.
3. **Rolling 90-Day Recurrence Materialization (`meeting-recurrence-service.ts`):** Avoids unbounded row generation for infinite recurring series by generating a 90-day window and extending only when `< 5` future occurrences remain.
4. **Asset & Cache Busting (`BuildUpdatePrompt.web.tsx`, `webpack.config.js`):** Explicit `version.json` build polling with targeted `fetch(..., { cache: 'reload' })` and Cache Storage cleanup prevents stale bundle issues without forcing unnecessary reloads.
5. **Bounded Telemetry Buffers (`api-metrics.ts`):** Caps request latency samples at `2,000` and system logs at `300` entries in memory.

---

## 13. Removed or Replaced Jitsi Functionality

| Area | Original Jitsi Behavior | Status in Faceonn |
|---|---|---|
| **Root & Entry Pages** | `WelcomePage` with room input & recent list. | **Replaced** for `/` and `/test` with `LandingPage` / `DashboardPage`; unauthenticated room URLs route to `MeetingWaitingRoom` instead of direct room creation. |
| **In-Meeting Chat** | Chat button in toolbox & mobile/visitor toolbars. | **Disabled in UI** (`ChatButton` returns `visible: false`, `useChatButton()` returns `undefined`, `'chat'` stripped from `toolbox/constants.ts`). |
| **Meeting Pace Timer** | `time-timer` enabled by default when duration is known. | **Disabled** (`isTimeTimerEnabled()` returns `false`). |
| **Jitsi Watermark & Branding** | Jitsi SVG watermark & `Jitsi Meet` titles/strings. | **Removed/Replaced** (`_showJitsiWatermark = false`, `interface_config.js` & `lang/main.json` updated to `Faceonn`). |
| **Mobile Deep Linking** | "Join in app" + "Download app" + "Join in browser". | **Replaced** with a single `"Join meeting"` web button in `DeepLinkingMobilePage.web.tsx`. |
| **Prejoin Screen** | Standard Jitsi `PreMeetingScreen` & `ActionButton` join menu. | **Replaced** with custom two-column `.faceonn-prejoin-wrapper` and custom `<select>`/toggle controls. |
| **Iframe Embedding Restriction** | Blocks iframe embedding if `disableIframeAPI` is set. | **Disabled** (`if (false)` in `react/features/conference/middleware.any.ts`). |
| **Meeting Time Limit Error** | Shows `dialog.meetingTimeLimitReached` on `CONFERENCE_FAILED` / `CONNECTION_FAILED`. | **Disabled** (commented out in `react/features/base/conference/middleware.any.ts`). |
| **End Conference Button** | Immediate conference termination for any XMPP moderator. | **Replaced** with backend-checked `activeSession.isHost`, `EndMeetingConfirmDialog` for recurring meetings, and `endOccurrence`/`endSeries` API calls. |

---

## 14. Complete File-Level Change Inventory

Compared against `63f2b2713a2fe220d8dbab075e70eb2856257916` (`git diff --name-status -M`), **251 files** changed (**185 Added**, **66 Modified**, **0 Deleted**, **0 Renamed**):

- **Backend (`70` added):** `backend/.env`, `.gitignore`, `Dockerfile`, `package.json`, `package-lock.json`, `tsconfig.json`, `vitest.config.ts`, `playwright.config.ts`, `e2e/faceonn-e2e.spec.ts`, `tests/*.ts` (8 files), `src/index.ts`, `src/admin/*` (15 files), `src/auth/*` (5 files), `src/db/database.ts`, `schema.sql`, `types.ts`, `migrations/*` (2 files), `repositories/*` (9 files), `src/media/*` (4 files), `src/meetings/*` (5 files), `src/middleware/api-metrics.ts`, `src/rooms/*` (3 files), `src/routes/*` (3 files), `src/server/*` (2 files), `src/signaling/handler.ts`.
- **Frontend React/TS (`109` total — `67` added, `42` modified):**
  - *Added (`67`):* `react/features/admin/` (17 files: `api.ts`, `types.ts`, `AdminControlCenter.web.tsx`, 10 pages, 4 shared components), `react/features/auth/` (24 files: actions, actionTypes, api, constants, functions, middleware, reducer, types, 2 utils, 14 components), `react/features/app/components/BuildUpdatePrompt.web.tsx`, `react/features/base/participants/names.json`, `react/features/shared-browser/` (11 files), `react/features/shared-pdf/` (10 files), `react/features/welcome/components/` (`HostMeetingView.web.tsx`, `JoinMeetingView.web.tsx`, `TestWelcomePage.web.tsx`).
  - *Modified (`42`):* `react/features/app/` (10 files), `react/features/base/` (11 files across `app`, `conference`, `icons`, `participants`, `premeeting`, `react`, `settings`), `react/features/chat/` (4 files), `react/features/conference/` (2 files), `react/features/deep-linking/components/DeepLinkingMobilePage.web.tsx`, `react/features/filmstrip/` (2 files), `react/features/participants-pane/` (3 files), `react/features/prejoin/components/web/Prejoin.tsx`, `react/features/time-timer/functions.any.ts`, `react/features/toolbox/` (2 files), `react/features/video-menu/components/web/FakeParticipantContextMenu.tsx`, `react/features/welcome/` (2 files).
- **Stylesheets (`10` total — `7` added, `3` modified):** Added `_custom_admin.scss`, `_custom_auth.scss`, `_custom_join_meeting.scss`, `_custom_prejoin.scss`, `_custom_schedule.scss`, `_custom_test_welcome.scss`, `_custom_welcome.scss`; modified `_base.scss`, `_welcome_page.scss`, `main.scss` (plus generated `css/all.css`).
- **Infrastructure & Deployment (`7` total — `6` added, `1` modified):** Added `deploy/meet`, `deploy/nginx-faceonn.conf`, `docker-compose.yml`, `live-config.js`, `remote-env`, `freshcall.magic.frpc.tech.conf`; modified `Makefile`.
- **Root Config, Docs & HTML (`16` total — `1` added, `15` modified):** Added `doc/faceonn-admin-control-center.md`; modified `.eslintignore`, `.github/workflows/prosody-plugin-tests.yml`, `.gitignore`, `config.js`, `fonts.html`, `index.html`, `interface_config.js`, `lang/main.json`, `manifest.json`, `package.json`, `static/dialInInfo.html`, `static/prejoin.html`, `static/whiteboard.html`, `title.html`, `webpack.config.js`.
- **Generated Bundles, Lockfiles & Images (`39` total — `34` added, `5` modified):** `libs/app.bundle.min.js`, `libs/version.json`, `css/all.css`, `package-lock.json`, `backend/package-lock.json`, and 34 files in `images/`.

---

## 15. Feature Implementation Status (Master Inventory)

| # | Feature | Category | Implementation Type | Original vs Custom | Status |
|---|---|---|---|---|---|
| 1 | Account Auth, Argon2id & Rotating Refresh Sessions | Backend / Auth | Completely New | Custom implementation | Fully Implemented |
| 2 | Admin-Only Onboarding & Closed Public Signup | Auth / Frontend | Completely New | Custom implementation | Fully Implemented |
| 3 | Jitsi JWT Issuance & Role Enforcement | Backend / Auth | Completely New | Custom implementation | Fully Implemented |
| 4 | SaaS Landing Page & Glassmorphism Dashboard | Frontend | Replaced Implementation | Replaced Jitsi WelcomePage | Fully Implemented |
| 5 | Meeting Scheduling, Recurrence (RRULE/DST) & Calendar Export | Full-Stack | Completely New | Custom implementation | Fully Implemented |
| 6 | Occurrence Lifecycle & Isolated Per-Session Jitsi Rooms | Full-Stack | Completely New | Custom implementation | Fully Implemented |
| 7 | Zoom-Style Waiting Room, Pre-Start & Passcode Gate | Full-Stack | Completely New | Custom implementation | Fully Implemented |
| 8 | Guest Join Without Account Creation | Full-Stack | Completely New | Custom implementation | Fully Implemented |
| 9 | Host-in-Room Entry Guard & Anti-Takeover Protection | Full-Stack / Security | Completely New | Custom implementation | Fully Implemented |
| 10 | Enterprise Admin Control Center & 45-Permission RBAC | Full-Stack / Admin | Completely New | Custom implementation | Fully Implemented |
| 11 | Multi-Tenant Organizations & Meeting Policy Enforcement | Full-Stack / Admin | Completely New | Custom implementation | Fully Implemented |
| 12 | Support Ticketing (SLA), Moderation & Announcements | Full-Stack / Admin | Completely New | Custom implementation | Fully Implemented |
| 13 | Security Events, Audit Logs, Sessions & API Keys | Full-Stack / Security | Completely New | Custom implementation | Fully Implemented |
| 14 | Gradual Dummy / Synthetic Participants & XMPP Sync | Frontend | Existing Feature Enhanced | Extended `FakeParticipant` | Fully Implemented |
| 15 | Live Build Version Polling & Hard Cache-Clearing Refresh | Frontend / Build | Completely New | Custom implementation | Fully Implemented |
| 16 | Redesigned Prejoin & Mobile Deep-Linking Screens | Frontend | Existing Feature Modified | Modified Jitsi screens | Partially Implemented |
| 17 | Toolbar Chat Removal, Timer Disable & Watermark Suppression | Frontend | Replaced Implementation | Disabled Jitsi features | Fully Implemented |
| 18 | Infrastructure Deployment (`deploy/meet`, NGINX, Compose) | Infrastructure | Completely New | Custom configuration | Fully Implemented |
| 19 | Billing Ledger (Plans, Subscriptions, Invoices, Refunds) | Full-Stack / Admin | Completely New | Custom implementation | Partially Implemented |
| 20 | Recordings Metadata, Retention & Soft-Delete/Restore | Full-Stack / Admin | Completely New | Custom implementation | Partially Implemented |
| 21 | External Cluster Telemetry Probes (JVB/Prosody/TURN/Redis) | Backend / Infra | Completely New | Custom implementation | Partially Implemented |
| 22 | Mediasoup SFU & Socket.IO Signaling Server | Backend / WebRTC | Completely New | Custom implementation | Experimental |
| 23 | Collaborative Shared Browser (Cloudflare Proxy) | Frontend | Completely New | Custom implementation | Deprecated |
| 24 | Collaborative Shared PDF Viewer | Frontend | Completely New | Custom implementation | Deprecated |
| 25 | Legacy FreshCall Welcome / Host / Join / Test Views | Frontend | Replaced Implementation | Superseded by Landing/Dashboard | Deprecated |

---

## 16. Quantitative Development Statistics

Measured directly via `git diff --numstat -M 63f2b2713a2fe220d8dbab075e70eb2856257916..main`:

| Metric | Value (Verified) | Notes |
|---|---|---|
| **Total Changed Files (incl. generated/assets)** | **251** | 185 added, 66 modified, 0 deleted |
| **Meaningful Source Files Changed** | **212** | 151 added, 61 modified, 0 deleted (excl. bundles, `css/all.css`, lockfiles, images) |
| **Source Lines Added / Deleted** | **+49,693 / -464** | Net **+49,229** meaningful source lines |
| **Custom Backend Source Modules (`backend/src/`)** | **54** | 10,418 lines (excl. `tests/`, `e2e/`, `package-lock.json`) |
| **Custom Backend Test & E2E Files** | **9** | 2,588 lines across Vitest unit/integration + Playwright E2E |
| **New Frontend React/TS Files (`react/`)** | **67** | Including **37 UI components/buttons** + 1 barrel + 29 state/API/util modules |
| **Modified Upstream Frontend Files (`react/`)** | **42** | +1,430 / -321 lines across core Jitsi features |
| **Custom SCSS Source Lines (`css/`)** | **+8,515 / -2** | 7 new SCSS partials + 3 modified SCSS files |
| **Custom Backend REST Endpoints** | **129** | 1 (`/health`) + 7 (`/api/auth/*`) + 30 (`/api/meetings/*`) + 91 (`/api/admin/*`) |
| **Database Tables & Migrations** | **35 tables / 2 migrations** | 10 core tables in `schema.sql` + 25 enterprise tables in `001_enterprise_admin.sql` (plus `schema_migrations` in `database.ts`) + `002_host_joined_tracking.sql` |
| **Infrastructure & Config Files** | **23** | 7 deploy/compose/NGINX files (+1,585 lines) + 16 root config/doc/HTML files (+337 / -141 lines) |

### Top 10 Source Files by Volume

1. `css/_custom_schedule.scss` — **2,150** lines (`A`)
2. `backend/src/db/repositories/admin-store.ts` — **1,978** lines (`A`)
3. `css/_custom_auth.scss` — **1,796** lines (`A`)
4. `backend/src/meetings/meeting-service.ts` — **1,750** lines (`A`)
5. `css/_custom_test_welcome.scss` — **1,646** lines (`A`)
6. `css/_custom_admin.scss` — **1,587** lines (`A`)
7. `react/features/auth/components/DashboardPage.web.tsx` — **1,322** lines (`A`)
8. `backend/src/routes/admin-routes.ts` — **1,148** lines (`A`)
9. `react/features/auth/components/LandingPage.web.tsx` — **1,070** lines (`A`)
10. `react/features/welcome/components/TestWelcomePage.web.tsx` — **1,018** lines (`A`)

---

## 17. Technical Limitations and Unfinished Features

Inspection of the actual code reveals several important gaps, stubs, and unfinished integrations:

1. **Dormant Mediasoup SFU & Socket.IO Client Gap:** `backend/src/media/*`, `backend/src/rooms/*`, and `backend/src/signaling/handler.ts` run a full Mediasoup SFU, and `backend/src/meetings/meeting-events.ts` emits real-time room lifecycle events (`meeting:occurrence:started`, `meeting:host:joined`, etc.) over Socket.IO. However, **zero frontend files import `socket.io-client` or `mediasoup-client`** — `MeetingWaitingRoom` relies on 5-second HTTP polling instead of Socket.IO push events, and active calls use Jitsi Meet.
2. **Detached Collaboration Features Still Bundled in Redux:** `react/features/shared-browser/` and `react/features/shared-pdf/` were hidden from the UI in commit `a9e991e8f`, yet their reducers and middlewares remain registered in `reducers.any.ts`, `middlewares.any.ts`, `middlewares.web.ts`, and `middlewares.native.ts`. `SharedBrowser.tsx` also contains a hardcoded developer Cloudflare Worker URL (`https://browser-proxy.souravdubey754.workers.dev/`).
3. **Hardcoded User Strings & UI-Only Toggles in Prejoin/Legacy Views:**
   - `PreMeetingScreen.tsx` (lines 246–248) hardcodes avatar `'S'` and display label `'Sourav ▾'` instead of reading `getAuthUser` / `displayName`.
   - `JoinMeetingView.web.tsx` hardcodes `useState('Sourav Dubey')` and has an unused `dontShowAgain` toggle.
   - `Prejoin.tsx` has a `"Touch up my appearance"` toggle (`touchUp` state) with no video processing effect attached.
   - `HostMeetingView.web.tsx` has an `"Advanced options"` row (`fc-hm-advanced`) with no click handler or expandable panel.
4. **Unreachable / Legacy Code Paths:** `SignUpPage.web.tsx` is orphaned by the `/signup` -> `/login` redirect in `getRouteToRender.web.ts`. Similarly, `HostMeetingView`, `JoinMeetingView`, and `TestWelcomePage` are superseded by `LandingPage` and `DashboardPage`.
5. **External Runtime Integrations Pending Infrastructure (Explicitly Documented in `doc/faceonn-admin-control-center.md`):**
   - **Cloud Recordings:** Metadata, retention, and soft-delete work, but `signedUrlAvailable` is always `false` — Jibri webhooks and S3 pre-signed URL generation are not wired.
   - **Billing Gateway:** Works as an internal PostgreSQL ledger (`manual_ledger`); live Stripe Checkout/webhook verification is not yet implemented even when `STRIPE_SECRET_KEY` is set.
   - **Outbound Email (SMTP):** Invitations, verification triggers, and announcements store records in PostgreSQL; no `nodemailer`/SES/Postmark transport exists in `backend/package.json` yet.
   - **Multi-Node Scaling:** `@socket.io/redis-adapter` is not installed (`getSocketTelemetry()` checks env flags only); `analytics-service.ts` cache and `rate-limiter.ts` IP maps are single-process in-memory.
   - **External Telemetry Probes:** Redis, JVB Colibri, Prosody, Jicofo, and Coturn probes gracefully report `not_configured` unless `REDIS_URL`, `JITSI_*_URL`, and `TURN_HOST` are configured.
6. **Configuration & Error-Boundary Edge Cases:**
   - `config.js` enables `whiteboard` with upstream placeholder URLs (`https://excalidraw-backend.example.com`).
   - `react/features/base/app/components/BaseApp.tsx` has `// return null;` commented out inside `if (hasError)`, which suppresses blanking on caught app-level errors.
   - `backend/Dockerfile` only copies `src/db/schema.sql` and omits `src/db/migrations/*.sql` (unlike `backend/package.json` `"build"`), which would skip `001_enterprise_admin.sql` and `002_host_joined_tracking.sql` if deployed strictly via that Dockerfile without adjustment.

---

## 18. Overall Assessment of Faceonn's Custom Development

Faceonn represents **substantial, production-oriented full-stack engineering** built cleanly on top of a recent Jitsi Meet baseline (`jitsi-meet_11302`). Rather than rewriting WebRTC media transport from scratch (after an initial Mediasoup prototype), the project pragmatically pairs Jitsi's battle-tested SFU/XMPP stack with **~49,200 net lines of custom TypeScript, React, SQL, SCSS, and deployment automation**.

Its strongest engineering achievements are the **database-backed meeting series/occurrence/session isolation model**, the **host-in-room security guard** preventing Jitsi auto-owner takeovers, the **Argon2id + rotating refresh-family authentication system**, and the **RBAC-enforced Enterprise Admin Control Center**. Addressing the remaining unfinished edges — removing or reconnecting the dormant Mediasoup/Socket.IO and `shared-*` code, replacing hardcoded Prejoin strings, copying `migrations/` in `backend/Dockerfile`, and wiring live SMTP/Stripe/Jibri integrations — will consolidate Faceonn into a cohesive, lean enterprise platform.
