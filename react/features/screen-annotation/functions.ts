import { IReduxState } from '../app/types';
import { IJitsiConference } from '../base/conference/reducer';
import { VIDEO_TYPE } from '../base/media/constants';
import {
    getLocalParticipant,
    getLocalScreenShareParticipant,
    getParticipantById,
    getVirtualScreenshareParticipantOwnerId,
    isLocalParticipantModerator,
    isLocalScreenshareParticipant,
    isScreenShareParticipant
} from '../base/participants/functions';
import { getLocalDesktopTrack, getVideoTrackByParticipant } from '../base/tracks/functions.any';
import { getLargeVideoParticipant } from '../large-video/functions';
import { LAYOUTS } from '../video-layout/constants';
import { getCurrentLayout } from '../video-layout/functions.any';
import { iAmVisitor } from '../visitors/functions';

import {
    ANNOTATION_COLORS,
    DEFAULT_ANNOTATION_COLOR,
    MAX_FONT_SIZE,
    MAX_POINTS_PER_STROKE,
    MAX_STROKE_WIDTH,
    MAX_TEXT_LENGTH,
    MIN_FONT_SIZE,
    MIN_STROKE_WIDTH,
    SCREEN_ANNOTATION_NAMESPACE
} from './constants';
import {
    AnnotationItem,
    AnnotationPermissionMode,
    IActiveScreenShareInfo,
    IAnnotationPoint,
    IShapeAnnotation,
    IStrokeAnnotation,
    ITextAnnotation,
    IVideoContentRect,
    ScreenAnnotationWireMessage
} from './types';

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

let idSequence = 0;

/**
 * Generates a unique, collision-resistant annotation or session ID.
 *
 * @param {string} prefix - Prefix for the generated ID.
 * @returns {string}
 */
export function generateAnnotationId(prefix: string): string {
    idSequence = (idSequence + 1) % 1000000;
    const rand = Math.random().toString(36).slice(2, 8);

    return `${prefix}:${Date.now()}:${idSequence}:${rand}`;
}

/**
 * Resolves the active screen-share session info from Redux state, if any screen share is active
 * in the conference (prioritizing the large-video stage if it currently displays a screen share).
 *
 * @param {IReduxState} state - Redux state.
 * @returns {IActiveScreenShareInfo | null}
 */
export function getActiveScreenShareInfo(state: IReduxState): IActiveScreenShareInfo | null {
    const localParticipant = getLocalParticipant(state);
    const largeVideoParticipant = getLargeVideoParticipant(state);

    if (largeVideoParticipant) {
        if (isScreenShareParticipant(largeVideoParticipant)) {
            const isLocal = isLocalScreenshareParticipant(largeVideoParticipant);
            const presenterId = isLocal
                ? (localParticipant?.id ?? '')
                : getVirtualScreenshareParticipantOwnerId(largeVideoParticipant.id) ?? '';

            if (presenterId) {
                return {
                    isLocal,
                    presenterId,
                    screenShareParticipantId: largeVideoParticipant.id,
                    sourceName: largeVideoParticipant.id
                };
            }
        }

        const largeTrack = getVideoTrackByParticipant(state, largeVideoParticipant);

        if (largeTrack?.videoType === VIDEO_TYPE.DESKTOP && !largeTrack.muted) {
            const isLocal = Boolean(largeTrack.local);
            const presenterId = isLocal
                ? (localParticipant?.id ?? largeTrack.participantId)
                : (getVirtualScreenshareParticipantOwnerId(largeTrack.participantId) ?? largeTrack.participantId);

            return {
                isLocal,
                presenterId,
                screenShareParticipantId: largeVideoParticipant.id,
                sourceName: largeTrack.jitsiTrack?.getSourceName?.() || largeVideoParticipant.id
            };
        }
    }

    // Fallback: check local desktop track or remote screen shares even if user is in Tile View.
    const localTrack = getLocalDesktopTrack(state['features/base/tracks']);
    const localScreenShare = getLocalScreenShareParticipant(state);

    if (localTrack?.jitsiTrack && !localTrack.jitsiTrack.isMuted() && localParticipant?.id) {
        const sourceName = localTrack.jitsiTrack.getSourceName?.() || localScreenShare?.id || localParticipant.id;

        return {
            isLocal: true,
            presenterId: localParticipant.id,
            screenShareParticipantId: localScreenShare?.id || localParticipant.id,
            sourceName
        };
    }

    const remoteScreenShares = state['features/video-layout'].remoteScreenShares;

    if (remoteScreenShares?.length) {
        const screenShareId = remoteScreenShares[remoteScreenShares.length - 1];
        const presenterId = getVirtualScreenshareParticipantOwnerId(screenShareId) ?? screenShareId;

        return {
            isLocal: false,
            presenterId,
            screenShareParticipantId: screenShareId,
            sourceName: screenShareId
        };
    }

    return null;
}

