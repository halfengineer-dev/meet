# FACEONN — Collaborative Whiteboard Architecture Audit (Phase 0)

**Project:** Faceonn Video Conferencing Platform (`faceonn.com`)  
**Repository:** `/Users/sourav/Desktop/work/meet`  
**Date:** 2026-12-22  
**Status:** Phase 0 Complete

---

## 1. Executive Summary

This document audits Faceonn's existing web frontend, Jitsi conferencing stack, custom Node/TypeScript backend, PostgreSQL schema, Socket.IO server, and screen-annotation subsystem to design a production-grade, Zoom-inspired collaborative whiteboard workspace.

Key findings:
1. **Existing Whiteboard (`react/features/whiteboard/`)** wraps `@jitsi/excalidraw` (`0.18.7`) and requires external placeholder services (`collabServerBaseUrl: 'https://excalidraw-backend.example.com'`, `storageBackendUrl: 'https://excalidraw-s3-storage-backend.example.com'` in `config.js`). It has no local persistence, no standalone board management, and no Zoom-style collaborative productivity tools (tables, kanban, timelines, mind maps, object comments/reactions, templates).
2. **Existing Screen Annotation (`react/features/screen-annotation/`)** is cleanly isolated as an overlay on `#largeVideoContainer` using BridgeChannel/XMPP. Per architectural direction, **Whiteboard** and **Screen Annotation** must remain completely separate systems with independent state and lifecycles.
3. **Existing Faceonn Backend (`backend/`)** already provides Express 5 REST APIs (`/api/auth`, `/api/meetings`, `/api/admin`, `/api/notifications`, `/api/support`), JWT authentication (`backend/src/auth/tokens.ts`, `backend/src/auth/middleware.ts`), PostgreSQL + automatic SQL migrations + in-memory repository fallback (`backend/src/db/database.ts`), and an authenticated Socket.IO 4.8.4 server (`backend/src/server/socket.ts`) proxied at `/socket.io/` (`deploy/nginx-faceonn.conf`).

---

## 2. Existing Codebase Audit

### 2.1 Frontend React & TypeScript Architecture
- **Stack:** React `19.2.3`, TypeScript `5.7.2`, Redux `4.0.4` + `react-redux` `7.2.9` + `redux-thunk`, `@mui/material` `5.12.1`, `tss-react` `4.9.4`, `lucide-react` `^1.48.0`, `perfect-freehand` `1.2.0`, `react-window` `1.8.6`, `dompurify` `3.5.0`, `uuid` `14.0.0`.
- **Entry & Routing:**
  - `react/index.web.js` registers `App`, `PrejoinApp`, `DialInSummaryApp`, `WhiteboardApp`.
  - `react/features/app/getRouteToRender.web.ts` handles client-side routing for `/login`, `/signup`, `/dashboard` (`DashboardPage.web.tsx`), `/admin/*` (`AdminControlCenter`), `/` (`LandingPage.web.tsx` or `DashboardPage`), and `/<roomId>` (`MeetingWaitingRoom` -> `Conference`).
  - `react/features/app/reducers.any.ts` and `react/features/app/middlewares.web.ts` register feature Redux slices and middlewares.
- **Reusable Design System & Styling:**
  - `css/_base.scss` & `css/_custom_auth.scss` control standalone page scroll/viewport classes (`faceonn-dash-html`, `faceonn-dash-body`, `theme-dark`), sidebar navigation, topbar, modals, and Faceonn neon/indigo/slate design tokens.
  - `react/features/auth/components/DashboardPage.web.tsx` provides the authenticated user hub (`Home`, `Meetings`, `Recordings`, `Settings`, `Profile`, `Admin`) — ideal host for the **Whiteboards** standalone hub alongside direct `/whiteboards` and `/whiteboard/:boardId` routes.

