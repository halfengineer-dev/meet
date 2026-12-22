# FACEONN — Live Screen Annotation & Drawing Tools Architecture Audit

**Repository:** `/Users/sourav/Desktop/work/meet`  
**Target:** Web version (`react/`, `modules/`, `css/`, `lang/`) — Active in-meeting screen-sharing experience  
**Date:** 2026-12-22

---

## 1. Existing Screen-Sharing Implementation

### 1.1 Initiation
- **Entry points:**
  - `ShareDesktopButton` (`react/features/toolbox/components/web/ShareDesktopButton.ts`) invokes `startScreenShareFlow(!_screensharing)`.
  - Keyboard shortcut `D` registered in `useKeyboardShortcuts` (`react/features/toolbox/hooks.web.ts`) also dispatches `startScreenShareFlow`.
- **Flow:**
  - `startScreenShareFlow` (`react/features/screen-share/actions.web.ts`) calls `toggleScreensharing(enabled)` (`react/features/base/tracks/actions.web.ts`).
  - `_toggleScreenSharing` checks AV moderation (`shouldShowModeratedNotification(AVM_MEDIA_TYPE.DESKTOP, state)`), then calls `createLocalTracksF({ devices: [ VIDEO_TYPE.DESKTOP ], ...shareOptions })` (`react/features/base/tracks/functions.web.ts`), which delegates to `JitsiMeetJS.createLocalTracks` (`getDisplayMedia`).
  - When a local desktop video track is created, `addLocalTrack(desktopVideoTrack)` adds it to Redux `features/base/tracks` and `features/base/conference/middleware.any.ts` attaches it to `conference`.

