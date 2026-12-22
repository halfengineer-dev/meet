import { applyMiddleware, combineReducers, createStore } from 'redux';
import { describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
    (globalThis as any).interfaceConfig = {
        LANG_DETECTION: false
    };
    (globalThis as any).config = {};
    (globalThis as any).APP = {
        API: {
            notifyAudioOrVideoSharingToggled: () => undefined,
            notifyLargeVideoVisibilityChanged: () => undefined
        },
        conference: {},
        store: {}
    };
    if (typeof globalThis.window === 'undefined') {
        (globalThis as any).window = globalThis;
    }
    if (!(globalThis.window as any).location) {
        (globalThis.window as any).location = { href: 'https://faceonn.test/room', search: '' };
    }
    if (typeof (globalThis.window as any).addEventListener !== 'function') {
        (globalThis.window as any).addEventListener = () => undefined;
        (globalThis.window as any).removeEventListener = () => undefined;
    }
});

vi.mock('../../../../modules/UI/videolayout/VideoLayout', () => ({
    default: {
        updateLargeVideo: () => undefined
    }
}));

vi.mock('../../../../modules/UI/videolayout/LargeVideoManager', () => ({
    default: class {}
}));

vi.mock('../../base/i18n/i18next', () => ({
    default: {
        t: (key: string, opts?: any) => (opts?.name ? `${opts.name}'s screen` : key)
    }
}));

vi.mock('../../base/lib-jitsi-meet/_', () => ({
    default: {
        analytics: { sendEvent: () => undefined },
        constants: { recording: {}, transcriptionStatus: {} },
        errors: {
            conference: {},
            connection: {},
            track: {}
        },
        events: {
            conference: {},
            connection: {},
            track: {}
        },
        util: {
            browser: {
                isElectron: () => false
            }
        }
    }
}));

vi.mock('../../base/lib-jitsi-meet', () => {
    const browserMock = new Proxy({
        isChrome: () => true,
        isChromiumBased: () => true,
        isElectron: () => false,
        isFirefox: () => false,
        isOpera: () => false,
        isReactNative: () => false,
        isSafari: () => false,
        isWebKitBased: () => false
    }, {
        get(target: any, prop: string) {
            return prop in target ? target[prop] : () => false;
        }
    });

    const jitsiMeetJsMock = {
        analytics: { sendEvent: () => undefined },
        constants: { recording: {}, transcriptionStatus: {} },
        errors: {
            conference: {},
            connection: {},
            track: {}
        },
        events: {
            conference: {},
            connection: {},
            track: {}
        },
        util: {
            browser: browserMock
        }
    };

    return {
        JitsiConferenceErrors: {},
        JitsiConferenceEvents: {},
        JitsiConnectionErrors: {},
        JitsiParticipantConnectionStatus: {},
        JitsiRecordingConstants: {
            mode: { FILE: 'file', STREAM: 'stream' },
            status: { OFF: 'off', ON: 'on', PENDING: 'pending' }
        },
        JitsiTrackErrors: {},
        JitsiTrackEvents: {},
        JitsiTranscriptionStatus: { OFF: 'off', ON: 'on' },
        analytics: jitsiMeetJsMock.analytics,
        browser: browserMock,
        default: jitsiMeetJsMock
    };
});

import {
    CONFERENCE_JOINED,
    CONFERENCE_LEFT,
    DATA_CHANNEL_OPENED,
    ENDPOINT_MESSAGE_RECEIVED
} from '../../base/conference/actionTypes';
import { VIDEO_TYPE } from '../../base/media/constants';
import { PARTICIPANT_LEFT } from '../../base/participants/actionTypes';
import { PARTICIPANT_ROLE } from '../../base/participants/constants';
import { FakeParticipant } from '../../base/participants/types';
import MiddlewareRegistry from '../../base/redux/MiddlewareRegistry';
import ReducerRegistry from '../../base/redux/ReducerRegistry';
import StateListenerRegistry from '../../base/redux/StateListenerRegistry';
import '../reducer';
import {
    broadcastClearAnnotations,
    broadcastItemAdd,
    broadcastItemErase,
    broadcastLaserMove,
    broadcastStrokeEnd,
    broadcastStrokeStart,
    broadcastStrokeUpdate,
    redoAnnotation,
    setAnnotationColor,
    setAnnotationToolbarOpen,
    undoAnnotation,
    updateAnnotationPermissionPolicy
} from '../actions';
import { AnnotationCanvasRenderer } from '../engine/AnnotationCanvasRenderer';
import {
    canLocalAnnotate,
    canManageAnnotationPermissions,
    getVisibleVideoContentRect,
    normalizedToCanvasPoint,
    sanitizeAnnotationItem,
    sanitizeColor,
    sanitizePoints
} from '../functions';
import { liveAnnotationBus } from '../liveAnnotationBus';
import { AnnotationItem, IVideoContentRect } from '../types';