### 2.2 Jitsi Meeting Integration & Layout
- **`Conference.tsx` (`react/features/conference/components/web/Conference.tsx`):**
  - Renders `<LargeVideo />`, filmstrips (`MainFilmstrip`, `ScreenshareFilmstrip`, `StageFilmstrip`), `<Chat />`, `<ParticipantsPane />`, `<Toolbox />`, and `<AudioTracksContainer />`.
  - WebRTC audio/video tracks and Jitsi `conference` lifecycle are managed in `react/features/base/conference/` and `react/features/base/tracks/`.
  - **Critical invariant:** Opening or switching to a whiteboard inside an active meeting must render within `#videospace` / `#largeVideoContainer` (or a non-destructive overlay inside `Conference`) **without** unmounting `Conference`, disconnecting Jitsi, muting audio/video, or stopping screen sharing.
- **Meeting Toolbar (`react/features/toolbox/`):**
  - `Toolbox.tsx` renders buttons via `useToolboxButtons()` (`hooks.web.ts`) and `TOOLBAR_BUTTONS` / `MAIN_TOOLBAR_BUTTONS_PRIORITY` (`constants.ts`).
  - Currently registers `'whiteboard'` (`useWhiteboardButton` -> `WhiteboardButton.tsx`) and `'annotate'` (`useAnnotateButton` -> `AnnotateButton.ts`).
  - Replacing/upgrading the `'whiteboard'` toolbar entry with a rich **Collaborate / Whiteboard** menu & button allows launching a board, choosing a mode (Whiteboard, Drawing, Diagram, Mind map, Sticky notes, Data table, Kanban board, Timeline, Templates), or opening an existing board while keeping the Jitsi call live.

### 2.3 Existing Screen Annotation vs. Whiteboard Boundary
- `react/features/screen-annotation/` renders `<ScreenAnnotationOverlay />` strictly over `#largeVideo` during active screen sharing (`FakeParticipant.LocalScreenShare` / `RemoteScreenShare`) with normalized `[0, 1]` coordinates tied to the shared video stream.
- **Separation guarantee:** The new collaborative whiteboard uses an independent Redux slice (`features/collab-whiteboard`), independent backend APIs (`/api/whiteboards`), independent Socket.IO namespace/rooms (`wb:<boardId>`), and independent conference metadata/endpoint namespace (`faceonn.collab-whiteboard`). Screen Annotation (`features/screen-annotation`) remains untouched.

### 2.4 Backend API, Auth, Database & Real-Time Transport
- **HTTP Server (`backend/src/server/http.ts`):** Express 5, CORS configured for `faceonn.com`, `localhost:8080`, `localhost:3000`; JSON body limit currently `1mb` (whiteboard document routes can accept up to `2mb–5mb` scoped or validate object limits strictly).
- **Authentication & JWT (`backend/src/auth/tokens.ts`, `backend/src/auth/middleware.ts`, `react/features/auth/api.ts`):**
  - Access token (15m JWT) + HttpOnly refresh token cookie (`/api/auth/refresh`), verified by `requireAuth` / `optionalAuth`.
  - Jitsi meetings use `generateJitsiMeetingToken` for both authenticated users and meeting guests (`/api/meetings/:roomId/guest-join`).
- **Database (`backend/src/db/database.ts`, `schema.sql`, `migrations/`):**
  - Dual-mode persistence: PostgreSQL (`pg` Pool + sequential `migrations/*.sql`) with full in-memory repository fallback when `DATABASE_URL` is absent (for local dev/tests).
  - Existing migrations: `001_enterprise_admin.sql`, `002_host_joined_tracking.sql`, `003_mobile_support.sql`. New whiteboard schema will live in `004_collaborative_whiteboard.sql` and `schema.sql`.