/**
 * Returns true if the shared screen is currently the active stage in LargeVideo.
 *
 * @param {IReduxState} state - Redux state.
 * @returns {boolean}
 */
export function isScreenShareVisibleOnLargeVideo(state: IReduxState): boolean {
    const layout = getCurrentLayout(state);

    if (layout === LAYOUTS.TILE_VIEW || layout === LAYOUTS.STAGE_FILMSTRIP_VIEW) {
        return false;
    }

    const largeVideoParticipant = getLargeVideoParticipant(state);

    if (!largeVideoParticipant) {
        return false;
    }

    if (isScreenShareParticipant(largeVideoParticipant)) {
        return true;
    }

    const track = getVideoTrackByParticipant(state, largeVideoParticipant);

    return Boolean(track?.videoType === VIDEO_TYPE.DESKTOP && !track.muted);
}

/**
 * Returns whether the local participant is permitted to open annotation tools and draw.
 *
 * @param {IReduxState} state - Redux state.
 * @returns {boolean}
 */
export function canLocalAnnotate(state: IReduxState): boolean {
    if (iAmVisitor(state)) {
        return false;
    }

    const localParticipant = getLocalParticipant(state);

    if (!localParticipant?.id) {
        return false;
    }

    const activeShare = getActiveScreenShareInfo(state);

    if (!activeShare) {
        return false;
    }

    const { permissionMode, allowedParticipantIds, presenterId } = state['features/screen-annotation'];
    const effectivePresenterId = presenterId || activeShare.presenterId;
    const isModerator = isLocalParticipantModerator(state);
    const isPresenter = localParticipant.id === effectivePresenterId;

    switch (permissionMode) {
    case 'disabled':
        return false;
    case 'presenter_only':
        return isPresenter || isModerator;
    case 'all_participants':
        return true;
    case 'moderator_controlled':
        return isModerator || isPresenter || allowedParticipantIds.includes(localParticipant.id);
    default:
        return isPresenter || isModerator;
    }
}

/**
 * Returns whether the local participant can change annotation permissions or clear all annotations.
 *
 * @param {IReduxState} state - Redux state.
 * @returns {boolean}
 */
export function canManageAnnotationPermissions(state: IReduxState): boolean {
    if (iAmVisitor(state)) {
        return false;
    }

    const localParticipant = getLocalParticipant(state);
    const activeShare = getActiveScreenShareInfo(state);

    if (!localParticipant?.id || !activeShare) {
        return false;
    }

    const effectivePresenterId = state['features/screen-annotation'].presenterId || activeShare.presenterId;

    return isLocalParticipantModerator(state) || localParticipant.id === effectivePresenterId;
}

/**
 * Authorizes an incoming participant's annotation action at the receiving layer using
 * Jitsi's verified participant identity and role (never trusting payload claims).
 *
 * @param {IReduxState} state - Redux state.
 * @param {Object} senderParticipant - JitsiParticipant instance.
 * @param {string} senderId - Verified participant ID.
 * @returns {boolean}
 */