// Isolate MiddlewareRegistry and StateListenerRegistry to screen-annotation for deterministic testing.
(MiddlewareRegistry as any)._elements = [];
(StateListenerRegistry as any)._selectorListeners = new Set();
await import('../middleware');

/**
 * Creates an in-memory multi-participant conference hub simulating Jitsi's
 * BridgeChannel (`sendEndpointMessage`) and XMPP MUC fallback (`sendMessage`).
 *
 * @returns {Object}
 */
function createConferenceHub() {
    const nodes = new Map<string, {
        isModerator: boolean;
        store: any;
    }>();

    function createConferenceFor(localId: string, isModerator: boolean, bridgeOpen = true) {
        let _bridgeOpen = bridgeOpen;

        return {
            setBridgeOpen(open: boolean) {
                _bridgeOpen = open;
            },
            getMetadataHandler: () => ({
                isSupported: () => false,
                setMetadata: vi.fn()
            }),
            sendEndpointMessage(to: string, payload: any) {
                if (!_bridgeOpen) {
                    throw new Error('BridgeChannel has not been initialized yet');
                }
                deliver(localId, isModerator, to, payload);
            },
            sendMessage(payload: any, to: string, _sendThroughBridge: boolean) {
                deliver(localId, isModerator, to, payload);
            }
        };
    }

    function deliver(fromId: string, fromModerator: boolean, to: string, payload: any) {
        const senderObj = {
            getId: () => fromId,
            isModerator: () => fromModerator
        };

        for (const [ targetId, node ] of nodes.entries()) {
            if (targetId === fromId) {
                continue;
            }
            if (to && targetId !== to) {
                continue;
            }
            node.store.dispatch({
                type: ENDPOINT_MESSAGE_RECEIVED,
                participant: senderObj,
                data: JSON.parse(JSON.stringify(payload))
            });
        }
    }

    function createParticipantStore({
        id,
        name,
        role,
        bridgeOpen = true
    }: {
        bridgeOpen?: boolean;
        id: string;
        name: string;
        role: string;
    }) {
        const isModerator = role === PARTICIPANT_ROLE.MODERATOR;
        const conference = createConferenceFor(id, isModerator, bridgeOpen);

        const initialBaseState = {
            localId: id,
            name,
            role,
            conference,
            participants: new Map<string, any>(),
            localScreenShare: undefined as any,
            largeVideoId: undefined as string | undefined,
            tracks: [] as any[],
            remoteScreenShares: [] as string[]
        };

        // Minimal mock slices required by screen-annotation selectors & middleware.
        const mockBaseConference = (state: any = { conference, dataChannelOpen: bridgeOpen, metadata: {} }, action: any) => {
            if (action.type === 'MOCK_SET_CONFERENCE') {
                return { ...state, conference: action.conference };
            }

            return state;
        };
        const mockParticipants = (state: any = {
            local: { id, local: true, name, role },
            localScreenShare: initialBaseState.localScreenShare,
            remote: initialBaseState.participants,
            fakeParticipants: new Map()
        }, action: any) => {
            if (action.type === 'MOCK_SET_PARTICIPANTS') {
                return { ...state, ...action.patch };
            }

            return state;
        };
        const mockTracks = (state: any[] = [], action: any) => {
            if (action.type === 'MOCK_SET_TRACKS') {
                return action.tracks;
            }

            return state;
        };
        const mockLargeVideo = (state: any = { participantId: undefined, seeWhatIsBeingShared: false }, action: any) => {
            if (action.type === 'MOCK_SET_LARGE_VIDEO') {
                return { ...state, ...action.patch };
            }

            return state;
        };
        const mockVideoLayout = (state: any = { currentLayout: 'stage', remoteScreenShares: [] }, action: any) => {
            if (action.type === 'MOCK_SET_VIDEO_LAYOUT') {
                return { ...state, ...action.patch };
            }

            return state;
        };
        const mockBaseConfig = (state: any = {
            defaultLocalDisplayName: 'Me',
            defaultRemoteDisplayName: 'Participant'
        }) => state;
        const mockVisitors = (state: any = { iAmVisitor: false }) => state;

        const annotationReducer = ReducerRegistry._elements['features/screen-annotation'];
        const rootReducer = combineReducers({
            'features/base/conference': mockBaseConference,
            'features/base/config': mockBaseConfig,
            'features/base/participants': mockParticipants,
            'features/base/tracks': mockTracks,
            'features/large-video': mockLargeVideo,
            'features/screen-annotation': annotationReducer,
            'features/video-layout': mockVideoLayout,
            'features/visitors': mockVisitors
        });

        const middlewares = [
            ...MiddlewareRegistry._elements
        ];

        const store = createStore(rootReducer, applyMiddleware(...middlewares));

        StateListenerRegistry.subscribe(store);

        nodes.set(id, { isModerator, store });

        return { conference, store };
    }

    function setScreenShare(activePresenterId: string | null, sourceName = `${activePresenterId}-v1`) {
        for (const [ id, node ] of nodes.entries()) {
            const isLocal = activePresenterId === id;
            const remoteMap = new Map<string, any>();

            for (const [ otherId, otherNode ] of nodes.entries()) {
                if (otherId !== id) {
                    remoteMap.set(otherId, {
                        id: otherId,
                        name: otherId,
                        role: otherNode.isModerator ? PARTICIPANT_ROLE.MODERATOR : PARTICIPANT_ROLE.PARTICIPANT
                    });
                }
            }

            if (activePresenterId) {
                const fakeType = isLocal ? FakeParticipant.LocalScreenShare : FakeParticipant.RemoteScreenShare;
                const ssParticipant = {
                    fakeParticipant: fakeType,
                    id: sourceName,
                    name: `${activePresenterId}'s screen`
                };

                if (!isLocal) {
                    remoteMap.set(sourceName, ssParticipant);
                }

                node.store.dispatch({
                    type: 'MOCK_SET_PARTICIPANTS',
                    patch: {
                        localScreenShare: isLocal ? ssParticipant : undefined,
                        remote: remoteMap
                    }
                });
                node.store.dispatch({
                    type: 'MOCK_SET_TRACKS',
                    tracks: [
                        {
                            jitsiTrack: {
                                getSourceName: () => sourceName,
                                isMuted: () => false
                            },
                            local: isLocal,
                            muted: false,
                            participantId: isLocal ? id : sourceName,
                            videoType: VIDEO_TYPE.DESKTOP
                        }
                    ]
                });
                node.store.dispatch({
                    type: 'MOCK_SET_VIDEO_LAYOUT',
                    patch: {
                        remoteScreenShares: isLocal ? [] : [ sourceName ]
                    }
                });
                node.store.dispatch({
                    type: 'MOCK_SET_LARGE_VIDEO',
                    patch: {
                        participantId: sourceName
                    }
                });
            } else {
                node.store.dispatch({
                    type: 'MOCK_SET_PARTICIPANTS',
                    patch: {
                        localScreenShare: undefined,
                        remote: remoteMap
                    }
                });
                node.store.dispatch({
                    type: 'MOCK_SET_TRACKS',
                    tracks: []
                });
                node.store.dispatch({
                    type: 'MOCK_SET_VIDEO_LAYOUT',
                    patch: {
                        remoteScreenShares: []
                    }
                });
                node.store.dispatch({
                    type: 'MOCK_SET_LARGE_VIDEO',
                    patch: {
                        participantId: undefined
                    }
                });
            }
        }
    }

    return { createParticipantStore, nodes, setScreenShare };
}

