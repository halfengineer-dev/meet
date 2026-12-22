import { batch } from 'react-redux';

import { IReduxState, IStore } from '../app/types';
import {
    CONFERENCE_JOINED,
    CONFERENCE_LEFT,
    DATA_CHANNEL_OPENED,
    ENDPOINT_MESSAGE_RECEIVED,
    UPDATE_CONFERENCE_METADATA
} from '../base/conference/actionTypes';
import { getCurrentConference } from '../base/conference/functions';
import { PARTICIPANT_LEFT } from '../base/participants/actionTypes';
import {
    getLocalParticipant,
    getParticipantDisplayName,
    isLocalParticipantModerator
} from '../base/participants/functions';
import MiddlewareRegistry from '../base/redux/MiddlewareRegistry';
import StateListenerRegistry from '../base/redux/StateListenerRegistry';

import {
    BROADCAST_CLEAR_ANNOTATIONS,
    BROADCAST_ITEM_ADD,
    BROADCAST_ITEM_ERASE,
    BROADCAST_LASER_HIDE,
    BROADCAST_LASER_MOVE,
    BROADCAST_STROKE_END,
    BROADCAST_STROKE_START,
    BROADCAST_STROKE_UPDATE,
    REDO_ANNOTATION,
    REQUEST_ANNOTATION_SNAPSHOT,
    UNDO_ANNOTATION,
    UPDATE_ANNOTATION_PERMISSION_POLICY
} from './actionTypes';
import {
    addAnnotationItem,
    applySnapshotChunk,
    clearAnnotations,
    eraseAnnotationItems,
    pruneLaserPointers,
    pushAnnotationHistory,
    removeLaserPointer,
    requestAnnotationSnapshot,
    resetAnnotationSession,
    restoreAnnotationItems,
    setAnnotationPermissions,
    setAnnotationSession,
    setAnnotationToolbarOpen,
    updateLaserPointer
} from './actions';
import {
    LASER_FADE_TIMEOUT_MS,
    MAX_COMMIT_EVENTS_PER_SECOND,
    MAX_POINTS_PER_MESSAGE,
    MAX_STREAM_EVENTS_PER_SECOND,
    RATE_LIMIT_WINDOW_MS,
    SCREEN_ANNOTATION_METADATA_KEY,
    SCREEN_ANNOTATION_NAMESPACE,
    SNAPSHOT_CHUNK_SIZE
} from './constants';
import {
    canLocalAnnotate,
    canManageAnnotationPermissions,
    generateAnnotationId,
    getActiveScreenShareInfo,
    isParticipantAnnotationManager,
    isParticipantAuthorizedToAnnotate,
    isValidPermissionMode,
    sanitizeAnnotationItem,
    sanitizeColor,
    sanitizePoint,
    sanitizePoints,
    sanitizeStrokeWidth,
    sendAnnotationWireMessage
} from './functions';
import { liveAnnotationBus } from './liveAnnotationBus';
import { AnnotationItem, ScreenAnnotationWireMessage } from './types';

interface IRateBucket {
    commitTimestamps: number[];
    streamTimestamps: number[];
}

const participantRateBuckets = new Map<string, IRateBucket>();
let laserPruneTimer: number | undefined;
let snapshotRetryTimer: number | undefined;

function clearTimers(): void {
    if (laserPruneTimer !== undefined) {
        window.clearInterval(laserPruneTimer);
        laserPruneTimer = undefined;
    }
    if (snapshotRetryTimer !== undefined) {
        window.clearTimeout(snapshotRetryTimer);
        snapshotRetryTimer = undefined;
    }
}

function allowRateLimitedEvent(participantId: string, kind: 'stream' | 'commit'): boolean {
    const now = Date.now();
    let bucket = participantRateBuckets.get(participantId);

    if (!bucket) {
        bucket = { commitTimestamps: [], streamTimestamps: [] };
        participantRateBuckets.set(participantId, bucket);
    }

    const arr = kind === 'stream' ? bucket.streamTimestamps : bucket.commitTimestamps;
    const maxAllowed = kind === 'stream' ? MAX_STREAM_EVENTS_PER_SECOND : MAX_COMMIT_EVENTS_PER_SECOND;
    const cutoff = now - RATE_LIMIT_WINDOW_MS;

    while (arr.length && arr[0] < cutoff) {
        arr.shift();
    }

    if (arr.length >= maxAllowed) {
        return false;
    }

    arr.push(now);

    return true;
}