export function isParticipantAuthorizedToAnnotate(
        state: IReduxState,
        senderParticipant: any,
        senderId: string
): boolean {
    if (!senderId || !senderParticipant) {
        return false;
    }

    const reduxParticipant = getParticipantById(state, senderId);

    if (!reduxParticipant) {
        return false;
    }

    const { permissionMode, allowedParticipantIds, presenterId } = state['features/screen-annotation'];
    const isModerator = Boolean(senderParticipant.isModerator?.());
    const isPresenter = senderId === presenterId;

    switch (permissionMode) {
    case 'disabled':
        return false;
    case 'presenter_only':
        return isPresenter || isModerator;
    case 'all_participants':
        return true;
    case 'moderator_controlled':
        return isModerator || isPresenter || allowedParticipantIds.includes(senderId);
    default:
        return false;
    }
}

/**
 * Returns true if the sender is allowed to manage permissions or clear everyone's annotations.
 *
 * @param {IReduxState} state - Redux state.
 * @param {Object} senderParticipant - JitsiParticipant instance.
 * @param {string} senderId - Verified participant ID.
 * @returns {boolean}
 */
export function isParticipantAnnotationManager(
        state: IReduxState,
        senderParticipant: any,
        senderId: string
): boolean {
    if (!senderId || !senderParticipant) {
        return false;
    }

    return Boolean(senderParticipant.isModerator?.()) || senderId === state['features/screen-annotation'].presenterId;
}

/**
 * Computes the exact visible video content rectangle relative to `#largeVideoContainer`,
 * accurately accounting for `object-fit: contain`, `object-fit: cover`, letterboxing, and cropping.
 *
 * @param {HTMLVideoElement | null} videoEl - The shared-screen video element.
 * @param {HTMLElement | null} containerEl - The largeVideoContainer element.
 * @returns {IVideoContentRect | null}
 */
export function getVisibleVideoContentRect(
        videoEl: HTMLVideoElement | null,
        containerEl: HTMLElement | null
): IVideoContentRect | null {
    if (!videoEl || !containerEl) {
        return null;
    }

    const containerRect = containerEl.getBoundingClientRect();
    const videoRect = videoEl.getBoundingClientRect();

    if (videoRect.width <= 0 || videoRect.height <= 0) {
        return null;
    }

    const boxLeft = videoRect.left - containerRect.left;
    const boxTop = videoRect.top - containerRect.top;
    const boxWidth = videoRect.width;
    const boxHeight = videoRect.height;

    const naturalW = videoEl.videoWidth;
    const naturalH = videoEl.videoHeight;

    if (!naturalW || !naturalH) {
        return {
            contentHeight: boxHeight,
            contentWidth: boxWidth,
            cropX: 0,
            cropY: 0,
            height: boxHeight,
            left: boxLeft,
            renderedHeight: boxHeight,
            renderedWidth: boxWidth,
            top: boxTop,
            width: boxWidth
        };
    }

    const objectFit = window.getComputedStyle(videoEl).objectFit || 'contain';
    const videoAspect = naturalW / naturalH;
    const boxAspect = boxWidth / boxHeight;

    if (objectFit === 'fill') {
        return {
            contentHeight: boxHeight,
            contentWidth: boxWidth,
            cropX: 0,
            cropY: 0,
            height: boxHeight,
            left: boxLeft,
            renderedHeight: boxHeight,
            renderedWidth: boxWidth,
            top: boxTop,
            width: boxWidth
        };
    }

    if (objectFit === 'cover') {
        let renderedWidth = boxWidth;
        let renderedHeight = boxHeight;
        let cropX = 0;
        let cropY = 0;

        if (Math.abs(boxAspect - videoAspect) > 0.005) {
            if (boxAspect > videoAspect) {
                renderedWidth = boxWidth;
                renderedHeight = boxWidth / videoAspect;
                cropY = (renderedHeight - boxHeight) / 2;
            } else {
                renderedHeight = boxHeight;
                renderedWidth = boxHeight * videoAspect;
                cropX = (renderedWidth - boxWidth) / 2;
            }
        }

        return {
            contentHeight: boxHeight,
            contentWidth: boxWidth,
            cropX,
            cropY,
            height: boxHeight,
            left: boxLeft,
            renderedHeight,
            renderedWidth,
            top: boxTop,
            width: boxWidth
        };
    }

    let contentWidth = boxWidth;
    let contentHeight = boxHeight;
    let offsetX = 0;
    let offsetY = 0;

    if (boxAspect > videoAspect) {
        contentHeight = boxHeight;
        contentWidth = contentHeight * videoAspect;
        offsetX = (boxWidth - contentWidth) / 2;
    } else {
        contentWidth = boxWidth;
        contentHeight = contentWidth / videoAspect;
        offsetY = (boxHeight - contentHeight) / 2;
    }

    return {
        contentHeight,
        contentWidth,
        cropX: 0,
        cropY: 0,
        height: contentHeight,
        left: boxLeft + offsetX,
        renderedHeight: contentHeight,
        renderedWidth: contentWidth,
        top: boxTop + offsetY,
        width: contentWidth
    };
}

