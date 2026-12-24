import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
    if (typeof globalThis.window === 'undefined') {
        (globalThis as any).window = globalThis;
    }
});

const mockIsMobileBrowser = vi.fn(() => true);
const mockIsIosBrowser = vi.fn(() => false);
const mockIsWebKitBased = vi.fn(() => false);

vi.mock('../../tracks/functions.any', () => ({
    getLocalVideoTrack: () => undefined,
    getLocalAudioTrack: () => undefined
}));

vi.mock('../../conference/logger', () => ({
    default: {
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
        debug: vi.fn()
    }
}));

vi.mock('../logger', () => ({
    default: {
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
        debug: vi.fn()
    }
}));

vi.mock('../../environment/utils.web', () => ({
    isMobileBrowser: () => mockIsMobileBrowser()
}));

vi.mock('../../lib-jitsi-meet', () => ({
    __esModule: true,
    default: {
        events: {
            conference: {},
            track: {}
        },
        errors: {
            conference: {},
            connection: {}
        }
    },
    browser: {
        isElectron: () => false,
        isIosBrowser: () => mockIsIosBrowser(),
        isWebKitBased: () => mockIsWebKitBased(),
        isAndroidBrowser: () => false,
        getName: () => 'Safari',
        getVersion: () => '18.0',
        getOS: () => (mockIsIosBrowser() ? 'iOS' : 'macOS'),
        getOSVersion: () => (mockIsIosBrowser() ? '18.0' : '15.0')
    }
}));

import { isPiPSupportedByBrowser } from '../../../pip/external-api.shared';
import { emitLifecycleDiagnostic } from '../../conference/lifecycleDiagnostics.web';
import { getWebCapabilities } from '../../environment/capabilities.web';
import { installMobileConnectionResilience } from '../mobileResilience.web';