### 1.2 Detection of Active Screen Sharing & Owner Identification
- **Virtual Screen-Share Participants:**
  - `react/features/base/participants/subscriber.ts` watches `state['features/base/tracks']` (and `remoteVideoSources` when SSRC rewriting is enabled) and creates virtual participants via `createVirtualScreenshareParticipant(sourceName, isLocal, conference)`:
    - Local share: `FakeParticipant.LocalScreenShare` stored in `state['features/base/participants'].localScreenShare` (`id` = local desktop track's `sourceName`, e.g., `<localParticipantId>-v1`).
    - Remote share: `FakeParticipant.RemoteScreenShare` stored in `state['features/base/participants'].remote` and indexed in `sortedRemoteVirtualScreenshareParticipants` and `state['features/video-layout'].remoteScreenShares`.
- **Owner Resolution:**
  - `getVirtualScreenshareParticipantOwnerId(id)` (`react/features/base/participants/functions.ts`) resolves the owner's real participant ID from the virtual screen-share source ID (`id.split('-')[0]`).
  - Note: in legacy/non-multi-stream cases where a participant shares on their primary ID, the track's `participantId` is directly the owner's ID. Checking both `isScreenShareParticipant(largeVideoParticipant)` -> `getVirtualScreenshareParticipantOwnerId(largeVideoParticipant.id)` and `videoTrack?.videoType === VIDEO_TYPE.DESKTOP` -> `videoTrack.participantId` reliably resolves the presenter/owner ID.

### 1.3 Shared-Screen Rendering & Remote Reception
- **Stage Selection:**
  - `react/features/large-video/middleware.ts` & `react/features/large-video/actions.any.ts` (`selectParticipantInLargeVideo`) elect the large-video participant, auto-pinning local or remote screen shares (`getAutoPinSetting()`).
- **DOM Structure & Sizing:**
  - `Conference.tsx` (`react/features/conference/components/web/Conference.tsx`) renders `<LargeVideo />` inside `#videospace`.
  - `LargeVideo.web.tsx` (`react/features/large-video/components/LargeVideo.web.tsx`) renders:
    - `#largeVideoContainer`
    - `<ScreenSharePlaceholder />` (shown when local user is sharing on LargeVideo and `seeWhatIsBeingShared` is `false`)
    - `#largeVideoWrapper` containing `<video id="largeVideo" />`.
  - `VideoContainer.js` (`modules/UI/videolayout/VideoContainer.js`) and `LargeVideoManager.js` (`modules/UI/videolayout/LargeVideoManager.js`) compute the fitted desktop video size (`computeDesktopVideoSize`) and position (`getVideoPosition`) inside `#largeVideoContainer` (subtracting vertical filmstrip, chat pane, and participants pane widths), dispatching `setLargeVideoDimensions(height, width)` and animating `#largeVideoWrapper` (`width`, `height`, `top`, `left`).
  - `css/_videolayout_default.scss` sets `overflow: hidden` on `#largeVideo`, `#largeVideoWrapper`, and `#largeVideoContainer`, and `object-fit: cover` on `#largeVideo, #largeVideoWrapper`.
- **Important Implication for Annotation Layering:**
  - When a local presenter starts screen sharing, `LargeVideo` displays `<ScreenSharePlaceholder />` ("You are sharing your screen" + "Show me what I'm sharing") unless `seeWhatIsBeingShared` is `true`. If the local presenter wants to annotate from inside the meeting tab, toggling annotation should automatically enable `setSeeWhatIsBeingShared(true)` (if local share is active) so they can see and annotate directly over their shared video stream!
  - Because `#largeVideoWrapper` has `overflow: hidden`, the **annotation canvas & laser pointer layer** should track the exact visible `#largeVideo` content box inside `#largeVideoContainer`, while the **floating annotation toolbar & popovers** should render inside `#largeVideoContainer` (above `#largeVideoWrapper` and `#largeVideoElementsContainer`) so popovers (color picker, stroke width, shapes, more options) are never clipped and never overlap the bottom `<Toolbox />`.
  - If the user is in Tile View (`shouldDisplayTileView`) and opens annotation on an active screen share, exiting Tile View focuses `#largeVideo` on the shared screen.

---

## 2. Existing Whiteboard & Annotation Capabilities

- **Whiteboard (`react/features/whiteboard/`):**
  - Uses `@jitsi/excalidraw` inside a dedicated `WhiteboardApp` (`FakeParticipant.Whiteboard`) backed by an external `collabServerBaseUrl` (`config.js`).
  - It is a separate full-screen Excalidraw whiteboard canvas, **not** an overlay over live WebRTC screen-share video, and requires an external Excalidraw collaboration server.
- **Custom Features (`react/features/shared-browser/`, `react/features/shared-pdf/`):**
  - `shared-browser` synchronizes URL/scroll over `conference.sendCommandOnce` (XMPP presence commands).
  - `shared-pdf` is currently disabled (`isSharedPdfEnabled` returns `false`).
- **Conclusion:** No screen-share overlay annotation capability exists in Faceonn or upstream Jitsi.

---

## 3. Current Meeting Toolbar Architecture

- **`Toolbox.tsx` (`react/features/toolbox/components/web/Toolbox.tsx`):**
  - Renders the bottom floating pill toolbar (`#new-toolbox`), populated via `useToolboxButtons()` (`react/features/toolbox/hooks.web.ts`) and `getVisibleButtons()` (`react/features/toolbox/functions.web.ts`).
  - Button visibility thresholds are defined in `THRESHOLDS` and `MAIN_TOOLBAR_BUTTONS_PRIORITY` (`react/features/toolbox/constants.ts`), with extra buttons flowing into `OverflowMenuButton`.
  - Custom/feature buttons follow `AbstractButton` (`react/features/base/toolbox/components/AbstractButton.tsx`) and are registered in `useToolboxButtons` + `TOOLBAR_BUTTONS`.
  - Adding an **Annotate** toggle button (`annotate`) to the main toolbar (visible only when screen sharing is active and user has permission to annotate, or showing status) allows both presenters and permitted participants to toggle the floating annotation toolbar cleanly without cluttering idle meetings.

---

## 4. Existing Real-Time Communication Transport & Architecture Decision

### Available Transports Inspected
1. **Jitsi BridgeChannel / WebRTC DataChannel (`conference.sendEndpointMessage(to, payload)`):**
   - Implemented in `node_modules/lib-jitsi-meet/dist/esm/modules/RTC/BridgeChannel.js` and `RTC.js`.
   - Uses WebRTC `RTCDataChannel` (or WebSocket fallback to JVB).
   - Used by `features/reactions` and `features/face-landmarks` for low-latency, high-frequency real-time payloads.
   - Delivers messages to `JitsiConferenceEvents.ENDPOINT_MESSAGE_RECEIVED` -> Redux `ENDPOINT_MESSAGE_RECEIVED(participant, data)`, where `participant` is the verified `JitsiParticipant` resolved by JVB/XMPP resource ID.
2. **XMPP MUC JSON Message (`conference.sendMessage(payloadObject, to, false)`):**
   - Implemented in `JitsiConference.js` (`sendMessage`) and `ChatRoom.js` (`XMPPEvents.JSON_MESSAGE_RECEIVED`).
   - Also emits `JitsiConferenceEvents.ENDPOINT_MESSAGE_RECEIVED` -> Redux `ENDPOINT_MESSAGE_RECEIVED` (with verified `participant` object; note MUC groupchat echoes to sender so `participant.getId() === localParticipantId` must be ignored).
   - Available even when BridgeChannel is not yet open (e.g., solo call transitions or before DataChannel opens), though higher latency and subject to XMPP stanza sizing.
3. **Jitsi Room Metadata (`conference.getMetadataHandler().setMetadata(key, data)`):**
   - Implemented in `RoomMetadata.js` via Prosody `room_metadata` component (`XMPPEvents.ROOM_METADATA_UPDATED` -> `METADATA_UPDATED`).
   - Used by `features/settings`, `features/whiteboard`, `features/recording`, `features/visitors` for persistent room-level state (including `permissions`) delivered automatically to late joiners.
   - Only available if Prosody advertises `room_metadata` (`isSupported()`), and intended for small metadata state (not drawing strokes).
4. **Faceonn Custom Backend Socket.IO (`backend/src/signaling/handler.ts`):**
   - Separate mediasoup/Socket.IO signaling handler for custom rooms; the active Jitsi web meeting client connects to Prosody + JVB, not to this Socket.IO namespace.

### Architecture Decision
- **Do NOT introduce a new Socket.IO/WebSocket server.** Use Faceonn's existing authenticated Jitsi conference channel (`lib-jitsi-meet`):
  - **Primary Transport (Low-latency Drawing & Laser Stream + Operations):**
    `conference.sendEndpointMessage('', payload)` over BridgeChannel WebRTC DataChannel, with automatic fallback to `conference.sendMessage(payload, '', false)` when BridgeChannel is not open (`!dataChannelOpen`).
  - **Authoritative Permission Sync:**
    Dual-sync via `conference.getMetadataHandler().setMetadata('annotations', ...)` (when supported & local user is moderator, so late joiners automatically receive room policy) **plus** signed control endpoint messages (`permission:update`) validated on receivers against `participant.isModerator()` or `participant.getId() === activePresenterId`.
  - **Late-Join & Reconnection State Restoration:**
    When a participant joins or activates an ongoing screen-share annotation session, they send a `snapshot:request` (or receive `snapshot:sync` / `snapshot:chunk` via unicast `sendEndpointMessage(requesterId, ...)` or `sendMessage(..., requesterId, false)`) from the active screen-share owner (or designated moderator fallback) carrying the current session's normalized objects (`strokes`, `shapes`, `texts`) and permission policy.

---

## 5. Participant Roles & Moderation Model

- **Existing Roles (`react/features/base/participants/`):**
  - `PARTICIPANT_ROLE.MODERATOR` vs `'participant'` (`isLocalParticipantModerator(state)`, `isParticipantModerator(participant)`).
  - `iAmVisitor(state)` (`react/features/visitors/functions.ts`) — visitors cannot broadcast media/messages normally and must be denied annotation write access.
  - `features/base/conference` `metadata.permissions` already controls room-level restrictions (`groupChatRestricted`, `privateChatRestricted`, `sharedVideoRestricted`, `breakoutRoomJoinRestricted`).
- **Annotation Permission States:**
  - `disabled`: Annotation disabled for everyone (except moderator/presenter cannot draw while disabled; moderators/presenter can re-enable).
  - `presenter_only` (default): Only the active screen-share owner (and moderators) can annotate.
  - `all_participants`: Any non-visitor meeting participant can annotate the active shared screen.
  - `moderator_controlled`: Moderators + explicitly allowlisted participant IDs (controlled by moderator/presenter) can annotate.
- **Receiving-Layer Enforcement:**
  - Every incoming `ENDPOINT_MESSAGE_RECEIVED` annotation event is validated in middleware before mutating state:
    1. Sender `participant` exists in conference, is not a visitor, and `senderId = participant.getId()` matches `localParticipantId` check (ignore self-echo).
    2. Active screen-share `sessionId` matches the current active screen-share session.
    3. Permission policy check against verified `participant.isModerator()` and `senderId === session.presenterId` (never trusting any role field inside the payload!).
    4. `clear:all` / `permission:update` / `undo_other` restricted strictly to `participant.isModerator()` or `senderId === session.presenterId`.
    5. Strict payload validation (finite `[0, 1]` coordinates, color allowlist/hex validation, clamped stroke width, max points per message/stroke, rate limiting per participant).

---

## 6. Proposed Architecture & File Plan

### New Feature Module: `react/features/screen-annotation/`
- `types.ts`: Normalized coordinate types, tool types (`pointer`, `pen`, `highlighter`, `arrow`, `rect`, `ellipse`, `line`, `text`, `laser`, `eraser`), annotation objects, operation/event contracts, permission modes, session state.
- `constants.ts`: Tool definitions, Zoom-inspired default color palette (Red, Blue, Green, Yellow, Orange, White, Black + custom hex), stroke widths, text sizes, payload/rate limits, endpoint message namespace (`faceonn.screen-annotation`).
- `actionTypes.ts`, `actions.ts`, `reducer.ts`: Redux state for active annotation session (`sessionId`, `presenterId`, `screenShareParticipantId`), permission mode (`disabled | presenter_only | all_participants | moderator_controlled`), allowlisted participant IDs, local toolbar visibility (`toolbarOpen`), active tool, color, stroke width, text size, committed annotation objects, undo/redo stacks (per-user deterministic IDs), and remote live/laser state.
- `functions.ts`:
  - Active screen-share detection (`getActiveScreenShareSessionInfo(state)`).
  - Permission checks (`canLocalAnnotate`, `canManageAnnotationPermissions`, `isSenderAuthorizedForAction`).
  - Video content bounding-box & coordinate normalization/denormalization (`getVisibleVideoContentRect(videoEl, containerEl)` handling `object-fit: contain`, `object-fit: cover`, letterbox margins, browser zoom, and resize).
  - Payload sanitization, color/width clamping, point decimation/validation, and `sendAnnotationPayload` (BridgeChannel with XMPP JSON fallback).
- `middleware.ts`:
  - Lifecycle management: tracks active screen share start/stop/presenter-change/conference-leave; creates deterministic `sessionId` per screen-share instance; resets state when session ends or presenter changes so old annotations never leak.
  - Handles outgoing batched stroke deltas, committed strokes/shapes/text, eraser operations, undo/redo, clear-all, laser pointer throttling (~35ms), permission updates, and late-join `snapshot:request` / `snapshot:sync`.
  - Handles incoming `ENDPOINT_MESSAGE_RECEIVED` & `METADATA_UPDATED` with strict authorization and rate limiting.
- `engine/AnnotationCanvasRenderer.ts`:
  - High-performance Canvas 2D renderer (with `devicePixelRatio` scaling, quadratic Bezier midpoint smoothing for freehand pen/highlighter, arrowheads, shapes, text rendering, hit-testing for eraser, and offscreen/RAF-batched rendering loop without per-pointer-move React re-renders).
- `components/web/`:
  - `ScreenAnnotationOverlay.tsx`: Mounted inside `#largeVideoContainer` (`LargeVideo.web.tsx`). Uses `ResizeObserver` + video `resize`/`loadedmetadata` events to align the transparent `<canvas>`, laser pointer SVG/Canvas layer, inline text editor input, and `<AnnotationToolbar />` directly to the shared screen area.
  - `AnnotationToolbar.tsx`: Zoom-inspired compact vertical dark floating toolbar anchored near the left edge of the shared-screen container (draggable vertically/safely clamped away from bottom meeting `<Toolbox />`), with:
    1. Pointer / Cursor
    2. Pen
    3. Highlighter
    4. Shapes & Arrow (Arrow, Line, Rectangle, Ellipse popover)
    5. Text
    6. Spotlight / Laser Pointer
    7. Eraser
    8. Color & Stroke Width / Text Size selector popover (Red, Blue, Green, Yellow, Orange, White, Black + custom color)
    9. Undo (`Ctrl/Cmd+Z`)
    10. Redo (`Ctrl/Cmd+Shift+Z`)
    11. Clear All (with confirmation popover for Clear All / Clear My Drawings)
    12. More / Permissions popover (Annotation permission selector for Presenter/Moderator: Presenter Only, Everyone, Moderator Controlled, Disable Annotations; plus participant allowlist toggles)
    13. Close / Exit Annotation (`Escape` or button — closes toolbar/drawing mode without stopping screen share or ending meeting)
  - `AnnotateButton.ts`: Toolbox button (`annotate`) enabling users to open/close the annotation toolbar during active screen sharing.

### Existing Files to Modify
- `react/features/app/reducers.any.ts` & `react/features/app/types.ts`: Register `features/screen-annotation` reducer and `IScreenAnnotationState`.
- `react/features/app/middlewares.web.ts`: Register `../screen-annotation/middleware`.
- `react/features/large-video/components/LargeVideo.web.tsx`: Render `<ScreenAnnotationOverlay />` inside `#largeVideoContainer`.
- `react/features/toolbox/types.ts`, `react/features/toolbox/constants.ts`, `react/features/toolbox/hooks.web.ts`: Register `'annotate'` toolbar button and keyboard shortcut (when not conflicting).
- `react/features/base/conference/reducer.ts`: Add optional `annotations` field to `IConferenceMetadata`.
- `lang/main.json`: Add i18n translation strings for annotation tools, tooltips, permissions, and notifications.

---

## 7. Risks & Compatibility Concerns

1. **Local Presenter Viewing Own Screen Share (`ScreenSharePlaceholder`):**
   - By default, Jitsi hides the local screen video behind `ScreenSharePlaceholder` (`seeWhatIsBeingShared === false`). When the local presenter opens annotation, we should dispatch `setSeeWhatIsBeingShared(true)` so they see and draw directly over their shared video feed (and remind them if sharing another OS window that annotations appear inside the meeting view).
2. **`object-fit: cover` vs `contain` & Letterboxing:**
   - Although `css/_videolayout_default.scss` sets `#largeVideo { object-fit: cover; }`, `VideoContainer.js` sizes `#largeVideoWrapper` to exact desktop aspect ratio via `computeDesktopVideoSize`. If CSS or browser layout temporarily causes aspect mismatch, `getVisibleVideoContentRect` must inspect `video.videoWidth`, `video.videoHeight`, and `getComputedStyle(video).objectFit` so normalized `[0, 1]` coordinates always map accurately to the visible video content.
3. **High-Frequency Pointer Events & Network Congestion:**
   - Raw `pointermove` events can fire at 120–240Hz. Batching/coalescing pointer points every ~32ms (or per `requestAnimationFrame`) with distance decimation (`> 1.5px`) and sending a single compact final stroke on `pointerup` prevents BridgeChannel congestion and guarantees crisp final strokes.
4. **XMPP vs BridgeChannel Availability:**
   - Solo callers or newly joined peers before `DATA_CHANNEL_OPENED` do not have an open BridgeChannel (`sendEndpointMessage` throws). Catching and falling back to `conference.sendMessage(payload, '', false)` for control/snapshot/commit messages while guarding live streams prevents crashes.
5. **Concurrent Editing & Undo Determinism:**
   - Each stroke/shape/text carries a unique `id` (`${participantId}:${seq}:${rand}`) and `authorId`. Local `Undo` only removes/undoes the local user's last operation (unless a moderator/presenter explicitly clears all), ensuring one user's undo never erases another user's drawing.