/**
 * Converts client pointer coordinates into normalized [0, 1] video coordinates,
 * returning null if the pointer lies outside the visible video content area.
 *
 * @param {number} clientX - Pointer clientX.
 * @param {number} clientY - Pointer clientY.
 * @param {HTMLElement | null} overlayEl - Video-aligned overlay element.
 * @param {IVideoContentRect | null} rect - Computed video content rect.
 * @param {boolean} clampToBounds - Whether to clamp out-of-bounds points during drag.
 * @param {number | undefined} pressure - Optional stylus pressure.
 * @returns {IAnnotationPoint | null}
 */
export function clientPointToNormalized( // eslint-disable-line max-params
        clientX: number,
        clientY: number,
        overlayEl: HTMLElement | null,
        rect: IVideoContentRect | null,
        clampToBounds = false,
        pressure?: number
): IAnnotationPoint | null {
    if (!overlayEl || !rect || rect.renderedWidth <= 0 || rect.renderedHeight <= 0) {
        return null;
    }

    const overlayRect = overlayEl.getBoundingClientRect();
    const localX = clientX - overlayRect.left;
    const localY = clientY - overlayRect.top;

    if (!clampToBounds && (localX < 0 || localY < 0 || localX > rect.contentWidth || localY > rect.contentHeight)) {
        return null;
    }

    const clampedLocalX = Math.max(0, Math.min(rect.contentWidth, localX));
    const clampedLocalY = Math.max(0, Math.min(rect.contentHeight, localY));

    const normX = Math.max(0, Math.min(1, (clampedLocalX + rect.cropX) / rect.renderedWidth));
    const normY = Math.max(0, Math.min(1, (clampedLocalY + rect.cropY) / rect.renderedHeight));

    const point: IAnnotationPoint = {
        x: Math.round(normX * 10000) / 10000,
        y: Math.round(normY * 10000) / 10000
    };

    if (typeof pressure === 'number' && Number.isFinite(pressure) && pressure > 0 && pressure !== 0.5) {
        point.pressure = Math.round(Math.max(0.1, Math.min(1, pressure)) * 100) / 100;
    }

    return point;
}

/**
 * Maps a normalized [0, 1] coordinate into canvas CSS pixel coordinates.
 *
 * @param {IAnnotationPoint} point - Normalized coordinate.
 * @param {IVideoContentRect} rect - Visible video content rect.
 * @returns {{ x: number, y: number }}
 */
