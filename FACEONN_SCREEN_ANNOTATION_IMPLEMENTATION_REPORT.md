# FACEONN — Screen Annotation & Drawing Tools Implementation Report

**Project:** Faceonn Video Conferencing Platform (`faceonn.com`)  
**Repository:** `/Users/sourav/Desktop/work/meet`  
**Audit Document:** [`FACEONN_SCREEN_ANNOTATION_AUDIT.md`](./FACEONN_SCREEN_ANNOTATION_AUDIT.md)  
**Date:** 2026-12-22

---

## 1. Files Created

1. `react/features/screen-annotation/types.ts` — Normalized `[0, 1]` point types, tool union (`pointer`, `pen`, `highlighter`, `arrow`, `line`, `rect`, `ellipse`, `text`, `laser`, `eraser`), annotation item models, permission modes, Redux state contract, and wire-message schema.
2. `react/features/screen-annotation/constants.ts` — Wire namespace (`faceonn.screen-annotation`), RoomMetadata key (`screenAnnotation`), Zoom-style color palette (Red, Blue, Green, Yellow, Orange, White, Black), stroke width & text size presets, batching/throttling intervals (`32ms` stroke batch, `36ms` laser throttle, `1800ms` laser fade), and rate/payload security bounds.
3. `react/features/screen-annotation/actionTypes.ts` — Redux action types for session lifecycle, tool state, committed items, undo/redo history, laser pointers, permissions, and wire broadcasts.
4. `react/features/screen-annotation/actions.ts` — Action creators for local UI state, canvas items, undo/redo, laser pointer updates, permission updates, and snapshot requests.
5. `react/features/screen-annotation/reducer.ts` — Deduplicating `features/screen-annotation` Redux reducer with chronological item merging, `chunkIndex === 0` snapshot replacement on reconnect, bounded undo/redo stacks, and session reset on screen-share end.
6. `react/features/screen-annotation/functions.ts` — Active screen-share & presenter detection (`getActiveScreenShareInfo`, `isScreenShareVisibleOnLargeVideo`), role/permission evaluators (`canLocalAnnotate`, `canManageAnnotationPermissions`, `isParticipantAuthorizedToAnnotate`, `isParticipantAnnotationManager`), video content rect & coordinate normalization (`getVisibleVideoContentRect`, `clientPointToNormalized`, `normalizedToCanvasPoint`), payload sanitizers, and BridgeChannel/XMPP sender (`sendAnnotationWireMessage`).
7. `react/features/screen-annotation/liveAnnotationBus.ts` — Zero-Redux pub/sub bus for high-frequency in-progress remote strokes rendered via `requestAnimationFrame`.
8. `react/features/screen-annotation/middleware.ts` — Lifecycle listener (`StateListenerRegistry`), BridgeChannel & XMPP `ENDPOINT_MESSAGE_RECEIVED` handler, `METADATA_UPDATED` sync, late-joiner/reconnect `snapshot:request` / chunked `snapshot:sync`, synchronized Undo/Redo broadcasting, and per-participant sliding-window rate limiting & authorization enforcement.
9. `react/features/screen-annotation/engine/AnnotationCanvasRenderer.ts` — Canvas 2D rendering engine with DPR scaling, quadratic Bezier smoothing, stylus pressure modulation, single-path semi-transparent highlighter (`globalAlpha = 0.38`), arrowheads, shapes, plain-text rendering, and geometric eraser hit-testing.
10. `react/features/screen-annotation/components/web/LaserPointerLayer.tsx` — Smoothly interpolated glowing spotlight / laser pointer overlay with inactivity fade-out (`1800ms`) and remote presenter name badge.
11. `react/features/screen-annotation/components/web/AnnotationToolbar.tsx` — Zoom-inspired dark vertical floating toolbar anchored near the left edge of `#largeVideoContainer` with vertical drag support, tooltips, keyboard navigation, popovers (Shapes, Color & Thickness/Text Size, Clear confirmation, More & Permissions), and Close button.
12. `react/features/screen-annotation/components/web/ScreenAnnotationOverlay.tsx` — Transparent canvas overlay mounted in `#largeVideoContainer`, synced to `#largeVideo` via `ResizeObserver` + video `resize`/`loadedmetadata` + fullscreen listeners, supporting Pointer Events, pointer capture, inline text input, and shortcuts (`Esc`, `Ctrl/Cmd+Z`, `Ctrl/Cmd+Shift+Z`).
13. `react/features/screen-annotation/components/web/AnnotateButton.ts` — Bottom toolbox toggle button (`annotate`) that exits Tile View / enables `seeWhatIsBeingShared` if needed and toggles the floating annotation toolbar.
14. `react/features/screen-annotation/hooks.web.ts` — `useAnnotateButton()` hook for toolbox registration.
15. `react/features/screen-annotation/__tests__/screenAnnotation.test.ts` — Vitest unit and multi-participant Redux/middleware integration test suite.
16. `FACEONN_SCREEN_ANNOTATION_AUDIT.md` — Phase 0 architectural audit.

---

## 2. Files Modified

