import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mockIsMobileBrowser = vi.fn(() => false);
const mockIsDesktopSharingEnabled = vi.fn(() => true);
const mockIsIosBrowser = vi.fn(() => false);

vi.hoisted(() => {
    (globalThis as any).interfaceConfig = { LANG_DETECTION: false };
    (globalThis as any).config = {};
    if (typeof globalThis.window === 'undefined') {
        (globalThis as any).window = globalThis;
    }
    if (!(globalThis.window as any).location) {
        (globalThis.window as any).location = { search: '', href: 'https://meet.faceonn.com/test' };
    }
});

vi.mock('../../i18n/i18next', () => ({
    default: {
        t: (k: string) => k,
        language: 'en'
    }
}));

vi.mock('../../environment/utils', () => ({
    isMobileBrowser: () => mockIsMobileBrowser(),
    isIosMobileBrowser: () => mockIsIosBrowser(),
    isIpadMobileBrowser: () => false
}));

vi.mock('../../environment/environment', () => ({
    isWindows: () => false
}));

vi.mock('../../lib-jitsi-meet', () => ({
    __esModule: true,
    default: {
        isDesktopSharingEnabled: () => mockIsDesktopSharingEnabled(),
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
        isChromiumBased: () => true,
        isElectron: () => false,
        isIosBrowser: () => mockIsIosBrowser()
    },
    JitsiConferenceEvents: {},
    JitsiE2ePingEvents: {},
    JitsiRecordingConstants: {
        mode: {
            FILE: 'file',
            STREAM: 'stream'
        },
        status: {
            OFF: 'off',
            ON: 'on',
            PENDING: 'pending'
        }
    }
}));

vi.mock('../../tracks/functions', () => ({
    getLocalDesktopTrack: () => undefined,
    getLocalTracks: () => []
}));

import { getBrowserScreenShareCapability } from '../../../screen-share/functions';
import { shouldIgnorePageUnloadEvent } from '../unload';

describe('Mobile backgrounding and screen-share capability logic', () => {
    const originalMediaDevices = navigator.mediaDevices;

    beforeEach(() => {
        mockIsMobileBrowser.mockReturnValue(false);
        mockIsDesktopSharingEnabled.mockReturnValue(true);
        mockIsIosBrowser.mockReturnValue(false);
    });

    afterEach(() => {
        Object.defineProperty(navigator, 'mediaDevices', {
            configurable: true,
            value: originalMediaDevices
        });
    });

    it('ignores persisted pagehide events so app switching does not terminate meetings', () => {
        expect(shouldIgnorePageUnloadEvent({ type: 'pagehide', persisted: true })).toBe(true);
        expect(shouldIgnorePageUnloadEvent({ type: 'pagehide', persisted: false })).toBe(false);
        expect(shouldIgnorePageUnloadEvent({ type: 'beforeunload', persisted: true })).toBe(false);
        expect(shouldIgnorePageUnloadEvent(undefined)).toBe(false);
    });

    it('reports full_desktop on desktop browsers with display capture support', () => {
        Object.defineProperty(navigator, 'mediaDevices', {
            configurable: true,
            value: { getDisplayMedia: vi.fn() }
        });

        const capability = getBrowserScreenShareCapability();

        expect(capability.mode).toBe('full_desktop');
        expect(capability.canCapture).toBe(true);
    });

    it('reports mobile_browser_restricted on mobile Chromium with getDisplayMedia', () => {
        mockIsMobileBrowser.mockReturnValue(true);
        mockIsDesktopSharingEnabled.mockReturnValue(true);
        Object.defineProperty(navigator, 'mediaDevices', {
            configurable: true,
            value: { getDisplayMedia: vi.fn() }
        });

        const capability = getBrowserScreenShareCapability();

        expect(capability.mode).toBe('mobile_browser_restricted');
        expect(capability.canCapture).toBe(true);
        expect(capability.explanationDescription).toContain('Faceonn mobile app');
    });

    it('reports unsupported with clear iOS guidance when browser lacks getDisplayMedia', () => {
        mockIsMobileBrowser.mockReturnValue(true);
        mockIsDesktopSharingEnabled.mockReturnValue(false);
        mockIsIosBrowser.mockReturnValue(true);
        Object.defineProperty(navigator, 'mediaDevices', {
            configurable: true,
            value: {}
        });

        const capability = getBrowserScreenShareCapability();

        expect(capability.mode).toBe('unsupported');
        expect(capability.canCapture).toBe(false);
        expect(capability.explanationTitle).toContain('iOS');
        expect(capability.explanationDescription).toContain('Faceonn iOS app');
    });
});
