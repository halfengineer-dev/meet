import { IStore } from '../../app/types';
import { isPrejoinPageVisible } from '../../prejoin/functions';
import { isScreenVideoShared } from '../../screen-share/functions';
import { iAmVisitor } from '../../visitors/functions';
import { getCurrentConference } from '../conference/functions';
import { MEDIA_TYPE, VIDEO_TYPE } from '../media/constants';
import { IGUMPendingState } from '../media/types';
import { getUserSelectedCameraDeviceId, getUserSelectedMicDeviceId } from '../settings/functions.web';

import { replaceLocalTrack } from './actions.any';
import { getCameraFacingMode, getLocalAudioTrack, getLocalVideoTrack } from './functions.any';
import { createLocalTracksF } from './functions.web';
import logger from './logger';

const SETTLE_DELAY_MS = 500;
const FRAME_CHECK_TIMEOUT_MS = 1000;
const RETRY_DELAYS_MS = [ 1200, 2500, 4500 ];

let activeStore: IStore | null = null;
let listenersBound = false;
let wasInterrupted = false;
let settleTimer: number | undefined;
let videoRecovering = false;
let audioRecovering = false;
let videoRetryTimer: number | undefined;
let audioRetryTimer: number | undefined;
let videoRetryCount = 0;
let audioRetryCount = 0;

/**
 * Resumes any HTML media elements whose playback was paused by the OS during
 * backgrounding or an incoming phone call.
 *
 * @returns {void}
 */
function resumePausedMediaElements() {
    if (typeof document === 'undefined') {
        return;
    }

    document.querySelectorAll('video, audio').forEach(el => {
        const mediaEl = el as HTMLMediaElement;

        if (mediaEl.srcObject && mediaEl.paused && !mediaEl.ended) {
            mediaEl.play().catch(() => {
                // Autoplay restrictions or transient interruptions can reject; ignore safely.
            });
        }
    });
}

/**
 * Checks whether a live video element attached to the local camera track is
 * actually producing new frames. Returns true if frames are frozen.
 *
 * @param {any} jitsiTrack - The local JitsiTrack instance.
 * @returns {Promise<boolean>}
 */
function isLocalVideoFrozen(jitsiTrack: any): Promise<boolean> {
    const containers: unknown[] = Array.isArray(jitsiTrack?.containers) ? jitsiTrack.containers : [];
    const videoEl = containers.find(
        (c): c is HTMLVideoElement =>
            typeof HTMLVideoElement !== 'undefined'
            && c instanceof HTMLVideoElement
            && !c.ended
    );

    if (!videoEl) {
        return Promise.resolve(false);
    }

    if (videoEl.paused) {
        videoEl.play().catch(() => {
            // Ignore play errors during probe.
        });
    }

    const rVFC = (videoEl as HTMLVideoElement & {
        cancelVideoFrameCallback?: (handle: number) => void;
        requestVideoFrameCallback?: (cb: () => void) => number;
    }).requestVideoFrameCallback;

    if (typeof rVFC !== 'function') {
        return Promise.resolve(false);
    }

    return new Promise(resolve => {
        let settled = false;
        let timer = 0;

        const handle: number = rVFC.call(videoEl, () => {
            if (!settled) {
                settled = true;
                if (timer) {
                    window.clearTimeout(timer);
                }
                resolve(false);
            }
        });

        if (!settled) {
            timer = window.setTimeout(() => {
                if (!settled) {
                    settled = true;
                    (videoEl as any).cancelVideoFrameCallback?.(handle);
                    resolve(document.visibilityState === 'visible');
                }
            }, FRAME_CHECK_TIMEOUT_MS);
        }
    });
}

/**
 * Checks whether the track's underlying MediaStreamTrack is dead or OS-muted.
 *
 * @param {any} trackEntry - Redux track entry.
 * @returns {boolean}
 */
function isUnderlyingTrackBroken(trackEntry: any): boolean {
    const jitsiTrack = trackEntry?.jitsiTrack;

    if (!jitsiTrack || jitsiTrack.disposed) {
        return true;
    }

    if (typeof jitsiTrack.isActive === 'function' && !jitsiTrack.isActive()) {
        return true;
    }

    const msTrack: MediaStreamTrack | undefined = jitsiTrack.getTrack?.();

    if (!msTrack) {
        return true;
    }

    return msTrack.readyState === 'ended' || msTrack.muted === true;
}

/**
 * Attempts to re-acquire and replace a broken/frozen local media track.
 *
 * @param {IStore} store - Redux store.
 * @param {MediaType} mediaType - Media type to recover.
 * @returns {Promise<void>}
 */