- **Real-Time Socket.IO (`backend/src/server/socket.ts`):**
  - Socket.IO `4.8.4` already runs on the backend HTTP server with JWT handshake verification (`socket.data.user = user`) and supports room subscriptions (`meeting:subscribe`).
  - NGINX (`deploy/nginx-faceonn.conf`) already proxies `/api/` and `/socket.io/` to `127.0.0.1:3000`.
  - **Guest Gap Identified:** Guests joining via `/api/meetings/:roomId/guest-join` receive a Jitsi JWT, not a Faceonn user access token. Therefore:
    - Authenticated users collaborate via **Socket.IO (`/socket.io/` whiteboard rooms)** with PostgreSQL persistence.
    - Inside a live Jitsi meeting, the host/authenticated whiteboard controller bridges updates onto Jitsi's **BridgeChannel / XMPP MUC (`faceonn.collab-whiteboard`)** as a synchronized live mirror so unauthenticated meeting guests can still view and (when host policy permits) participate seamlessly without breaking backend auth boundaries.

---

## 3. Technology Selection & Licensing Evaluation

| Option | Collaboration | React 19 / TS | Infinite Canvas & Drawing | Productivity Widgets (Table, Kanban, Timeline, Mind Map) | Persistence & Conflict Resolution | License & Commercial Viability | Verdict |
|---|---|---|---|---|---|---|---|
| **tldraw (`@tldraw/tldraw`)** | Needs separate sync server | Good | Excellent | Custom shapes only; no native virtualized Data Table/Kanban/Timeline | Custom | **Proprietary / Commercial license required** for SaaS without watermark | **Rejected** (Commercial licensing restriction) |
| **Liveblocks** | Cloud SaaS | Good | N/A (sync only) | N/A | Cloud-hosted | Proprietary SaaS | **Rejected** (Not self-hosted) |
| **@jitsi/excalidraw** (`0.18.7`) | Built-in external room server | Compatible (lazy) | Hand-drawn aesthetic | No native virtualized table, Kanban, Timeline, collapsible Mind Map, or threaded comments | Full-scene version overwrite | MIT | **Not suitable as primary engine** (lacks SaaS productivity widgets, field-level CRDT, and imposes Excalidraw UI) |
| **Konva / Fabric.js** | None built-in | Imperative canvas wrappers | Good 2D | Poor for DOM-rich interactive tables, Kanban cards, inline rich text | Custom | MIT | **Suboptimal** for interactive SaaS widgets |
| **Faceonn Hybrid Canvas + DOM World Engine + Causal LWW-CRDT** (using `perfect-freehand`, `react-window`, `lucide-react`, `dompurify`) | Socket.IO + Jitsi BridgeChannel dual sync | Native React 19 + TypeScript | High-DPI Canvas 2D (`perfect-freehand`) + SVG connectors + GPU-transformed infinite world | Native interactive Data Tables (`react-window`), Kanban, Timelines, Mind Maps, Flowcharts, Sticky Notes, Comments | Field-level LWW-Map CRDT + Causal Op-Log + PostgreSQL JSONB checkpoints | **100% MIT / ISC / Apache-2.0** (uses packages already in `package.json`) | **Selected** |

### Why Hybrid Canvas + Causal LWW-CRDT Wins for Faceonn
1. **100% Permissive Commercial Licensing:** Built directly on `perfect-freehand` (MIT), `react-window` (MIT), `lucide-react` (ISC), `dompurify` (Apache-2.0/MPL-2.0), `uuid` (MIT), and `socket.io` (MIT). Zero proprietary SDK lock-in or watermarks.
2. **Server-Authoritative RBAC & Security:** Because every CRDT operation is a typed, structured JSON delta (`op:create`, `op:patch`, `op:delete`, `comment:add`, etc.) rather than an opaque binary blob, the Faceonn backend validates object schemas, enforces payload size limits, sanitizes strings against XSS, and blocks `commenter` / `viewer` roles from mutating canvas objects before broadcasting or persisting.
3. **Zero Stale-Snapshot Overwrites:** Every object and sub-field carries a Hybrid Logical Clock / `(timestamp, actorId)` version vector. Concurrent edits by User A and User B on different objects—or different fields of the same sticky note/card/table cell—merge deterministically without overwriting newer changes.
4. **Performance at Scale:**
   - Freehand pen and highlighter strokes render on a viewport-culled high-DPI `<canvas>` layer powered by `perfect-freehand` and `requestAnimationFrame`.
   - Connectors and selection/alignment guides render on an SVG overlay with automatic anchor tracking when flowchart/mind-map nodes move.
   - Data Tables with hundreds of rows use `react-window` virtualization inside the world-space node so scrolling or editing large datasets never blocks canvas panning/zooming.
   - Pointer movements are throttled (`~40ms` for remote cursors, `~32ms` for live stroke previews) and text/drag mutations are debounced for database autosave.