function ensureLaserPruneLoop(store: IStore): void {
    if (laserPruneTimer !== undefined) {
        return;
    }

    laserPruneTimer = window.setInterval(() => {
        const state = store.getState();
        const pointers = state['features/screen-annotation'].laserPointers;

        if (!Object.keys(pointers).length) {
            if (laserPruneTimer !== undefined) {
                window.clearInterval(laserPruneTimer);
                laserPruneTimer = undefined;
            }

            return;
        }

        store.dispatch(pruneLaserPointers(Date.now()));
    }, Math.min(500, LASER_FADE_TIMEOUT_MS / 3));
}

function publishRoomMetadataPermissions(store: IStore): void {
    const state = store.getState();
    const conference = getCurrentConference(state);

    if (!conference || !isLocalParticipantModerator(state)) {
        return;
    }

    const handler = conference.getMetadataHandler?.();

    if (!handler?.isSupported?.()) {
        return;
    }

    const {
        allowedParticipantIds,
        permissionMode,
        permissionUpdatedAt,
        presenterId,
        sessionId
    } = state['features/screen-annotation'];

    handler.setMetadata(SCREEN_ANNOTATION_METADATA_KEY, {
        allowedParticipantIds,
        permissionMode,
        presenterId,
        sessionId,
        updatedAt: permissionUpdatedAt
    });
}

function sendSnapshotToRequester(store: IStore, requesterId: string): void {
    const state = store.getState();
    const conference = getCurrentConference(state);
    const annotationState = state['features/screen-annotation'];

    if (!conference || !annotationState.sessionId || !annotationState.presenterId) {
        return;
    }

    const { items, permissionMode, allowedParticipantIds, presenterId, sessionId } = annotationState;
    const totalChunks = Math.max(1, Math.ceil(items.length / SNAPSHOT_CHUNK_SIZE));

    for (let idx = 0; idx < totalChunks; idx++) {
        const chunkItems = items.slice(idx * SNAPSHOT_CHUNK_SIZE, (idx + 1) * SNAPSHOT_CHUNK_SIZE);

        sendAnnotationWireMessage(conference, {
            allowedParticipantIds,
            chunkIndex: idx,
            items: chunkItems,
            namespace: SCREEN_ANNOTATION_NAMESPACE,
            permissionMode,
            presenterId,
            sessionId,
            totalChunks,
            type: 'snapshot:sync'
        }, {
            allowXmppFallback: true,
            to: requesterId
        });
    }
}

function syncActiveScreenShareLifecycle(store: IStore): void {
    const state = store.getState();
    const conference = getCurrentConference(state);
    const activeShare = getActiveScreenShareInfo(state);
    const current = state['features/screen-annotation'];

    if (!conference || !activeShare) {
        if (current.sessionId) {
            const localId = getLocalParticipant(state)?.id;

            if (conference && current.presenterId === localId && !current.sessionId.includes(':pending:')) {
                sendAnnotationWireMessage(conference, {
                    namespace: SCREEN_ANNOTATION_NAMESPACE,
                    sessionId: current.sessionId,
                    type: 'session:stop'
                }, { allowXmppFallback: true });
            }

            liveAnnotationBus.clearAll();
            participantRateBuckets.clear();
            clearTimers();
            store.dispatch(resetAnnotationSession());
        }

        return;
    }

    const isSamePresenter = current.presenterId === activeShare.presenterId;
    const isSameSource = current.screenShareParticipantId === activeShare.screenShareParticipantId
        || Boolean(current.sessionId?.startsWith(`${activeShare.sourceName}:`));

    if (current.sessionId && isSamePresenter && isSameSource) {
        return;
    }

    // Presenter or screen-share source changed: reset previous state cleanly.
    liveAnnotationBus.clearAll();
    participantRateBuckets.clear();
    if (snapshotRetryTimer !== undefined) {
        window.clearTimeout(snapshotRetryTimer);
        snapshotRetryTimer = undefined;
    }

    if (activeShare.isLocal) {
        const sessionId = generateAnnotationId(activeShare.sourceName);

        store.dispatch(setAnnotationSession({
            presenterId: activeShare.presenterId,
            screenShareParticipantId: activeShare.screenShareParticipantId,
            sessionId
        }));

        sendAnnotationWireMessage(conference, {
            namespace: SCREEN_ANNOTATION_NAMESPACE,
            presenterId: activeShare.presenterId,
            sessionId,
            sourceName: activeShare.sourceName,
            type: 'session:start'
        }, { allowXmppFallback: true });

        publishRoomMetadataPermissions(store);
    } else {
        const pendingSessionId = `${activeShare.sourceName}:pending:${Date.now()}`;

        store.dispatch(setAnnotationSession({
            presenterId: activeShare.presenterId,
            screenShareParticipantId: activeShare.screenShareParticipantId,
            sessionId: pendingSessionId
        }));

        store.dispatch(requestAnnotationSnapshot());

        // Retry once in case BridgeChannel opened slightly after the virtual participant appeared.
        snapshotRetryTimer = window.setTimeout(() => {
            const latest = store.getState()['features/screen-annotation'];

            if (latest.sessionId === pendingSessionId) {
                store.dispatch(requestAnnotationSnapshot());
            }
        }, 1400);
    }
}