describe('Screen Annotation Core Engine & Coordinate Mapping', () => {
    it('computes visible video content rect accurately under object-fit: contain letterboxing', () => {
        const fakeContainer = {
            getBoundingClientRect: () => ({ height: 600, left: 0, top: 0, width: 1000 })
        } as unknown as HTMLElement;

        // 16:9 video (1920x1080) inside 1000x600 container -> width-constrained? 1000/600=1.666 < 1.777
        // So contentWidth=1000, contentHeight=562.5, top offset = 18.75.
        const fakeVideoContain = {
            getBoundingClientRect: () => ({ height: 600, left: 0, top: 0, width: 1000 }),
            videoHeight: 1080,
            videoWidth: 1920
        } as unknown as HTMLVideoElement;

        const origGetComputedStyle = globalThis.getComputedStyle;

        globalThis.getComputedStyle = (() => ({ objectFit: 'contain' })) as any;
        const rect = getVisibleVideoContentRect(fakeVideoContain, fakeContainer)!;

        expect(rect).not.toBeNull();
        expect(rect.contentWidth).toBeCloseTo(1000, 1);
        expect(rect.contentHeight).toBeCloseTo(562.5, 1);
        expect(rect.top).toBeCloseTo(18.75, 1);
        expect(rect.left).toBeCloseTo(0, 1);

        // Center normalized point (0.5, 0.5) maps to center of visible video content.
        const center = normalizedToCanvasPoint({ x: 0.5, y: 0.5 }, rect);

        expect(center.x).toBeCloseTo(500, 1);
        expect(center.y).toBeCloseTo(281.25, 1);

        globalThis.getComputedStyle = origGetComputedStyle;
    });

    it('computes visible video content rect and crop offset under object-fit: cover', () => {
        const fakeContainer = {
            getBoundingClientRect: () => ({ height: 600, left: 0, top: 0, width: 800 })
        } as unknown as HTMLElement;
        const fakeVideoCover = {
            getBoundingClientRect: () => ({ height: 600, left: 0, top: 0, width: 800 }),
            videoHeight: 1080,
            videoWidth: 1920
        } as unknown as HTMLVideoElement;

        const origGetComputedStyle = globalThis.getComputedStyle;

        globalThis.getComputedStyle = (() => ({ objectFit: 'cover' })) as any;
        const rect = getVisibleVideoContentRect(fakeVideoCover, fakeContainer)!;

        expect(rect.renderedHeight).toBeCloseTo(600, 1);
        expect(rect.renderedWidth).toBeCloseTo(600 * (1920 / 1080), 1);
        expect(rect.cropX).toBeGreaterThan(100);
        expect(rect.cropY).toBe(0);

        globalThis.getComputedStyle = origGetComputedStyle;
    });

    it('renders strokes, highlighters, shapes, and text via Canvas 2D and hit-tests for eraser', () => {
        const calls: string[] = [];
        const ctx = {
            arc: (...args: any[]) => calls.push(`arc:${args.length}`),
            beginPath: () => calls.push('beginPath'),
            clearRect: () => calls.push('clearRect'),
            closePath: () => calls.push('closePath'),
            ellipse: () => calls.push('ellipse'),
            fill: () => calls.push('fill'),
            fillText: (txt: string) => calls.push(`fillText:${txt}`),
            lineTo: () => calls.push('lineTo'),
            moveTo: () => calls.push('moveTo'),
            quadraticCurveTo: () => calls.push('quadraticCurveTo'),
            restore: () => calls.push('restore'),
            save: () => calls.push('save'),
            stroke: () => calls.push('stroke'),
            strokeRect: () => calls.push('strokeRect')
        } as unknown as CanvasRenderingContext2D;

        const rect: IVideoContentRect = {
            contentHeight: 720,
            contentWidth: 1280,
            cropX: 0,
            cropY: 0,
            height: 720,
            left: 0,
            renderedHeight: 720,
            renderedWidth: 1280,
            top: 0,
            width: 1280
        };

        const items: AnnotationItem[] = [
            {
                authorId: 'userA',
                color: '#FF3B30',
                createdAt: 1,
                id: 's1',
                kind: 'stroke',
                points: [ { x: 0.1, y: 0.1 }, { x: 0.3, y: 0.3 }, { x: 0.5, y: 0.2 } ],
                sessionId: 'sess-1',
                tool: 'pen',
                width: 4
            },
            {
                authorId: 'userA',
                color: '#FFD60A',
                createdAt: 2,
                id: 'h1',
                kind: 'stroke',
                points: [ { x: 0.2, y: 0.5 }, { x: 0.4, y: 0.5 } ],
                sessionId: 'sess-1',
                tool: 'highlighter',
                width: 6
            },
            {
                authorId: 'userA',
                color: '#0A84FF',
                createdAt: 3,
                end: { x: 0.8, y: 0.8 },
                id: 'sh1',
                kind: 'shape',
                sessionId: 'sess-1',
                start: { x: 0.6, y: 0.6 },
                tool: 'arrow',
                width: 4
            },
            {
                authorId: 'userA',
                color: '#FFFFFF',
                createdAt: 4,
                fontSize: 24,
                id: 't1',
                kind: 'text',
                position: { x: 0.4, y: 0.7 },
                sessionId: 'sess-1',
                text: 'Hello Faceonn'
            }
        ];

        AnnotationCanvasRenderer.renderScene(ctx, rect, items, [], null);

        expect(calls).toContain('quadraticCurveTo');
        expect(calls).toContain('fillText:Hello Faceonn');
        expect(calls).toContain('stroke');

        const strokeHit = AnnotationCanvasRenderer.hitTest({ x: 0.3, y: 0.5 }, items, rect);

        expect(strokeHit.map(i => i.id)).toContain('h1');

        const textHit = AnnotationCanvasRenderer.hitTest({ x: 0.42, y: 0.71 }, items, rect);

        expect(textHit.map(i => i.id)).toContain('t1');
    });
});