1. `react/features/large-video/components/LargeVideo.web.tsx` — Mounted `<ScreenAnnotationOverlay />` inside `#largeVideoContainer`.
2. `react/features/app/reducers.any.ts` — Registered `../screen-annotation/reducer`.
3. `react/features/app/types.ts` — Added `IScreenAnnotationState` (`'features/screen-annotation'`) to `IReduxState`.
4. `react/features/app/middlewares.web.ts` — Registered `../screen-annotation/middleware`.
5. `react/features/base/conference/reducer.ts` — Added optional `screenAnnotation` field to `IConferenceMetadata`.
6. `react/features/toolbox/types.ts` — Added `'annotate'` to `ToolbarButton`.
7. `react/features/toolbox/constants.ts` — Added `'annotate'` to `MAIN_TOOLBAR_BUTTONS_PRIORITY` and `TOOLBAR_BUTTONS`.
8. `react/features/toolbox/hooks.web.ts` — Registered `useAnnotateButton()` in `useToolboxButtons`.
9. `lang/main.json` — Added `screenAnnotation.*`, `toolbar.annotate`, `toolbar.stopAnnotating`, and `toolbar.accessibilityLabel.*` translation strings.

---

## 3. Drawing-Engine Architecture

- **Attachment & Layering:** `<ScreenAnnotationOverlay />` renders inside `#largeVideoContainer` (`LargeVideo.web.tsx`) above `#largeVideoWrapper` (`<video id="largeVideo">`) without modifying the WebRTC capture stream or drawing into the `<video>` element.
- **Coordinate Normalization & Video Alignment:** `getVisibleVideoContentRect()` inspects `#largeVideoContainer` and `#largeVideo` bounding rects, `video.videoWidth` / `video.videoHeight`, and computed `object-fit` (`contain`, `cover`, `fill`) to calculate exact visible media bounds (`contentWidth`, `contentHeight`, `renderedWidth`, `renderedHeight`, `cropX`, `cropY`). All strokes, shapes, text positions, and laser points are stored in normalized `[0, 1]` coordinates and scaled relative to `REFERENCE_CANVAS_WIDTH = 1280` for resolution-independent stroke width and font size.
- **High-Frequency Input Pipeline:** Pointer Events (`onPointerDown`, `onPointerMove`, `onPointerUp`, `onPointerCancel` with `setPointerCapture` and `touch-action: none`) append points to mutable refs (`activeStrokeRef`, `activeShapeRef`) and schedule Canvas 2D redraws via `requestAnimationFrame` (`AnnotationCanvasRenderer.renderScene`) with `devicePixelRatio` scaling, avoiding per-pointermove React re-renders.

---

## 4. Annotation Synchronization Architecture

- **Transport:** Uses Jitsi's existing authenticated conference channels (`lib-jitsi-meet`):
  - **Primary low-latency stream & ops:** `conference.sendEndpointMessage(to, payload)` over WebRTC `BridgeChannel` DataChannel.
  - **Reliable control/commit fallback:** `conference.sendMessage(payload, to, false)` (XMPP MUC `json-message`) for lifecycle, commits, erase, clear, permissions, and snapshots when `BridgeChannel` is not yet open.
  - **Room metadata:** `conference.getMetadataHandler().setMetadata('screenAnnotation', ...)` when supported by Prosody and invoked by a moderator.
- **Batching & Consistency:** In-progress freehand points are batched every `32ms` (`stroke:update`) with `1.5px` distance decimation, rendered via `liveAnnotationBus`, and finalized by a single compact `stroke:end` payload. Laser pointer updates are throttled to `36ms` and fade after `1800ms` without entering drawing history.
- **Session Isolation & Reconnection:** Every new local screen share generates a fresh `sessionId` (`${sourceName}:${timestamp}:${seq}:${rand}`) even if Jitsi reuses the underlying track `sourceName`. Late joiners and reconnecting clients send `snapshot:request` and receive chunked `snapshot:sync` payloads (`chunkIndex === 0` replaces stale session items, preventing duplicates or resurrected erased strokes).
- **Undo / Redo:** Each item has a deterministic unique `id` and `authorId`. Local Undo/Redo reverses only the local user's own operations (or a manager's `clear:all`) and broadcasts `item:erase` / `item:restore` to all participants.

---

## 5. Permission Model

Four permission modes are enforced both in the UI and at the receiving middleware layer (`ENDPOINT_MESSAGE_RECEIVED`) using Jitsi's verified `participant.getId()` and `participant.isModerator()`:
- `presenter_only` (default): Active screen-share presenter and moderators can annotate.
- `all_participants`: All non-visitor participants can annotate.
- `moderator_controlled`: Presenter, moderators, and explicitly allowlisted participant IDs can annotate.
- `disabled`: Drawing controls are disabled/hidden for non-managers; unauthorized incoming events are rejected.
- `annotation:clear` (`scope: 'all'`) and `permission:update` require `isParticipantAnnotationManager` (moderator or active presenter). Non-managers can only erase or clear items they authored (`item.authorId === senderId`).
- Incoming payloads are rate-limited (`100` stream events/sec, `25` commit events/sec per participant), points capped (`120`/msg, `2000`/stroke), colors validated against `#RRGGBB`, and text rendered via Canvas `fillText` with zero HTML interpretation.