describe('mobileResilience and WebKit PiP capability', () => {
    const originalWindow = globalThis.window;
    const originalDocument = globalThis.document;

    let windowListeners: Map<string, Set<Function>>;
    let documentListeners: Map<string, Set<Function>>;
    let hiddenState: boolean;
    let visibilityState: string;

    beforeEach(() => {
        mockIsMobileBrowser.mockReturnValue(true);
        mockIsIosBrowser.mockReturnValue(false);
        mockIsWebKitBased.mockReturnValue(false);
        windowListeners = new Map();
        documentListeners = new Map();
        hiddenState = false;
        visibilityState = 'visible';

        (globalThis as any).window = {
            addEventListener: vi.fn((type: string, fn: Function) => {
                if (!windowListeners.has(type)) {
                    windowListeners.set(type, new Set());
                }
                windowListeners.get(type)?.add(fn);
            }),
            removeEventListener: vi.fn((type: string, fn: Function) => {
                windowListeners.get(type)?.delete(fn);
            })
        };

        (globalThis as any).document = {
            get hidden() {
                return hiddenState;
            },
            get visibilityState() {
                return visibilityState;
            },
            addEventListener: vi.fn((type: string, fn: Function) => {
                if (!documentListeners.has(type)) {
                    documentListeners.set(type, new Set());
                }
                documentListeners.get(type)?.add(fn);
            }),
            removeEventListener: vi.fn((type: string, fn: Function) => {
                documentListeners.get(type)?.delete(fn);
            }),
            createElement: vi.fn(() => ({})),
            getElementById: vi.fn(() => null)
        };
    });

    afterEach(() => {
        (globalThis as any).window = originalWindow;
        (globalThis as any).document = originalDocument;
    });

    it('guards xmpp._unloadHandler against persisted pagehide events', () => {
        const originalUnloadHandler = vi.fn();
        const xmpp: any = {
            _unloadHandler: originalUnloadHandler,
            _unloadEventTypes: [ 'beforeunload', 'pagehide' ],
            connection: {}
        };

        installMobileConnectionResilience({ xmpp });

        const pagehideHandlers = Array.from(windowListeners.get('pagehide') || []);

        expect(pagehideHandlers.length).toBe(1);

        pagehideHandlers[0]({ type: 'pagehide', persisted: true });
        expect(originalUnloadHandler).not.toHaveBeenCalled();

        pagehideHandlers[0]({ type: 'pagehide', persisted: false });
        expect(originalUnloadHandler).toHaveBeenCalledTimes(1);
    });

    it('suppresses ping threshold disconnect while hidden and defers XMPP resume until visible', () => {
        const originalPingThreshold = vi.fn();
        const originalSchedule = vi.fn();
        const resumeConnection = vi.fn();
        const cancelResume = vi.fn();

        const xmppConn: any = {
            connected: false,
            disconnecting: false,
            domain: 'meet.faceonn.com',
            ping: {
                failedPings: 2,
                pingTimeout: 5000,
                ping: vi.fn()
            },
            _stropheConn: {
                streamManagement: {
                    getResumeToken: () => 'resume-token-123'
                }
            },
            _onPingErrorThresholdExceeded: originalPingThreshold,
            _resumeTask: {
                _resumeRetryN: 1,
                schedule: originalSchedule,
                resumeConnection,
                cancelResume
            }
        };

        const cleanup = installMobileConnectionResilience({ xmpp: { connection: xmppConn } });

        // Simulate app switched to background.
        hiddenState = true;
        visibilityState = 'hidden';

        xmppConn._onPingErrorThresholdExceeded();
        expect(originalPingThreshold).not.toHaveBeenCalled();
        expect(xmppConn.ping.failedPings).toBe(0);

        xmppConn._resumeTask.schedule();
        expect(originalSchedule).not.toHaveBeenCalled();
        expect(cancelResume).toHaveBeenCalled();

        // Simulate returning to foreground.
        hiddenState = false;
        visibilityState = 'visible';
        documentListeners.get('visibilitychange')?.forEach(fn => fn());

        expect(resumeConnection).toHaveBeenCalledTimes(1);
        expect(xmppConn._resumeTask._resumeRetryN).toBe(0);

        cleanup();
    });

    it('detects WebKit webkitSupportsPresentationMode as supported browser PiP', () => {
        (globalThis as any).document.pictureInPictureEnabled = false;
        (globalThis as any).document.createElement = vi.fn(() => ({
            webkitSupportsPresentationMode: (mode: string) => mode === 'picture-in-picture',
            webkitSetPresentationMode: vi.fn()
        }));

        expect(isPiPSupportedByBrowser()).toBe(true);
    });

    it('reports iOS Safari capability matrix as user-gesture-required for PiP and restricted background camera', () => {
        mockIsIosBrowser.mockReturnValue(true);
        mockIsWebKitBased.mockReturnValue(true);
        (globalThis as any).document.pictureInPictureEnabled = false;
        (globalThis as any).document.createElement = vi.fn(() => ({
            webkitSupportsPresentationMode: (mode: string) => mode === 'picture-in-picture',
            webkitSetPresentationMode: vi.fn()
        }));

        const caps = getWebCapabilities();

        expect(caps.isIosWebKit).toBe(true);
        expect(caps.pip.webKitPresentationMode).toBe(true);
        expect(caps.pip.userInitiatedSupported).toBe(true);
        expect(caps.pip.autoPiPOnBackground).toBe(false);
        expect(caps.pip.mode).toBe('user-gesture-required');
        expect(caps.camera.backgroundCaptureSupported).toBe(false);
        expect(caps.nativeAppRecommended).toBe(true);
    });

    it('emits structured lifecycle diagnostics without exposing sensitive tokens', () => {
        const mockState: any = {
            'features/base/conference': {
                room: 'room-abc',
                conference: {},
                leaving: false
            },
            'features/base/tracks': [],
            'features/pip': {
                isPiPActive: false
            },
            'features/base/jwt': {
                jwt: 'secret-jwt-should-not-appear'
            }
        };

        emitLifecycleDiagnostic('MEETING_BACKGROUND_DETECTED', mockState);

        const entries = (globalThis.window as any).__FACEONN_LIFECYCLE_DIAGNOSTICS__;

        expect(Array.isArray(entries)).toBe(true);
        expect(entries.length).toBeGreaterThan(0);
        const latest = entries[entries.length - 1];

        expect(latest.event).toBe('MEETING_BACKGROUND_DETECTED');
        expect(latest.meetingId).toBe('room-abc');
        expect(JSON.stringify(latest)).not.toContain('secret-jwt-should-not-appear');
    });
});
