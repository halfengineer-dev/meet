import { IReduxState } from '../../app/types';
import { getWebCapabilities } from '../environment/capabilities.web';
import { getLocalAudioTrack, getLocalVideoTrack } from '../tracks/functions.any';

import logger from './logger';

export type LifecycleDiagnosticEvent =
    | 'MEETING_BACKGROUND_DETECTED'
    | 'MEETING_FOREGROUND_RESTORED'
    | 'CAMERA_TRACK_MUTED'
    | 'CAMERA_TRACK_ENDED'
    | 'CAMERA_FRAMES_INTERRUPTED'
    | 'PIP_ENTER_REQUESTED'
    | 'PIP_ENTERED'
    | 'PIP_EXITED'
    | 'CONFERENCE_DISPOSE_REQUESTED'
    | 'CONFERENCE_DISPOSED'
    | 'MEDIA_RECOVERY_STARTED'
    | 'MEDIA_RECOVERY_COMPLETED';

export interface ILifecycleDiagnosticEntry {
    browser: string;
    cameraTrack: {
        enabled?: boolean;
        isReceivingData?: boolean;
        jitsiMuted?: boolean;
        msMuted?: boolean;
        present: boolean;
        readyState?: string;
        streamActive?: boolean;
    };
    conferenceState: {
        joined: boolean;
        leaving: boolean;
    };
    event: LifecycleDiagnosticEvent;
    extra?: Record<string, unknown>;
    meetingId?: string;
    micTrack: {
        enabled?: boolean;
        jitsiMuted?: boolean;
        msMuted?: boolean;
        present: boolean;
        readyState?: string;
    };
    pipActive: boolean;
    platform: string;
    receivingFrames: boolean;
    timestamp: string;
    videoElement?: {
        id: string;
        paused: boolean;
        readyState: number;
        videoHeight: number;
        videoWidth: number;
    };
    visibilityState: string;
}

const MAX_DIAGNOSTIC_ENTRIES = 100;

function isDiagnosticsEnabled(state?: IReduxState): boolean {
    if (typeof process !== 'undefined' && process.env?.NODE_ENV !== 'production') {
        return true;
    }

    if (state?.['features/base/config']?.testing?.testMode) {
        return true;
    }

    try {
        return typeof window !== 'undefined'
            && window.localStorage?.getItem?.('faceonn_debug_lifecycle') === '1';
    } catch {
        return false;
    }
}

function getSafeVideoSnapshot(jitsiTrack: any) {
    const containers: unknown[] = Array.isArray(jitsiTrack?.containers) ? jitsiTrack.containers : [];
    const el = containers.find(
        (c): c is HTMLVideoElement =>
            typeof HTMLVideoElement !== 'undefined' && c instanceof HTMLVideoElement
    ) || (typeof document !== 'undefined' && typeof document.getElementById === 'function'
        ? document.getElementById('pipVideo') as HTMLVideoElement | null
        : null);

    if (!el) {
        return undefined;
    }

    return {
        id: el.id || 'video',
        paused: el.paused,
        readyState: el.readyState,
        videoWidth: el.videoWidth,
        videoHeight: el.videoHeight
    };
}

/**
 * Emits a structured lifecycle diagnostic record (dev builds or when debug flags
 * are enabled) without logging JWT tokens or private user data.
 *
 * @param {LifecycleDiagnosticEvent} event - Diagnostic event identifier.
 * @param {IReduxState} [state] - Current Redux state snapshot.
 * @param {Record<string, unknown>} [extra] - Non-sensitive metadata.
 * @returns {void}
 */
export function emitLifecycleDiagnostic(
        event: LifecycleDiagnosticEvent,
        state?: IReduxState,
        extra?: Record<string, unknown>
): void {
    const resolvedState = state ?? (typeof APP !== 'undefined' ? APP.store?.getState?.() : undefined);

    if (!isDiagnosticsEnabled(resolvedState)) {
        return;
    }

    const caps = getWebCapabilities();
    const tracks = resolvedState?.['features/base/tracks'] || [];
    const localVideo = getLocalVideoTrack(tracks);
    const localAudio = getLocalAudioTrack(tracks);
    const videoMsTrack: MediaStreamTrack | undefined = localVideo?.jitsiTrack?.getTrack?.();
    const audioMsTrack: MediaStreamTrack | undefined = localAudio?.jitsiTrack?.getTrack?.();
    const conferenceState = resolvedState?.['features/base/conference'];

    const entry: ILifecycleDiagnosticEntry = {
        event,
        timestamp: new Date().toISOString(),
        platform: caps.osName,
        browser: `${caps.browserName}/${caps.browserVersion}`,
        meetingId: conferenceState?.room || undefined,
        visibilityState: typeof document !== 'undefined' ? document.visibilityState : 'unknown',
        pipActive: Boolean(resolvedState?.['features/pip']?.isPiPActive),
        cameraTrack: {
            present: Boolean(localVideo?.jitsiTrack),
            jitsiMuted: localVideo?.muted,
            readyState: videoMsTrack?.readyState,
            msMuted: videoMsTrack?.muted,
            enabled: videoMsTrack?.enabled,
            isReceivingData: localVideo?.isReceivingData,
            streamActive: localVideo?.jitsiTrack?.isActive?.()
        },
        micTrack: {
            present: Boolean(localAudio?.jitsiTrack),
            jitsiMuted: localAudio?.muted,
            readyState: audioMsTrack?.readyState,
            msMuted: audioMsTrack?.muted,
            enabled: audioMsTrack?.enabled
        },
        videoElement: getSafeVideoSnapshot(localVideo?.jitsiTrack),
        conferenceState: {
            joined: Boolean(conferenceState?.conference),
            leaving: Boolean(conferenceState?.leaving)
        },
        receivingFrames: Boolean(
            localVideo?.jitsiTrack
            && !localVideo.muted
            && videoMsTrack?.readyState === 'live'
            && !videoMsTrack?.muted
            && localVideo.isReceivingData !== false
        ),
        ...(extra ? { extra } : {})
    };

    if (typeof window !== 'undefined') {
        const w = window as unknown as { __FACEONN_LIFECYCLE_DIAGNOSTICS__?: ILifecycleDiagnosticEntry[]; };

        if (!Array.isArray(w.__FACEONN_LIFECYCLE_DIAGNOSTICS__)) {
            w.__FACEONN_LIFECYCLE_DIAGNOSTICS__ = [];
        }
        w.__FACEONN_LIFECYCLE_DIAGNOSTICS__.push(entry);
        if (w.__FACEONN_LIFECYCLE_DIAGNOSTICS__.length > MAX_DIAGNOSTIC_ENTRIES) {
            w.__FACEONN_LIFECYCLE_DIAGNOSTICS__.shift();
        }
    }

    logger.debug(`[lifecycle:${event}]`, entry);
}