async function recoverLocalTrack(store: IStore, mediaType: typeof MEDIA_TYPE.VIDEO | typeof MEDIA_TYPE.AUDIO) {
    const isVideo = mediaType === MEDIA_TYPE.VIDEO;

    if ((isVideo && videoRecovering) || (!isVideo && audioRecovering)) {
        return;
    }

    if (isVideo) {
        videoRecovering = true;
    } else {
        audioRecovering = true;
    }

    try {
        const state = store.getState();
        const conference = getCurrentConference(state);

        if (!conference || state['features/base/conference'].leaving || iAmVisitor(state) || isPrejoinPageVisible(state)) {
            return;
        }

        if (isVideo) {
            if (state['features/base/media'].video.muted
                    || isScreenVideoShared(state)
                    || state['features/base/media'].video.gumPending !== IGUMPendingState.NONE) {
                return;
            }
        } else if (state['features/base/config'].startSilent
                || state['features/base/media'].audio.gumPending !== IGUMPendingState.NONE) {
            return;
        }

        const tracks = await createLocalTracksF(
            isVideo
                ? {
                    devices: [ MEDIA_TYPE.VIDEO ],
                    cameraDeviceId: getUserSelectedCameraDeviceId(state),
                    facingMode: getCameraFacingMode(state)
                }
                : {
                    devices: [ MEDIA_TYPE.AUDIO ],
                    micDeviceId: getUserSelectedMicDeviceId(state)
                },
            store
        );

        const newTrack = tracks?.[0];

        if (!newTrack) {
            return;
        }

        const freshState = store.getState();
        const freshConference = getCurrentConference(freshState);

        if (!freshConference
                || freshState['features/base/conference'].leaving
                || (isVideo && freshState['features/base/media'].video.muted)) {
            await newTrack.dispose().catch(() => undefined);

            return;
        }

        if (!isVideo && freshState['features/base/media'].audio.muted) {
            await newTrack.mute().catch(() => undefined);
        }

        const currentTrackEntry = isVideo
            ? getLocalVideoTrack(freshState['features/base/tracks'])
            : getLocalAudioTrack(freshState['features/base/tracks']);
        const oldJitsiTrack = currentTrackEntry?.jitsiTrack && !currentTrackEntry.jitsiTrack.disposed
            ? currentTrackEntry.jitsiTrack
            : null;

        await store.dispatch(replaceLocalTrack(oldJitsiTrack, newTrack, freshConference) as any);

        if (isVideo) {
            videoRetryCount = 0;
        } else {
            audioRetryCount = 0;
        }

        logger.info(`Recovered local ${mediaType} track after interruption`);
    } catch (error) {
        logger.warn(`Failed to recover local ${mediaType} track:`, error);
        scheduleRetry(store, mediaType);
    } finally {
        if (isVideo) {
            videoRecovering = false;
        } else {
            audioRecovering = false;
        }
    }
}

/**
 * Schedules a bounded retry if re-acquisition failed (e.g. phone call still releasing hardware).
 *
 * @param {IStore} store - Redux store.
 * @param {MediaType} mediaType - Media type to retry.
 * @returns {void}
 */
function scheduleRetry(store: IStore, mediaType: typeof MEDIA_TYPE.VIDEO | typeof MEDIA_TYPE.AUDIO) {
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
        return;
    }

    if (mediaType === MEDIA_TYPE.VIDEO) {
        if (videoRetryCount >= RETRY_DELAYS_MS.length || videoRetryTimer) {
            return;
        }
        const delay = RETRY_DELAYS_MS[videoRetryCount++];

        videoRetryTimer = window.setTimeout(() => {
            videoRetryTimer = undefined;
            void checkAndRecoverMedia(store);
        }, delay);
    } else {
        if (audioRetryCount >= RETRY_DELAYS_MS.length || audioRetryTimer) {
            return;
        }
        const delay = RETRY_DELAYS_MS[audioRetryCount++];

        audioRetryTimer = window.setTimeout(() => {
            audioRetryTimer = undefined;
            void checkAndRecoverMedia(store);
        }, delay);
    }
}

/**
 * Inspects local audio and video tracks and recovers any that were killed,
 * OS-muted, or frozen by backgrounding or an incoming call.
 *
 * @param {IStore} store - Redux store.
 * @returns {Promise<void>}
 */