/**
 * Tracks active screen-share transitions (start, stop, presenter switch) across local and remote shares.
 */
StateListenerRegistry.register(
    (state: IReduxState) => {
        const active = getActiveScreenShareInfo(state);
        const conference = getCurrentConference(state);

        return {
            conference,
            isLocal: active?.isLocal ?? false,
            presenterId: active?.presenterId ?? null,
            screenShareParticipantId: active?.screenShareParticipantId ?? null,
            sourceName: active?.sourceName ?? null
        };
    },
    (_val, store) => {
        syncActiveScreenShareLifecycle(store);
    },
    { deepEquals: true }
);

/**
 * Opens or closes the annotation toolbar automatically when local participant's
 * annotation permission or active session state changes.
 */
StateListenerRegistry.register(
    (state: IReduxState) => ({
        allowed: canLocalAnnotate(state) || canManageAnnotationPermissions(state),
        sessionId: state['features/screen-annotation'].sessionId
    }),
    ({ allowed, sessionId }, { dispatch, getState }, prev = { allowed: false, sessionId: null }) => {
        if (!allowed || !sessionId) {
            if (getState()['features/screen-annotation'].isToolbarOpen) {
                dispatch(setAnnotationToolbarOpen(false));
            }

            return;
        }

        if ((!prev.allowed || !prev.sessionId) && !getState()['features/screen-annotation'].isToolbarOpen) {
            dispatch(setAnnotationToolbarOpen(true));
        }
    },
    { deepEquals: true }
);

