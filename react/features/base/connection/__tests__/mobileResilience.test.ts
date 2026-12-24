import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mockIsMobileBrowser = vi.fn(() => true);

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
        isElectron: () => false
    }
}));

import { isPiPSupportedByBrowser } from '../../../pip/external-api.shared';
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
            createElement: vi.fn(() => ({}))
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
            webkitSupportsPresentationMode: (mode: string) => mode === 'picture-in-picture'
        }));

        expect(isPiPSupportedByBrowser()).toBe(true);
    });
});