async function checkAndRecoverMedia(store: IStore) {
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
        return;
    }

    const state = store.getState();
    const conference = getCurrentConference(state);

    if (!conference || state['features/base/conference'].leaving || iAmVisitor(state) || isPrejoinPageVisible(state)) {
        return;
    }

    resumePausedMediaElements();

    const tracks = state['features/base/tracks'];
    const { audio, video } = state['features/base/media'];

    // 1. Local camera recovery (only when user expects camera to be on).
    if (!video.muted && !isScreenVideoShared(state) && video.gumPending === IGUMPendingState.NONE) {
        const localVideo = getLocalVideoTrack(tracks);
        const videoBroken = !localVideo
            || isUnderlyingTrackBroken(localVideo)
            || localVideo.isReceivingData === false;

        if (videoBroken) {
            await recoverLocalTrack(store, MEDIA_TYPE.VIDEO);
        } else if (wasInterrupted && localVideo?.jitsiTrack) {
            const frozen = await isLocalVideoFrozen(localVideo.jitsiTrack);

            if (frozen) {
                logger.warn('Local camera track appears frozen after interruption; reacquiring');
                await recoverLocalTrack(store, MEDIA_TYPE.VIDEO);
            }
        }
    }

    // 2. Local audio recovery.
    if (!state['features/base/config'].startSilent && audio.gumPending === IGUMPendingState.NONE) {
        const localAudio = getLocalAudioTrack(tracks);
        const msTrack: MediaStreamTrack | undefined = localAudio?.jitsiTrack?.getTrack?.();
        const audioBroken = (!audio.muted && (!localAudio || isUnderlyingTrackBroken(localAudio)))
            || Boolean(localAudio?.jitsiTrack && !localAudio.jitsiTrack.disposed && msTrack?.readyState === 'ended');

        if (audioBroken) {
            await recoverLocalTrack(store, MEDIA_TYPE.AUDIO);
        }
    }

    wasInterrupted = false;
}

function scheduleCheck(delayMs = SETTLE_DELAY_MS) {
    if (!activeStore) {
        return;
    }

    if (settleTimer) {
        window.clearTimeout(settleTimer);
    }

    const store = activeStore;

    settleTimer = window.setTimeout(() => {
        settleTimer = undefined;
        void checkAndRecoverMedia(store);
    }, delayMs);
}

function onVisibilityChange() {
    if (document.hidden) {
        wasInterrupted = true;
        if (settleTimer) {
            window.clearTimeout(settleTimer);
            settleTimer = undefined;
        }
    } else {
        resumePausedMediaElements();
        scheduleCheck(SETTLE_DELAY_MS);
    }
}

function onForeground() {
    if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        resumePausedMediaElements();
        scheduleCheck(SETTLE_DELAY_MS);
    }
}

/**
 * Starts monitoring foreground/visibility transitions and track interruptions
 * for the active web conference.
 *
 * @param {IStore} store - Redux store.
 * @returns {void}
 */
export function startMediaRecovery(store: IStore) {
    activeStore = store;

    if (listenersBound || typeof document === 'undefined' || typeof window === 'undefined') {
        return;
    }

    listenersBound = true;
    wasInterrupted = false;
    videoRetryCount = 0;
    audioRetryCount = 0;

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('focus', onForeground);
    window.addEventListener('pageshow', onForeground);
    navigator.mediaDevices?.addEventListener?.('devicechange', onForeground);
}

/**
 * Stops monitoring media recovery and clears timers/listeners.
 *
 * @returns {void}
 */
export function stopMediaRecovery() {
    activeStore = null;
    wasInterrupted = false;
    videoRecovering = false;
    audioRecovering = false;
    videoRetryCount = 0;
    audioRetryCount = 0;

    if (settleTimer) {
        window.clearTimeout(settleTimer);
        settleTimer = undefined;
    }
    if (videoRetryTimer) {
        window.clearTimeout(videoRetryTimer);
        videoRetryTimer = undefined;
    }
    if (audioRetryTimer) {
        window.clearTimeout(audioRetryTimer);
        audioRetryTimer = undefined;
    }

    if (listenersBound && typeof document !== 'undefined' && typeof window !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibilityChange);
        window.removeEventListener('focus', onForeground);
        window.removeEventListener('pageshow', onForeground);
        navigator.mediaDevices?.removeEventListener?.('devicechange', onForeground);
        listenersBound = false;
    }
}

/**
 * Notifies media recovery that a local camera or audio track stopped or stopped
 * receiving data (e.g. OS interrupted capture during backgrounding or a phone call).
 *
 * @param {any} jitsiTrack - The affected JitsiTrack.
 * @returns {void}
 */
export function notifyLocalTrackInterrupted(jitsiTrack: any) {
    if (!activeStore || !jitsiTrack?.isLocal?.() || jitsiTrack.disposed) {
        return;
    }

    if (jitsiTrack.getVideoType?.() === VIDEO_TYPE.DESKTOP) {
        return;
    }

    const mediaType = jitsiTrack.getType?.();

    if (mediaType !== MEDIA_TYPE.VIDEO && mediaType !== MEDIA_TYPE.AUDIO) {
        return;
    }

    wasInterrupted = true;

    if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        scheduleCheck(SETTLE_DELAY_MS);
    }
}