function handleIncomingWireMessage(store: IStore, participant: any, rawData: unknown): void {
    if (!rawData || typeof rawData !== 'object') {
        return;
    }

    const data = rawData as Partial<ScreenAnnotationWireMessage>;

    if (data.namespace !== SCREEN_ANNOTATION_NAMESPACE || typeof data.type !== 'string') {
        return;
    }

    const state = store.getState();
    const localParticipantId = getLocalParticipant(state)?.id;
    const senderId: string | undefined = participant?.getId?.();

    if (!senderId || senderId === localParticipantId) {
        return;
    }

    const annotationState = state['features/screen-annotation'];
    const activeShare = getActiveScreenShareInfo(state);

    switch (data.type) {
    case 'session:start': {
        if (
            typeof data.sessionId !== 'string'
            || typeof data.presenterId !== 'string'
            || senderId !== data.presenterId
        ) {
            return;
        }

        // Accept if activeShare belongs to this presenter or hasn't finished registering track yet.
        if (activeShare && activeShare.presenterId !== data.presenterId) {
            return;
        }

        liveAnnotationBus.clearAll();
        store.dispatch(setAnnotationSession({
            presenterId: data.presenterId,
            screenShareParticipantId: activeShare?.screenShareParticipantId ?? data.sourceName ?? data.presenterId,
            sessionId: data.sessionId
        }));
        break;
    }

    case 'session:stop': {
        if (
            typeof data.sessionId !== 'string'
            || data.sessionId !== annotationState.sessionId
            || !isParticipantAnnotationManager(state, participant, senderId)
        ) {
            return;
        }

        liveAnnotationBus.clearAll();
        store.dispatch(resetAnnotationSession());
        break;
    }

    case 'snapshot:request': {
        if (!annotationState.sessionId || annotationState.sessionId.includes(':pending:')) {
            return;
        }

        const isPresenter = localParticipantId === annotationState.presenterId;
        const isModeratorFallback = isLocalParticipantModerator(state)
            && !annotationState.presenterId;

        if (!isPresenter && !isModeratorFallback) {
            return;
        }

        const sameSession = data.sessionId === annotationState.sessionId;
        const pendingMatch = typeof data.sessionId === 'string'
            && data.sessionId.includes(':pending:')
            && (data.sourceName ? annotationState.sessionId.startsWith(`${data.sourceName}:`) : true);

        if (sameSession || pendingMatch) {
            sendSnapshotToRequester(store, senderId);
        }
        break;
    }

    case 'snapshot:sync': {
        if (
            typeof data.sessionId !== 'string'
            || typeof data.presenterId !== 'string'
            || !Array.isArray(data.items)
        ) {
            return;
        }

        const syncSessionId = data.sessionId;
        const syncPresenterId = data.presenterId;

        // Only presenter or moderator may supply authoritative state snapshots.
        const authorizedSource = Boolean(participant?.isModerator?.())
            || senderId === syncPresenterId;

        if (!authorizedSource) {
            return;
        }

        if (activeShare && activeShare.presenterId !== syncPresenterId) {
            return;
        }

        const sanitizedItems: AnnotationItem[] = [];

        for (const rawItem of data.items) {
            const rawAuthor = typeof (rawItem as any)?.authorId === 'string'
                ? (rawItem as any).authorId
                : syncPresenterId;
            const clean = sanitizeAnnotationItem(rawItem, rawAuthor, syncSessionId);

            if (clean) {
                sanitizedItems.push(clean);
            }
        }

        batch(() => {
            if (annotationState.sessionId !== syncSessionId) {
                store.dispatch(setAnnotationSession({
                    presenterId: syncPresenterId,
                    screenShareParticipantId:
                        annotationState.screenShareParticipantId ?? activeShare?.screenShareParticipantId ?? syncPresenterId,
                    sessionId: syncSessionId
                }));
            }

            if (isValidPermissionMode(data.permissionMode)) {
                const allowedIds = Array.isArray(data.allowedParticipantIds)
                    ? data.allowedParticipantIds.filter((id): id is string => typeof id === 'string').slice(0, 500)
                    : [];

                store.dispatch(setAnnotationPermissions(data.permissionMode, allowedIds, Date.now()));
            }

            if (sanitizedItems.length || data.chunkIndex === 0) {
                store.dispatch(applySnapshotChunk(sanitizedItems, Number(data.chunkIndex) || 0));
            }
        });
        break;
    }

    case 'permission:update': {
        if (
            typeof data.sessionId !== 'string'
            || data.sessionId !== annotationState.sessionId
            || !isParticipantAnnotationManager(state, participant, senderId)
            || !isValidPermissionMode(data.permissionMode)
        ) {
            return;
        }

        const allowedIds = Array.isArray(data.allowedParticipantIds)
            ? data.allowedParticipantIds.filter((id): id is string => typeof id === 'string').slice(0, 500)
            : [];

        store.dispatch(setAnnotationPermissions(
            data.permissionMode,
            allowedIds,
            Number(data.updatedAt) || Date.now()
        ));
        break;
    }

    case 'stroke:start': {
        if (
            typeof data.sessionId !== 'string'
            || data.sessionId !== annotationState.sessionId
            || typeof data.strokeId !== 'string'
            || !isParticipantAuthorizedToAnnotate(state, participant, senderId)
            || !allowRateLimitedEvent(senderId, 'stream')
        ) {
            return;
        }

        if (data.tool !== 'pen' && data.tool !== 'highlighter') {
            return;
        }

        const points = sanitizePoints(data.points, MAX_POINTS_PER_MESSAGE);

        if (!points.length) {
            return;
        }

        liveAnnotationBus.startRemoteStroke({
            authorId: senderId,
            color: sanitizeColor(data.color),
            id: data.strokeId.slice(0, 128),
            points,
            sessionId: data.sessionId,
            tool: data.tool,
            width: sanitizeStrokeWidth(data.width)
        });
        break;
    }

    case 'stroke:update': {
        if (
            typeof data.sessionId !== 'string'
            || data.sessionId !== annotationState.sessionId
            || typeof data.strokeId !== 'string'
            || !isParticipantAuthorizedToAnnotate(state, participant, senderId)
            || !allowRateLimitedEvent(senderId, 'stream')
        ) {
            return;
        }

        const points = sanitizePoints(data.points, MAX_POINTS_PER_MESSAGE);

        if (!points.length) {
            return;
        }

        liveAnnotationBus.appendRemoteStrokePoints(data.strokeId, senderId, data.sessionId, points);
        break;
    }

    case 'stroke:end': {
        if (
            typeof data.sessionId !== 'string'
            || data.sessionId !== annotationState.sessionId
            || !isParticipantAuthorizedToAnnotate(state, participant, senderId)
            || !allowRateLimitedEvent(senderId, 'commit')
        ) {
            return;
        }

        const clean = sanitizeAnnotationItem(data.item, senderId, data.sessionId);

        if (!clean || clean.kind !== 'stroke') {
            return;
        }

        liveAnnotationBus.finishRemoteStroke(clean.id);
        store.dispatch(addAnnotationItem(clean));
        break;
    }

    case 'item:add': {
        if (
            typeof data.sessionId !== 'string'
            || data.sessionId !== annotationState.sessionId
            || !isParticipantAuthorizedToAnnotate(state, participant, senderId)
            || !allowRateLimitedEvent(senderId, 'commit')
        ) {
            return;
        }

        const clean = sanitizeAnnotationItem(data.item, senderId, data.sessionId);

        if (!clean) {
            return;
        }

        store.dispatch(addAnnotationItem(clean));
        break;
    }

    case 'item:erase': {
        if (
            typeof data.sessionId !== 'string'
            || data.sessionId !== annotationState.sessionId
            || !Array.isArray(data.itemIds)
            || !isParticipantAuthorizedToAnnotate(state, participant, senderId)
            || !allowRateLimitedEvent(senderId, 'commit')
        ) {
            return;
        }

        const isManager = isParticipantAnnotationManager(state, participant, senderId);
        const requestedIds = new Set(data.itemIds.filter((id): id is string => typeof id === 'string').slice(0, 200));
        const allowedToErase = annotationState.items
            .filter(item => requestedIds.has(item.id) && (isManager || item.authorId === senderId))
            .map(item => item.id);

        if (allowedToErase.length) {
            store.dispatch(eraseAnnotationItems(allowedToErase));
        }
        break;
    }

    case 'item:restore': {
        if (
            typeof data.sessionId !== 'string'
            || data.sessionId !== annotationState.sessionId
            || !Array.isArray(data.items)
            || !isParticipantAuthorizedToAnnotate(state, participant, senderId)
            || !allowRateLimitedEvent(senderId, 'commit')
        ) {
            return;
        }

        const isManager = isParticipantAnnotationManager(state, participant, senderId);
        const restored: AnnotationItem[] = [];

        for (const rawItem of data.items.slice(0, 200)) {
            const rawAuthor = typeof (rawItem as any)?.authorId === 'string'
                ? (rawItem as any).authorId
                : senderId;
            const effectiveAuthor = isManager ? rawAuthor : senderId;
            const clean = sanitizeAnnotationItem(rawItem, effectiveAuthor, data.sessionId);

            if (clean) {
                restored.push(clean);
            }
        }

        if (restored.length) {
            store.dispatch(restoreAnnotationItems(restored));
        }
        break;
    }

    case 'annotation:clear': {
        if (
            typeof data.sessionId !== 'string'
            || data.sessionId !== annotationState.sessionId
            || !allowRateLimitedEvent(senderId, 'commit')
        ) {
            return;
        }

        if (data.scope === 'all') {
            if (!isParticipantAnnotationManager(state, participant, senderId)) {
                return;
            }
            liveAnnotationBus.clearAll();
            store.dispatch(clearAnnotations('all'));
        } else if (data.scope === 'own') {
            if (!isParticipantAuthorizedToAnnotate(state, participant, senderId)) {
                return;
            }
            liveAnnotationBus.clearParticipant(senderId);
            store.dispatch(clearAnnotations('own', senderId));
        }
        break;
    }

    case 'laser:move': {
        if (
            typeof data.sessionId !== 'string'
            || data.sessionId !== annotationState.sessionId
            || !isParticipantAuthorizedToAnnotate(state, participant, senderId)
            || !allowRateLimitedEvent(senderId, 'stream')
        ) {
            return;
        }

        const pt = sanitizePoint({ x: data.x, y: data.y });

        if (!pt) {
            return;
        }

        store.dispatch(updateLaserPointer({
            color: sanitizeColor(data.color),
            name: getParticipantDisplayName(state, senderId),
            participantId: senderId,
            updatedAt: Date.now(),
            x: pt.x,
            y: pt.y
        }));
        ensureLaserPruneLoop(store);
        break;
    }

    case 'laser:hide': {
        if (
            typeof data.sessionId !== 'string'
            || data.sessionId !== annotationState.sessionId
        ) {
            return;
        }

        store.dispatch(removeLaserPointer(senderId));
        break;
    }
    }
}