describe('Multi-Participant Synchronization, Permissions, Undo/Redo & Lifecycle (Tests A-G)', () => {
    it('Test A, B, C, D, E, G: full collaborative flow across presenter, participants, permissions, undo/redo, lifecycle, and reconnect', () => {
        const hub = createConferenceHub();
        const userA = hub.createParticipantStore({
            id: 'userA',
            name: 'Presenter A',
            role: PARTICIPANT_ROLE.MODERATOR
        });
        const userB = hub.createParticipantStore({
            id: 'userB',
            name: 'Participant B',
            role: PARTICIPANT_ROLE.PARTICIPANT
        });

        // Test A: User A starts screen share -> session created & toolbar opens automatically.
        hub.setScreenShare('userA', 'userA-v1');

        const stateA1 = userA.store.getState()['features/screen-annotation'];
        const stateB1 = userB.store.getState()['features/screen-annotation'];

        expect(stateA1.sessionId).toBeTruthy();
        expect(stateA1.isToolbarOpen).toBe(true);
        expect(stateB1.sessionId).toBe(stateA1.sessionId);
        // Presenter-only by default -> User B cannot annotate yet.
        expect(canLocalAnnotate(userB.store.getState())).toBe(false);
        expect(stateB1.isToolbarOpen).toBe(false);

        // User A streams and commits a pen stroke + ellipse.
        const strokeIdA = 'userA:1';

        userA.store.dispatch(broadcastStrokeStart({
            color: '#FF3B30',
            points: [ { x: 0.1, y: 0.1 } ],
            sessionId: stateA1.sessionId!,
            strokeId: strokeIdA,
            tool: 'pen',
            width: 4
        }));
        userA.store.dispatch(broadcastStrokeUpdate({
            points: [ { x: 0.2, y: 0.2 } ],
            sessionId: stateA1.sessionId!,
            strokeId: strokeIdA
        }));
        expect(liveAnnotationBus.getRemoteStrokes(stateB1.sessionId).length).toBe(1);

        userA.store.dispatch(broadcastStrokeEnd({
            authorId: 'userA',
            color: '#FF3B30',
            createdAt: 100,
            id: strokeIdA,
            kind: 'stroke',
            points: [ { x: 0.1, y: 0.1 }, { x: 0.2, y: 0.2 } ],
            sessionId: stateA1.sessionId!,
            tool: 'pen',
            width: 4
        }));

        userA.store.dispatch(setAnnotationColor('#0A84FF'));
        userA.store.dispatch(broadcastItemAdd({
            authorId: 'userA',
            color: '#0A84FF',
            createdAt: 200,
            end: { x: 0.6, y: 0.6 },
            id: 'userA:shape1',
            kind: 'shape',
            sessionId: stateA1.sessionId!,
            start: { x: 0.4, y: 0.4 },
            tool: 'ellipse',
            width: 4
        }));

        expect(userB.store.getState()['features/screen-annotation'].items).toHaveLength(2);
        expect(userB.store.getState()['features/screen-annotation'].items[1].color).toBe('#0A84FF');

        // Test B: User A enables participant annotation -> User B & User C can annotate.
        userA.store.dispatch(updateAnnotationPermissionPolicy('all_participants', []));
        expect(canLocalAnnotate(userB.store.getState())).toBe(true);
        expect(userB.store.getState()['features/screen-annotation'].isToolbarOpen).toBe(true);

        userB.store.dispatch(broadcastItemAdd({
            authorId: 'userB',
            color: '#30D158',
            createdAt: 300,
            fontSize: 22,
            id: 'userB:text1',
            kind: 'text',
            position: { x: 0.5, y: 0.5 },
            sessionId: stateA1.sessionId!,
            text: 'Look here'
        }));

        expect(userA.store.getState()['features/screen-annotation'].items.map((i: AnnotationItem) => i.id)).toContain('userB:text1');

        // Test D: User A performs Undo -> only User A's last item ('userA:shape1') disappears; User B's text remains!
        userA.store.dispatch(undoAnnotation());
        const afterUndoA = userA.store.getState()['features/screen-annotation'].items.map((i: AnnotationItem) => i.id);
        const afterUndoB = userB.store.getState()['features/screen-annotation'].items.map((i: AnnotationItem) => i.id);

        expect(afterUndoA).toEqual([ strokeIdA, 'userB:text1' ]);
        expect(afterUndoB).toEqual([ strokeIdA, 'userB:text1' ]);

        // User A performs Redo -> 'userA:shape1' is restored for everyone!
        userA.store.dispatch(redoAnnotation());
        expect(userB.store.getState()['features/screen-annotation'].items.map((i: AnnotationItem) => i.id)).toEqual([
            strokeIdA,
            'userA:shape1',
            'userB:text1'
        ]);

        // Test G: Late joiner User C joins mid-session -> receives full snapshot without duplicates!
        const userC = hub.createParticipantStore({
            id: 'userC',
            name: 'Late Joiner C',
            role: PARTICIPANT_ROLE.PARTICIPANT
        });

        hub.setScreenShare('userA', 'userA-v1');
        const stateC1 = userC.store.getState()['features/screen-annotation'];

        expect(stateC1.sessionId).toBe(stateA1.sessionId);
        expect(stateC1.items).toHaveLength(3);
        expect(stateC1.permissionMode).toBe('all_participants');

        // Reconnect simulation: DATA_CHANNEL_OPENED triggers snapshot resync without duplicating strokes.
        userC.store.dispatch({ type: DATA_CHANNEL_OPENED });
        expect(userC.store.getState()['features/screen-annotation'].items).toHaveLength(3);

        // Laser pointer: transient, never saved to items.
        userA.store.dispatch(broadcastLaserMove(0.3, 0.4, '#FF3B30'));
        expect(userB.store.getState()['features/screen-annotation'].laserPointers.userA).toBeTruthy();
        expect(userB.store.getState()['features/screen-annotation'].items).toHaveLength(3);

        // Test C: User A disables participant annotation -> User B can no longer draw, AND spoofed packets are rejected!
        userA.store.dispatch(updateAnnotationPermissionPolicy('presenter_only', []));
        expect(canLocalAnnotate(userB.store.getState())).toBe(false);
        expect(userB.store.getState()['features/screen-annotation'].isToolbarOpen).toBe(false);

        // Spoofed attempt by User B to add an item or escalate permissions at receiver layer:
        userA.store.dispatch({
            type: ENDPOINT_MESSAGE_RECEIVED,
            participant: { getId: () => 'userB', isModerator: () => false },
            data: {
                namespace: 'faceonn.screen-annotation',
                sessionId: stateA1.sessionId,
                type: 'permission:update',
                permissionMode: 'all_participants',
                allowedParticipantIds: [],
                updatedAt: Date.now()
            }
        });
        expect(userA.store.getState()['features/screen-annotation'].permissionMode).toBe('presenter_only');

        userA.store.dispatch({
            type: ENDPOINT_MESSAGE_RECEIVED,
            participant: { getId: () => 'userB', isModerator: () => false },
            data: {
                namespace: 'faceonn.screen-annotation',
                sessionId: stateA1.sessionId,
                type: 'item:add',
                item: {
                    authorId: 'userA', // Spoofed authorId
                    color: '#FF3B30',
                    createdAt: Date.now(),
                    id: 'spoofed-1',
                    kind: 'text',
                    position: { x: 0.2, y: 0.2 },
                    sessionId: stateA1.sessionId,
                    text: 'Hacked'
                }
            }
        });
        expect(userA.store.getState()['features/screen-annotation'].items.find((i: AnnotationItem) => i.id === 'spoofed-1')).toBeUndefined();

        // User A clears all annotations -> everyone sees 0 items.
        userA.store.dispatch(broadcastClearAnnotations('all'));
        expect(userA.store.getState()['features/screen-annotation'].items).toHaveLength(0);
        expect(userB.store.getState()['features/screen-annotation'].items).toHaveLength(0);
        expect(userC.store.getState()['features/screen-annotation'].items).toHaveLength(0);

        // Close toolbar without ending screen sharing or meeting.
        userA.store.dispatch(setAnnotationToolbarOpen(false));
        expect(userA.store.getState()['features/screen-annotation'].isToolbarOpen).toBe(false);
        expect(userA.store.getState()['features/screen-annotation'].sessionId).toBe(stateA1.sessionId);

        // Test E: Screen-share lifecycle: stop share -> start new share -> new sessionId, zero old items!
        userA.store.dispatch(setAnnotationToolbarOpen(true));
        userA.store.dispatch(broadcastItemAdd({
            authorId: 'userA',
            color: '#FF3B30',
            createdAt: 999,
            end: { x: 0.9, y: 0.9 },
            id: 'old-session-line',
            kind: 'shape',
            sessionId: stateA1.sessionId!,
            start: { x: 0.1, y: 0.1 },
            tool: 'line',
            width: 4
        }));
        expect(userB.store.getState()['features/screen-annotation'].items).toHaveLength(1);

        hub.setScreenShare(null);
        expect(userA.store.getState()['features/screen-annotation'].sessionId).toBeNull();
        expect(userB.store.getState()['features/screen-annotation'].items).toHaveLength(0);

        // Start a brand-new screen share reusing the same sourceName 'userA-v1':
        hub.setScreenShare('userA', 'userA-v1');
        const stateA2 = userA.store.getState()['features/screen-annotation'];
        const stateB2 = userB.store.getState()['features/screen-annotation'];

        expect(stateA2.sessionId).toBeTruthy();
        expect(stateA2.sessionId).not.toBe(stateA1.sessionId);
        expect(stateA2.items).toHaveLength(0);
        expect(stateB2.items).toHaveLength(0);

        // Leaving conference cleans up everything.
        userA.store.dispatch({ type: CONFERENCE_LEFT });
        expect(userA.store.getState()['features/screen-annotation'].sessionId).toBeNull();
        expect(userB.store.getState()['features/screen-annotation'].laserPointers).toEqual({});
        userB.store.dispatch({ type: PARTICIPANT_LEFT, participant: { id: 'userA' } });
    });

    it('falls back to XMPP json-message when BridgeChannel is closed and validates/sanitizes untrusted payloads', () => {
        const hub = createConferenceHub();
        const userA = hub.createParticipantStore({
            bridgeOpen: false,
            id: 'userA',
            name: 'Presenter A',
            role: PARTICIPANT_ROLE.MODERATOR
        });
        const userB = hub.createParticipantStore({
            bridgeOpen: false,
            id: 'userB',
            name: 'Participant B',
            role: PARTICIPANT_ROLE.PARTICIPANT
        });

        hub.setScreenShare('userA', 'userA-v1');
        const sess = userA.store.getState()['features/screen-annotation'].sessionId!;

        expect(userB.store.getState()['features/screen-annotation'].sessionId).toBe(sess);

        // Also test eraser synchronization via BridgeChannel/XMPP fallback + Undo of erase.
        const itemId = 'userA:erasable';

        userA.store.dispatch(broadcastItemAdd({
            authorId: 'userA',
            color: '#FF3B30',
            createdAt: 100,
            end: { x: 0.7, y: 0.7 },
            id: itemId,
            kind: 'shape',
            sessionId: sess,
            start: { x: 0.2, y: 0.2 },
            tool: 'rect',
            width: 6
        }));
        expect(userB.store.getState()['features/screen-annotation'].items).toHaveLength(1);

        const itemObj = userA.store.getState()['features/screen-annotation'].items[0];

        userA.store.dispatch(broadcastItemErase(sess, [ itemId ], [ itemObj ]));
        expect(userB.store.getState()['features/screen-annotation'].items).toHaveLength(0);

        userA.store.dispatch(undoAnnotation());
        expect(userB.store.getState()['features/screen-annotation'].items).toHaveLength(1);

        // Sanitization checks:
        expect(sanitizeColor('javascript:alert(1)')).toBe('#FF3B30');
        expect(sanitizeColor('#0a84ff')).toBe('#0A84FF');
        expect(sanitizePoints([ { x: 5, y: -2 }, { x: NaN, y: 0.5 } ])).toEqual([ { x: 1, y: 0 } ]);
        expect(sanitizeAnnotationItem({
            authorId: 'spoof',
            color: 'bad',
            id: 't1',
            kind: 'text',
            position: { x: 0.5, y: 0.5 },
            text: '<script>alert(1)</script>'
        }, 'verifiedUser', sess)?.authorId).toBe('verifiedUser');
    });

    it('enforces per-participant rate limits and rejects invalid conference join states', () => {
        const hub = createConferenceHub();
        const userA = hub.createParticipantStore({
            id: 'userA',
            name: 'Presenter A',
            role: PARTICIPANT_ROLE.MODERATOR
        });
        const userB = hub.createParticipantStore({
            id: 'userB',
            name: 'Participant B',
            role: PARTICIPANT_ROLE.PARTICIPANT
        });

        hub.setScreenShare('userA', 'userA-v1');
        userA.store.dispatch(updateAnnotationPermissionPolicy('all_participants', []));
        const sess = userA.store.getState()['features/screen-annotation'].sessionId!;

        // Flood 35 commit events in <1s from userB -> rate limit (25/sec) caps accepted items!
        for (let i = 0; i < 35; i++) {
            userA.store.dispatch({
                type: ENDPOINT_MESSAGE_RECEIVED,
                participant: { getId: () => 'userB', isModerator: () => false },
                data: {
                    namespace: 'faceonn.screen-annotation',
                    sessionId: sess,
                    type: 'item:add',
                    item: {
                        authorId: 'userB',
                        color: '#FF3B30',
                        createdAt: i,
                        end: { x: 0.5, y: 0.5 },
                        id: `flood-${i}`,
                        kind: 'shape',
                        sessionId: sess,
                        start: { x: 0.1, y: 0.1 },
                        tool: 'line',
                        width: 3
                    }
                }
            });
        }

        expect(userA.store.getState()['features/screen-annotation'].items.length).toBeLessThanOrEqual(25);
        userA.store.dispatch({ type: CONFERENCE_JOINED });
        expect(canManageAnnotationPermissions(userA.store.getState())).toBe(true);
        expect(canManageAnnotationPermissions(userB.store.getState())).toBe(false);
    });
});