---

## 6. Verification & Test Results

### Checks Passed After Final Code Edit
1. **ESLint (`--max-warnings 0`):** Passed with **0 errors, 0 warnings** across `react/features/screen-annotation/` and all modified files (`LargeVideo.web.tsx`, `toolbox/hooks.web.ts`, `toolbox/constants.ts`, `toolbox/types.ts`, `app/reducers.any.ts`, `app/middlewares.web.ts`, `base/conference/reducer.ts`).
2. **i18n JSON Validation (`npx jsonlint -q lang/main.json`):** Passed cleanly.
3. **TypeScript (`tsc:web`):** Zero TypeScript errors in `react/features/screen-annotation/` or any file modified for this feature. (One pre-existing unrelated error exists in `react/features/base/logging/reducer.ts:47` from earlier mobile/PiP uncommitted changes in the workspace.)
4. **Vitest Unit & Multi-Participant Sync Suite (`react/features/screen-annotation/__tests__/screenAnnotation.test.ts`):** **6 / 6 tests passed**:
   - `object-fit: contain` letterboxing & normalized `[0, 1]` coordinate mapping
   - `object-fit: cover` crop offset & coordinate mapping
   - Canvas 2D stroke/highlighter/shape/text rendering & eraser hit-testing
   - Multi-participant Tests A, B, C, D, E, G (presenter drawing, participant annotation, permission enforcement & spoofed-packet rejection, synchronized per-author Undo/Redo, laser pointer isolation, late-joiner snapshot sync, reconnection without duplicates, and session reset across stop/restart)
   - BridgeChannel-closed XMPP `json-message` fallback + eraser undo + XSS/color/point sanitization
   - Per-participant rate limiting (`<= 25` commits/sec)
5. **Headless Chromium Two-Browser Harness (via esbuild + Playwright `BroadcastChannel` relay):** Observed passing on Chromium for:
   - Toolbar visibility gated to Presenter A in `presenter_only` mode
   - Test A: Presenter Pen & Blue Arrow real-time canvas pixel sync (`1516 -> 3026` rendered pixels on Participant B)
   - Text annotation & transient Laser pointer sync
   - Test B: Enabling `Everyone can annotate` auto-opened Participant B's toolbar and synced B's Highlighter to A
   - Test D: Synchronized Undo & Redo pixel verification on B
   - Test F: Letterboxed canvas alignment (`700x394` inside `700x700` viewport)
   - Test C: Revoking permission closed B's toolbar & `Clear all` zeroed B's canvas
   - Close & Reopen annotation without removing `<video id="largeVideo">`
   *(Note: WebKit run and final Playwright screenshot saves were interrupted when deployment was requested prior to Playwright completion, so no screenshots were finalized.)*

---

## 7. Remaining Limitations & Pre-Existing Build Blockers

1. **Full Production `make compile` / `deploy/meet` Blockers (Pre-existing Unrelated Workspace Changes):**
   - `npm run tsc:web` fails on pre-existing uncommitted edit `react/features/base/logging/reducer.ts:47` (`'xmpp:StropheErrorHandler': 'off'` not assignable to `LogLevel`).
   - `webpack` fails on pre-existing uncommitted edit `react/features/base/lastn/middleware.ts:6` importing `react/features/mobile/picture-in-picture/functions.ts`, which statically imports `react-native`.
   - All `screen-annotation` modules compiled cleanly in webpack and `tsc:web`.
2. **Production Server Access:**
   - SSH to `root@200.234.42.175` (`faceonn.com`) returned `Permission denied (publickey,password)` from this workstation; deployment must be run from an authorized operator session once the intended branch/commits are pushed to `origin/main`.
3. **Scope Notes:**
   - Implemented for Web (`react/features/screen-annotation/`). Mobile native (`LargeVideo.native.tsx`) is unaffected.
   - Because Jitsi screen sharing captures the OS screen/window/tab, annotations drawn inside Faceonn render over the shared video layer in the Faceonn meeting stage for all participants (including presenter when "Show me what I'm sharing" / drawing tool is active); they do not draw over external desktop OS applications outside the browser.

---

## 8. Deployment Requirements & Rollback Instructions

### Deployment Requirements (`deploy/meet`)
1. Resolve or exclude the two pre-existing uncommitted web build blockers (`react/features/base/logging/reducer.ts` and `react/features/base/lastn/middleware.ts`) so `npm run tsc:web` and `webpack` pass cleanly.
2. Commit and push to `origin main`.
3. On the production server (`200.234.42.175`):
   ```bash
   sudo /usr/local/bin/meet redeploy main
   ```
   (`deploy/meet` builds inside Docker, deploys to `/root/custom-meet`, archives `/root/freshcall/frontend-previous.tar.gz`, and verifies live health checks.)

### Rollback Instructions
- **Server-side instant frontend rollback:**
  ```bash
  sudo /usr/local/bin/meet rollback
  ```
- **Git rollback:** Revert the screen-annotation commit on `main` and re-run `meet redeploy main`.
