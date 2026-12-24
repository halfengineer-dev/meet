import { browser } from '../lib-jitsi-meet';

export type PiPExperienceMode = 'automatic' | 'user-gesture-required' | 'unsupported';

export interface IWebCapabilities {
    audio: {
        backgroundAudioSupported: boolean;
    };
    browserName: string;
    browserVersion: string;
    camera: {
        backgroundCaptureSupported: boolean;
        getUserMediaSupported: boolean;
    };
    iosVersion: number | null;
    isAndroidBrowser: boolean;
    isIosWebKit: boolean;
    nativeAppRecommended: boolean;
    osName: string;
    pip: {
        autoPiPOnBackground: boolean;
        autoPictureInPictureAttr: boolean;
        documentPiP: boolean;
        mediaSessionEnterPiP: boolean;
        mode: PiPExperienceMode;
        standardVideoPiP: boolean;
        userInitiatedSupported: boolean;
        webKitPresentationMode: boolean;
    };
    screenShare: {
        getDisplayMediaSupported: boolean;
        supported: boolean;
    };
}

/**
 * Probes runtime WebKit presentation-mode PiP support on a detached video element
 * rather than relying on user-agent checks alone.
 *
 * @returns {boolean}
 */
export function hasWebKitPresentationModePiP(): boolean {
    if (typeof document === 'undefined') {
        return false;
    }

    try {
        const probe = document.createElement('video') as HTMLVideoElement & {
            webkitSetPresentationMode?: (mode: string) => void;
            webkitSupportsPresentationMode?: (mode: string) => boolean;
        };

        return typeof probe.webkitSupportsPresentationMode === 'function'
            && typeof probe.webkitSetPresentationMode === 'function'
            && Boolean(probe.webkitSupportsPresentationMode('picture-in-picture'));
    } catch {
        return false;
    }
}

/**
 * Parses the iOS version reliably when running on iOS WebKit. Returns null when
 * unknown (including iPadOS desktop-mode UAs that mask OS version).
 *
 * @returns {number | null}
 */
export function detectIosVersion(): number | null {
    if (typeof navigator === 'undefined') {
        return null;
    }

    const ua = navigator.userAgent || '';
    const match = ua.match(/OS (\d+)_(\d+)/i);

    if (match && /iPhone|iPad|iPod/i.test(ua)) {
        const major = Number.parseInt(match[1], 10);

        return Number.isFinite(major) ? major : null;
    }

    const osVer = Number.parseInt(browser.getOSVersion?.() || '', 10);

    return browser.isIosBrowser?.() && Number.isFinite(osVer) && osVer > 0 ? osVer : null;
}

/**
 * Detects whether the current environment is an iOS/iPadOS WebKit browser using
 * browser capabilities plus runtime touch/platform signals.
 *
 * @returns {boolean}
 */
export function isIosWebKitBrowser(): boolean {
    if (typeof navigator === 'undefined') {
        return false;
    }

    if (browser.isIosBrowser?.()) {
        return true;
    }

    const ua = navigator.userAgent || '';
    const isIpadDesktopMode = /Macintosh/i.test(ua) && Number(navigator.maxTouchPoints) > 1;

    return Boolean(browser.isWebKitBased?.() && (/iPhone|iPad|iPod/i.test(ua) || isIpadDesktopMode));
}

/**
 * Computes runtime web media and Picture-in-Picture capabilities.
 *
 * @returns {IWebCapabilities}
 */
export function getWebCapabilities(): IWebCapabilities {
    const hasWindow = typeof window !== 'undefined';
    const hasDocument = typeof document !== 'undefined';
    const hasNavigator = typeof navigator !== 'undefined';

    const isIosWebKit = isIosWebKitBrowser();
    const isAndroidBrowser = Boolean(browser.isAndroidBrowser?.());
    const iosVersion = isIosWebKit ? detectIosVersion() : null;

    const documentPiP = Boolean(hasWindow && 'documentPictureInPicture' in window);
    const standardVideoPiP = Boolean(hasDocument && document.pictureInPictureEnabled);
    const webKitPresentationMode = hasWebKitPresentationModePiP();
    const autoPictureInPictureAttr = Boolean(
        hasWindow
        && typeof HTMLVideoElement !== 'undefined'
        && 'autoPictureInPicture' in HTMLVideoElement.prototype
    );
    const mediaSessionEnterPiP = Boolean(
        hasNavigator
        && 'mediaSession' in navigator
        && typeof navigator.mediaSession?.setActionHandler === 'function'
    );

    const userInitiatedSupported = documentPiP || standardVideoPiP || webKitPresentationMode;

    // On iPhone/iPad Safari (iOS WebKit), programmatic PiP entry from visibilitychange without
    // transient user activation is restricted by WebKit, and system Auto-PiP does not activate
    // for hidden/muted WebRTC helper video elements.
    const autoPiPOnBackground = userInitiatedSupported
        && !isIosWebKit
        && (documentPiP || webKitPresentationMode || autoPictureInPictureAttr || mediaSessionEnterPiP);

    let mode: PiPExperienceMode = 'unsupported';

    if (autoPiPOnBackground) {
        mode = 'automatic';
    } else if (userInitiatedSupported) {
        mode = 'user-gesture-required';
    }

    const getUserMediaSupported = Boolean(hasNavigator && navigator.mediaDevices?.getUserMedia);
    const getDisplayMediaSupported = Boolean(hasNavigator && navigator.mediaDevices?.getDisplayMedia);

    return {
        browserName: browser.getName?.() || 'unknown',
        browserVersion: browser.getVersion?.() || 'unknown',
        osName: browser.getOS?.() || 'unknown',
        iosVersion,
        isIosWebKit,
        isAndroidBrowser,
        pip: {
            documentPiP,
            standardVideoPiP,
            webKitPresentationMode,
            autoPictureInPictureAttr,
            mediaSessionEnterPiP,
            userInitiatedSupported,
            autoPiPOnBackground,
            mode
        },
        camera: {
            getUserMediaSupported,
            backgroundCaptureSupported: !isIosWebKit
        },
        screenShare: {
            getDisplayMediaSupported,
            supported: getDisplayMediaSupported && !isIosWebKit
        },
        audio: {
            backgroundAudioSupported: true
        },
        nativeAppRecommended: isIosWebKit
    };
}