---

## 4. Target Architecture & Integration Map

### 4.1 Data Models (PostgreSQL Migration `004_collaborative_whiteboard.sql`)
Adapts the conceptual models to Faceonn's UUID + `TIMESTAMP WITH TIME ZONE` conventions:
- `whiteboards`: `id`, `title`, `owner_id` (FK `users`), `workspace_id` (nullable organization ID), `meeting_id` (nullable FK `meetings`), `room_id` (nullable), `access_mode` (`private | invited | meeting | link`), `default_role` (`editor | commenter | viewer`), `share_token`, `thumbnail_summary`, `created_at`, `updated_at`, `deleted_at`.
- `whiteboard_memberships`: `id`, `whiteboard_id` (FK `whiteboards`), `user_id` (FK `users`), `role` (`owner | editor | commenter | viewer`), `permissions` (JSONB), `invited_by`, `joined_at`.
- `whiteboard_documents`: `id`, `whiteboard_id` (UNIQUE FK `whiteboards`), `document_version` (BIGINT), `serialized_document` (JSONB CRDT state), `updated_at`.
- `whiteboard_history`: `id`, `whiteboard_id` (FK `whiteboards`), `document_version` (BIGINT), `operation` (JSONB), `actor_id` (FK `users`), `created_at`.
- `whiteboard_comments`: `id`, `whiteboard_id`, `object_id` (nullable), `parent_id` (nullable), `author_id`, `author_name`, `body`, `x`, `y`, `resolved`, `reactions` (JSONB), `created_at`, `updated_at`, `deleted_at`.

### 4.2 Backend Endpoints & Socket.IO Events
- **REST (`/api/whiteboards`):**
  - `GET /api/whiteboards` — List user's recent/accessible boards (supports `?meetingId=`, `?search=`, `?includeDeleted=`).
  - `POST /api/whiteboards` — Create board (blank or from template, optionally linked to `meetingId` / `roomId`).
  - `GET /api/whiteboards/:id` — Retrieve board metadata, caller's effective role, collaborators, and current CRDT document + comments.
  - `PATCH /api/whiteboards/:id` — Rename board, update sharing `access_mode` / `default_role`, or restore soft-deleted board.
  - `POST /api/whiteboards/:id/duplicate` — Deep-clone board + document for owner/editor.
  - `DELETE /api/whiteboards/:id` — Soft-delete (`deleted_at`); `?permanent=true` for owner hard-delete.
  - `PUT /api/whiteboards/:id/document` — Idempotent autosave / checkpoint persistence with optimistic CRDT merge (`baseVersion`).
  - `GET /api/whiteboards/:id/history` — Recent operations/checkpoints for audit/recovery.
  - `GET /api/whiteboards/:id/members` / `POST` / `PATCH` / `DELETE` — Manage collaborator roles & ownership transfer.
  - `POST /api/whiteboards/:id/comments` / `PATCH /:commentId` / `DELETE /:commentId` / `POST /:commentId/react` — Comments & emoji reactions.
- **Socket.IO (`/socket.io/` in `backend/src/server/socket.ts`):**
  - `wb:join`, `wb:leave` — Verifies access via backend repository before joining `wb:<boardId>`.
  - `wb:op` — Validates role (`owner`/`editor`), sanitizes CRDT operations, merges into server state, persists, and broadcasts to `wb:<boardId>`.
  - `wb:cursor` — Ephemeral throttled cursor & selection presence broadcast (no DB write).
  - `wb:comment` — Real-time comment/reaction sync (allowed for `owner`/`editor`/`commenter`).
  - `wb:permissions:updated` — Real-time role/access updates (forces immediate UI downgrade/kick if revoked).