MiddlewareRegistry.register((store: IStore) => next => action => {
    const { dispatch, getState } = store;

    switch (action.type) {
    case CONFERENCE_LEFT: {
        liveAnnotationBus.clearAll();
        participantRateBuckets.clear();
        clearTimers();
        dispatch(resetAnnotationSession());

        return next(action);
    }

    case CONFERENCE_JOINED:
    case DATA_CHANNEL_OPENED: {
        const result = next(action);
        const state = getState();
        const annotationState = state['features/screen-annotation'];
        const activeShare = getActiveScreenShareInfo(state);

        if (activeShare && annotationState.sessionId) {
            if (activeShare.isLocal && !annotationState.sessionId.includes(':pending:')) {
                const conference = getCurrentConference(state);

                sendAnnotationWireMessage(conference, {
                    namespace: SCREEN_ANNOTATION_NAMESPACE,
                    presenterId: activeShare.presenterId,
                    sessionId: annotationState.sessionId,
                    sourceName: activeShare.sourceName,
                    type: 'session:start'
                }, { allowXmppFallback: true });
            } else if (!activeShare.isLocal) {
                dispatch(requestAnnotationSnapshot());
            }
        }

        return result;
    }

    case PARTICIPANT_LEFT: {
        const leftId = action.participant?.id;

        if (leftId) {
            liveAnnotationBus.clearParticipant(leftId);
            participantRateBuckets.delete(leftId);
            dispatch(removeLaserPointer(leftId));
        }

        return next(action);
    }

    case UPDATE_CONFERENCE_METADATA: {
        const result = next(action);
        const meta = action.metadata?.[SCREEN_ANNOTATION_METADATA_KEY];

        if (meta && isValidPermissionMode(meta.permissionMode)) {
            const state = getState();
            const current = state['features/screen-annotation'];
            const updatedAt = Number(meta.updatedAt) || 0;

            if (updatedAt >= current.permissionUpdatedAt) {
                const allowedIds = Array.isArray(meta.allowedParticipantIds)
                    ? meta.allowedParticipantIds.filter((id: unknown): id is string => typeof id === 'string')
                    : [];

                dispatch(setAnnotationPermissions(meta.permissionMode, allowedIds, updatedAt));
            }
        }

        return result;
    }

    case ENDPOINT_MESSAGE_RECEIVED: {
        handleIncomingWireMessage(store, action.participant, action.data);

        return next(action);
    }

    case REQUEST_ANNOTATION_SNAPSHOT: {
        const state = getState();
        const conference = getCurrentConference(state);
        const annotationState = state['features/screen-annotation'];
        const activeShare = getActiveScreenShareInfo(state);

        if (conference && annotationState.sessionId && activeShare && !activeShare.isLocal) {
            sendAnnotationWireMessage(conference, {
                namespace: SCREEN_ANNOTATION_NAMESPACE,
                sessionId: annotationState.sessionId,
                sourceName: activeShare.sourceName,
                type: 'snapshot:request'
            }, {
                allowXmppFallback: true,
                to: activeShare.presenterId
            });
        }

        return next(action);
    }

    case BROADCAST_STROKE_START: {
        const state = getState();
        const conference = getCurrentConference(state);

        if (conference && canLocalAnnotate(state)) {
            sendAnnotationWireMessage(conference, {
                color: action.color,
                namespace: SCREEN_ANNOTATION_NAMESPACE,
                points: action.points,
                sessionId: action.sessionId,
                strokeId: action.strokeId,
                tool: action.tool,
                type: 'stroke:start',
                width: action.width
            }, { allowXmppFallback: false });
        }

        return next(action);
    }

    case BROADCAST_STROKE_UPDATE: {
        const state = getState();
        const conference = getCurrentConference(state);

        if (conference && canLocalAnnotate(state)) {
            sendAnnotationWireMessage(conference, {
                namespace: SCREEN_ANNOTATION_NAMESPACE,
                points: action.points,
                sessionId: action.sessionId,
                strokeId: action.strokeId,
                type: 'stroke:update'
            }, { allowXmppFallback: false });
        }

        return next(action);
    }

    case BROADCAST_STROKE_END: {
        const state = getState();
        const conference = getCurrentConference(state);

        if (conference && canLocalAnnotate(state)) {
            batch(() => {
                dispatch(addAnnotationItem(action.item));
                dispatch(pushAnnotationHistory({ items: [ action.item ], kind: 'add' }));
            });

            sendAnnotationWireMessage(conference, {
                item: action.item,
                namespace: SCREEN_ANNOTATION_NAMESPACE,
                sessionId: action.item.sessionId,
                type: 'stroke:end'
            }, { allowXmppFallback: true });
        }

        return next(action);
    }

    case BROADCAST_ITEM_ADD: {
        const state = getState();
        const conference = getCurrentConference(state);

        if (conference && canLocalAnnotate(state)) {
            batch(() => {
                dispatch(addAnnotationItem(action.item));
                dispatch(pushAnnotationHistory({ items: [ action.item ], kind: 'add' }));
            });

            sendAnnotationWireMessage(conference, {
                item: action.item,
                namespace: SCREEN_ANNOTATION_NAMESPACE,
                sessionId: action.item.sessionId,
                type: 'item:add'
            }, { allowXmppFallback: true });
        }

        return next(action);
    }

    case BROADCAST_ITEM_ERASE: {
        const state = getState();
        const conference = getCurrentConference(state);

        if (conference && canLocalAnnotate(state) && action.itemIds?.length) {
            batch(() => {
                dispatch(eraseAnnotationItems(action.itemIds));
                if (action.erasedItems?.length) {
                    dispatch(pushAnnotationHistory({ items: action.erasedItems, kind: 'erase' }));
                }
            });

            sendAnnotationWireMessage(conference, {
                itemIds: action.itemIds,
                namespace: SCREEN_ANNOTATION_NAMESPACE,
                sessionId: action.sessionId,
                type: 'item:erase'
            }, { allowXmppFallback: true });
        }

        return next(action);
    }

    case BROADCAST_CLEAR_ANNOTATIONS: {
        const state = getState();
        const conference = getCurrentConference(state);
        const annotationState = state['features/screen-annotation'];
        const localId = getLocalParticipant(state)?.id;
        const isManager = canManageAnnotationPermissions(state);
        const scope = action.scope === 'all' && isManager ? 'all' : 'own';

        if (!conference || !annotationState.sessionId || (!canLocalAnnotate(state) && !isManager)) {
            return next(action);
        }

        const affectedItems = scope === 'all'
            ? annotationState.items
            : annotationState.items.filter(item => item.authorId === localId);

        if (affectedItems.length) {
            batch(() => {
                if (scope === 'all') {
                    liveAnnotationBus.clearAll();
                } else if (localId) {
                    liveAnnotationBus.clearParticipant(localId);
                }
                dispatch(clearAnnotations(scope, localId));
                dispatch(pushAnnotationHistory({ items: affectedItems, kind: 'clear' }));
            });

            sendAnnotationWireMessage(conference, {
                namespace: SCREEN_ANNOTATION_NAMESPACE,
                scope,
                sessionId: annotationState.sessionId,
                type: 'annotation:clear'
            }, { allowXmppFallback: true });
        }

        return next(action);
    }

    case UNDO_ANNOTATION: {
        const state = getState();
        const conference = getCurrentConference(state);
        const annotationState = state['features/screen-annotation'];
        const top = annotationState.undoStack[annotationState.undoStack.length - 1];

        if (!top || !annotationState.sessionId) {
            return next(action);
        }

        const result = next(action);

        if (top.kind === 'add') {
            const ids = top.items.map(i => i.id);

            dispatch(eraseAnnotationItems(ids));
            sendAnnotationWireMessage(conference, {
                itemIds: ids,
                namespace: SCREEN_ANNOTATION_NAMESPACE,
                sessionId: annotationState.sessionId,
                type: 'item:erase'
            }, { allowXmppFallback: true });
        } else if (top.kind === 'erase' || top.kind === 'clear') {
            dispatch(restoreAnnotationItems(top.items));
            sendAnnotationWireMessage(conference, {
                items: top.items,
                namespace: SCREEN_ANNOTATION_NAMESPACE,
                sessionId: annotationState.sessionId,
                type: 'item:restore'
            }, { allowXmppFallback: true });
        }

        return result;
    }

    case REDO_ANNOTATION: {
        const state = getState();
        const conference = getCurrentConference(state);
        const annotationState = state['features/screen-annotation'];
        const top = annotationState.redoStack[annotationState.redoStack.length - 1];

        if (!top || !annotationState.sessionId) {
            return next(action);
        }

        const result = next(action);

        if (top.kind === 'add') {
            dispatch(restoreAnnotationItems(top.items));
            sendAnnotationWireMessage(conference, {
                items: top.items,
                namespace: SCREEN_ANNOTATION_NAMESPACE,
                sessionId: annotationState.sessionId,
                type: 'item:restore'
            }, { allowXmppFallback: true });
        } else if (top.kind === 'erase' || top.kind === 'clear') {
            const ids = top.items.map(i => i.id);

            dispatch(eraseAnnotationItems(ids));
            sendAnnotationWireMessage(conference, {
                itemIds: ids,
                namespace: SCREEN_ANNOTATION_NAMESPACE,
                sessionId: annotationState.sessionId,
                type: 'item:erase'
            }, { allowXmppFallback: true });
        }

        return result;
    }

    case BROADCAST_LASER_MOVE: {
        const state = getState();
        const conference = getCurrentConference(state);
        const annotationState = state['features/screen-annotation'];
        const localParticipant = getLocalParticipant(state);

        if (conference && annotationState.sessionId && localParticipant?.id && canLocalAnnotate(state)) {
            dispatch(updateLaserPointer({
                color: action.color,
                name: localParticipant.name,
                participantId: localParticipant.id,
                updatedAt: Date.now(),
                x: action.x,
                y: action.y
            }));
            ensureLaserPruneLoop(store);

            sendAnnotationWireMessage(conference, {
                color: action.color,
                namespace: SCREEN_ANNOTATION_NAMESPACE,
                sessionId: annotationState.sessionId,
                type: 'laser:move',
                x: action.x,
                y: action.y
            }, { allowXmppFallback: false });
        }

        return next(action);
    }

    case BROADCAST_LASER_HIDE: {
        const state = getState();
        const conference = getCurrentConference(state);
        const annotationState = state['features/screen-annotation'];
        const localId = getLocalParticipant(state)?.id;

        if (localId) {
            dispatch(removeLaserPointer(localId));
        }

        if (conference && annotationState.sessionId) {
            sendAnnotationWireMessage(conference, {
                namespace: SCREEN_ANNOTATION_NAMESPACE,
                sessionId: annotationState.sessionId,
                type: 'laser:hide'
            }, { allowXmppFallback: false });
        }

        return next(action);
    }

    case UPDATE_ANNOTATION_PERMISSION_POLICY: {
        const state = getState();
        const conference = getCurrentConference(state);
        const annotationState = state['features/screen-annotation'];

        if (!canManageAnnotationPermissions(state) || !annotationState.sessionId) {
            return next(action);
        }

        const updatedAt = Date.now();
        const allowedIds = Array.isArray(action.allowedParticipantIds)
            ? action.allowedParticipantIds.filter((id: unknown): id is string => typeof id === 'string')
            : [];

        dispatch(setAnnotationPermissions(action.permissionMode, allowedIds, updatedAt));
        publishRoomMetadataPermissions(store);

        sendAnnotationWireMessage(conference, {
            allowedParticipantIds: allowedIds,
            namespace: SCREEN_ANNOTATION_NAMESPACE,
            permissionMode: action.permissionMode,
            sessionId: annotationState.sessionId,
            type: 'permission:update',
            updatedAt
        }, { allowXmppFallback: true });

        return next(action);
    }
    }

    return next(action);
});