export function normalizedToCanvasPoint(
        point: IAnnotationPoint,
        rect: IVideoContentRect
): { x: number; y: number; } {
    return {
        x: (point.x * rect.renderedWidth) - rect.cropX,
        y: (point.y * rect.renderedHeight) - rect.cropY
    };
}

/**
 * Sanitizes a hex color string.
 *
 * @param {unknown} color - Untrusted color input.
 * @param {string} fallback - Default fallback hex color.
 * @returns {string}
 */
export function sanitizeColor(color: unknown, fallback = DEFAULT_ANNOTATION_COLOR): string {
    if (typeof color !== 'string') {
        return fallback;
    }

    const trimmed = color.trim();

    if (HEX_COLOR_RE.test(trimmed)) {
        return trimmed.toUpperCase();
    }

    const preset = ANNOTATION_COLORS.find(c => c.key === trimmed.toLowerCase());

    return preset ? preset.hex : fallback;
}

/**
 * Clamps stroke width to safe bounds.
 *
 * @param {unknown} width - Untrusted stroke width.
 * @returns {number}
 */
export function sanitizeStrokeWidth(width: unknown): number {
    const num = Number(width);

    if (!Number.isFinite(num)) {
        return 4;
    }

    return Math.max(MIN_STROKE_WIDTH, Math.min(MAX_STROKE_WIDTH, num));
}

/**
 * Clamps font size to safe bounds.
 *
 * @param {unknown} size - Untrusted font size.
 * @returns {number}
 */
export function sanitizeFontSize(size: unknown): number {
    const num = Number(size);

    if (!Number.isFinite(num)) {
        return 22;
    }

    return Math.max(MIN_FONT_SIZE, Math.min(MAX_FONT_SIZE, num));
}

/**
 * Sanitizes an array of normalized points.
 *
 * @param {unknown} rawPoints - Untrusted point array.
 * @param {number} maxCount - Maximum points allowed.
 * @returns {IAnnotationPoint[]}
 */
export function sanitizePoints(rawPoints: unknown, maxCount = MAX_POINTS_PER_STROKE): IAnnotationPoint[] {
    if (!Array.isArray(rawPoints)) {
        return [];
    }

    const result: IAnnotationPoint[] = [];
    const limit = Math.min(rawPoints.length, maxCount);

    for (let i = 0; i < limit; i++) {
        const pt = rawPoints[i];

        if (!pt || typeof pt !== 'object') {
            continue;
        }

        const x = Number((pt as any).x);
        const y = Number((pt as any).y);

        if (!Number.isFinite(x) || !Number.isFinite(y)) {
            continue;
        }

        const clean: IAnnotationPoint = {
            x: Math.round(Math.max(0, Math.min(1, x)) * 10000) / 10000,
            y: Math.round(Math.max(0, Math.min(1, y)) * 10000) / 10000
        };

        if (typeof (pt as any).pressure === 'number' && Number.isFinite((pt as any).pressure)) {
            clean.pressure = Math.max(0.1, Math.min(1, (pt as any).pressure));
        }

        result.push(clean);
    }

    return result;
}

/**
 * Sanitizes a single normalized point.
 *
 * @param {unknown} raw - Untrusted point object.
 * @returns {IAnnotationPoint | null}
 */
export function sanitizePoint(raw: unknown): IAnnotationPoint | null {
    const pts = sanitizePoints([ raw ], 1);

    return pts[0] ?? null;
}

/**
 * Validates and normalizes an incoming annotation item from a remote participant.
 *
 * @param {unknown} raw - Untrusted annotation item.
 * @param {string} verifiedAuthorId - Verified participant author ID.
 * @param {string} expectedSessionId - Active session ID.
 * @returns {AnnotationItem | null}
 */