### 4.3 Frontend Feature Module (`react/features/collab-whiteboard/`)
- **Workspace 5-Region Layout:**
  1. **Top Navigation Bar:** Board title (inline rename), Board menu (New, Duplicate, Export JSON/SVG/PNG, Version History, Delete), Share modal, Active collaborator avatars & count, Save/Sync status (`Saved`, `Saving...`, `Syncing changes`, `Offline` + Retry), and "Return to Meeting" / "Switch Board" pill when inside a call.
  2. **Left Vertical Floating Toolbar (collapsed icon-only + tooltips):** Add/Create (`+`), Select (`V`), Hand/Pan (`H`), Sticky Note (`N`), Pen (`P`), Highlighter, Eraser (`E`), Shapes (`R`), Text (`T`), Connector/Arrow, More Tools (Diagram, Mind Map, Data Table, Kanban, Timeline, Comments).
  3. **Infinite Canvas:** Smooth pan/zoom (mouse wheel, trackpad pinch, touch gestures, Space+drag), dotted/grid/none background toggle, snap-to-grid, smart alignment guides, multi-selection marquee, resize & rotate handles, inline editing, object-attached comment pins, and remote cursors with participant names.
  4. **Bottom-Left Controls:** Undo (`Ctrl/Cmd+Z`), Redo (`Ctrl/Cmd+Shift+Z`), Canvas Options (Grid style, Snap to grid, Minimap/Reset view).
  5. **Bottom-Right Controls:** Zoom Out (`-`), Zoom % menu, Zoom In (`+`), Fit to Screen, Help & Keyboard Shortcuts modal.
- **Entry Points:**
  - **In-Meeting Toolbar & Collaboration Menu:** Replaces/enhances the meeting toolbar's Whiteboard / Collaborate button with a quick-launch Collaboration Menu (Whiteboard, Drawing, Diagram, Mind map, Sticky notes, Data table, Kanban board, Timeline, Templates) and multi-board switcher. Preserves Jitsi audio, video, and screen sharing untouched.
  - **Standalone Dashboard & Direct Routes:** `Whiteboards` tab inside `DashboardPage.web.tsx` plus direct route `/whiteboards` and `/whiteboard/:id` in `getRouteToRender.web.ts`.

---

## 5. Phased Implementation Plan

- **Phase 1:** Whiteboard data model, backend API + SQL migration `004_collaborative_whiteboard.sql`, and frontend infinite canvas foundation (zoom/pan, select, pen, highlighter, eraser, shapes, text, undo/redo).
- **Phase 2:** Real-time collaboration engine (Causal LWW-CRDT, Socket.IO room sync, remote cursors/presence, reconnect sync, debounced autosave & status indicator, role enforcement).
- **Phase 3:** Advanced collaboration (Sticky notes with palette & conflict-free editing, Comments & Emoji Reactions, Flowcharts with auto-adjusting labeled connectors, interactive Mind Maps with LR/RL/TB/Radial auto-layout).
- **Phase 4:** Productivity tools (Virtualized Data Tables with `react-window`, Kanban Boards with drag-and-drop cards, Project Timelines, Add/Create menu, and 10 editable Board Templates).
- **Phase 5:** Deep Meeting Integration (Collaboration menu in `Toolbox`, multi-board meeting switcher, host presenter sharing & permission sync, Jitsi BridgeChannel fallback for meeting guests, standalone `/whiteboard/:id` & Dashboard hub).
- **Phase 6:** Production hardening (rate limiting, payload validation, XSS sanitization, Vitest multi-user & permission tests, Playwright browser verification, `FACEONN_WHITEBOARD_IMPLEMENTATION_REPORT.md`).