export function sanitizeAnnotationItem(
        raw: unknown,
        verifiedAuthorId: string,
        expectedSessionId: string
): AnnotationItem | null {
    if (!raw || typeof raw !== 'object') {
        return null;
    }

    const item = raw as Record<string, any>;

    if (typeof item.id !== 'string' || item.id.length === 0 || item.id.length > 128) {
        return null;
    }

    const createdAt = Number.isFinite(Number(item.createdAt)) ? Number(item.createdAt) : Date.now();
    const color = sanitizeColor(item.color);
    const authorName = typeof item.authorName === 'string' ? item.authorName.slice(0, 80) : undefined;

    if (item.kind === 'stroke') {
        if (item.tool !== 'pen' && item.tool !== 'highlighter') {
            return null;
        }

        const points = sanitizePoints(item.points, MAX_POINTS_PER_STROKE);

        if (!points.length) {
            return null;
        }

        const stroke: IStrokeAnnotation = {
            authorId: verifiedAuthorId,
            authorName,
            color,
            createdAt,
            id: item.id,
            kind: 'stroke',
            points,
            sessionId: expectedSessionId,
            tool: item.tool,
            width: sanitizeStrokeWidth(item.width)
        };

        return stroke;
    }

    if (item.kind === 'shape') {
        if (item.tool !== 'arrow' && item.tool !== 'line' && item.tool !== 'rect' && item.tool !== 'ellipse') {
            return null;
        }

        const start = sanitizePoint(item.start);
        const end = sanitizePoint(item.end);

        if (!start || !end) {
            return null;
        }

        const shape: IShapeAnnotation = {
            authorId: verifiedAuthorId,
            authorName,
            color,
            createdAt,
            end,
            id: item.id,
            kind: 'shape',
            sessionId: expectedSessionId,
            start,
            tool: item.tool,
            width: sanitizeStrokeWidth(item.width)
        };

        return shape;
    }

    if (item.kind === 'text') {
        const position = sanitizePoint(item.position);

        if (!position || typeof item.text !== 'string') {
            return null;
        }

        const trimmed = item.text.replace(/\r\n/g, '\n').slice(0, MAX_TEXT_LENGTH);

        if (!trimmed.trim()) {
            return null;
        }

        const textItem: ITextAnnotation = {
            authorId: verifiedAuthorId,
            authorName,
            color,
            createdAt,
            fontSize: sanitizeFontSize(item.fontSize),
            id: item.id,
            kind: 'text',
            position,
            sessionId: expectedSessionId,
            text: trimmed
        };

        return textItem;
    }

    return null;
}

/**
 * Validates permission mode value.
 *
 * @param {unknown} mode - Candidate permission mode.
 * @returns {boolean}
 */
export function isValidPermissionMode(mode: unknown): mode is AnnotationPermissionMode {
    return mode === 'disabled'
        || mode === 'presenter_only'
        || mode === 'all_participants'
        || mode === 'moderator_controlled';
}

/**
 * Sends an annotation message over Jitsi BridgeChannel (WebRTC DataChannel),
 * with optional XMPP MUC `json-message` fallback for reliable control/commit messages.
 *
 * @param {IJitsiConference | undefined} conference - Current conference instance.
 * @param {ScreenAnnotationWireMessage} payload - Annotation message payload.
 * @param {Object} options - Delivery options.
 * @returns {boolean}
 */
export function sendAnnotationWireMessage(
        conference: IJitsiConference | undefined,
        payload: ScreenAnnotationWireMessage,
        options: {
            allowXmppFallback?: boolean;
            to?: string;
        } = {}
): boolean {
    if (!conference) {
        return false;
    }

    const { allowXmppFallback = true, to = '' } = options;

    try {
        conference.sendEndpointMessage(to, payload);

        return true;
    } catch {
        if (!allowXmppFallback) {
            return false;
        }

        try {
            conference.sendMessage({
                ...payload,
                namespace: SCREEN_ANNOTATION_NAMESPACE
            }, to, false);

            return true;
        } catch {
            return false;
        }
    }
}
