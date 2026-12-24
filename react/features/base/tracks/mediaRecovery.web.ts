import { IStore } from '../../app/types';
import { isPrejoinPageVisible } from '../../prejoin/functions';
import { isScreenVideoShared } from '../../screen-share/functions';
import { iAmVisitor } from '../../visitors/functions';
import { getCurrentConference } from '../conference/functions';
import { emitLifecycleDiagnostic } from '../conference/lifecycleDiagnostics.web';
import { getWebCapabilities } from '../environment/capabilities.web';
import { setVideoMuted } from '../media/actions';
import { MEDIA_TYPE, VIDEO_MUTISM_AUTHORITY, VIDEO_TYPE } from '../media/constants';
import { isVideoMutedByUser } from '../media/functions';
import { IGUMPendingState } from '../media/types';
import { getUserSelectedCameraDeviceId, getUserSelectedMicDeviceId } from '../settings/functions.web';

import { replaceLocalTrack } from './actions.any';
import { getCameraFacingMode, getLocalAudioTrack, getLocalVideoTrack } from './functions.any';
import { createLocalTracksF } from './functions.web';
import logger from './logger';

const SETTLE_DELAY_MS = 450;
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

let boundMsVideoTrack: MediaStreamTrack | null = null;
let boundVideoListeners: {
    onEnded: () => void;
    onMute: () => void;
    onUnmute: () => void;
} | null = null;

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
 * Unbinds listeners from any previously tracked local camera MediaStreamTrack.
 *
 * @returns {void}
 */
function unbindLocalVideoTrackListeners() {
    if (boundMsVideoTrack && boundVideoListeners) {
        boundMsVideoTrack.removeEventListener('mute', boundVideoListeners.onMute);
        boundMsVideoTrack.removeEventListener('unmute', boundVideoListeners.onUnmute);
        boundMsVideoTrack.removeEventListener('ended', boundVideoListeners.onEnded);
    }
    boundMsVideoTrack = null;
    boundVideoListeners = null;
}

/**
 * Attaches diagnostic and interruption listeners directly to the active local
 * camera MediaStreamTrack so OS hardware mute/end events are caught immediately.
 *
 * @param {IStore} store - Redux store.
 * @returns {void}
 */
export function syncLocalVideoTrackMonitoring(store: IStore) {
    if (typeof MediaStreamTrack === 'undefined') {
        return;
    }

    const state = store.getState();
    const localVideo = getLocalVideoTrack(state['features/base/tracks']);
    const msTrack: MediaStreamTrack | undefined = localVideo?.jitsiTrack?.getTrack?.();

    if (!msTrack || localVideo?.jitsiTrack?.disposed) {
        unbindLocalVideoTrackListeners();

        return;
    }

    if (boundMsVideoTrack === msTrack) {
        return;
    }

    unbindLocalVideoTrackListeners();

    const onMute = () => {
        const currentState = store.getState();

        emitLifecycleDiagnostic('CAMERA_TRACK_MUTED', currentState);
        wasInterrupted = true;

        // If iOS/mobile OS hardware-muted the camera while backgrounded (even if PiP was active
        // or during an interruption), mute with BACKGROUND authority so remote participants see
        // the clean avatar instead of a black box and local UI reflects reality.
        // eslint-disable-next-line no-bitwise
        if (typeof document !== 'undefined'
                && document.hidden
                && !isVideoMutedByUser(currentState)
                && !isScreenVideoShared(currentState)
                // eslint-disable-next-line no-bitwise
                && !(currentState['features/base/media'].video.muted & VIDEO_MUTISM_AUTHORITY.BACKGROUND)) {
            store.dispatch(setVideoMuted(true, VIDEO_MUTISM_AUTHORITY.BACKGROUND) as any);
        }
    };

    const onUnmute = () => {
        if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
            scheduleCheck(200);
        }
    };

    const onEnded = () => {
        const currentState = store.getState();

        emitLifecycleDiagnostic('CAMERA_TRACK_ENDED', currentState);
        wasInterrupted = true;

        if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
            scheduleCheck(SETTLE_DELAY_MS);
        } else if (!isVideoMutedByUser(currentState)
                && !isScreenVideoShared(currentState)
                // eslint-disable-next-line no-bitwise
                && !(currentState['features/base/media'].video.muted & VIDEO_MUTISM_AUTHORITY.BACKGROUND)) {
            store.dispatch(setVideoMuted(true, VIDEO_MUTISM_AUTHORITY.BACKGROUND) as any);
        }
    };

    msTrack.addEventListener('mute', onMute);
    msTrack.addEventListener('unmute', onUnmute);
    msTrack.addEventListener('ended', onEnded);

    boundMsVideoTrack = msTrack;
    boundVideoListeners = {
        onEnded,
        onMute,
        onUnmute
    };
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
 * @param {string} mediaType - Media type to recover.
 * @returns {Promise<boolean>} True when a track was successfully recovered.
 */
async function recoverLocalTrack(
        store: IStore,
        mediaType: typeof MEDIA_TYPE.VIDEO | typeof MEDIA_TYPE.AUDIO
): Promise<boolean> {
    const isVideo = mediaType === MEDIA_TYPE.VIDEO;

    if ((isVideo && videoRecovering) || (!isVideo && audioRecovering)) {
        return false;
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
            return false;
        }

        if (isVideo) {
            if (state['features/base/media'].video.muted
                    || isScreenVideoShared(state)
                    || state['features/base/media'].video.gumPending !== IGUMPendingState.NONE) {
                return false;
            }
        } else if (state['features/base/config'].startSilent
                || state['features/base/media'].audio.gumPending !== IGUMPendingState.NONE) {
            return false;
        }

        emitLifecycleDiagnostic('MEDIA_RECOVERY_STARTED', state, { mediaType });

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
            return false;
        }

        const freshState = store.getState();
        const freshConference = getCurrentConference(freshState);

        if (!freshConference
                || freshState['features/base/conference'].leaving
                || (isVideo && freshState['features/base/media'].video.muted)) {
            await newTrack.dispose().catch(() => undefined);

            return false;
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
            syncLocalVideoTrackMonitoring(store);
        } else {
            audioRetryCount = 0;
        }

        emitLifecycleDiagnostic('MEDIA_RECOVERY_COMPLETED', store.getState(), { mediaType,
            outcome: 'replaced' });
        logger.info(`Recovered local ${mediaType} track after interruption`);

        return true;
    } catch (error) {
        logger.warn(`Failed to recover local ${mediaType} track:`, error);
        scheduleRetry(store, mediaType);

        return false;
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
 * @param {string} mediaType - Media type to retry.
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
 * OS-muted, background-paused, or frozen by backgrounding or an incoming call.
 *
 * @param {IStore} store - Redux store.
 * @returns {Promise<void>}
 */
async function checkAndRecoverMedia(store: IStore) {
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
        return;
    }

    let state = store.getState();
    const conference = getCurrentConference(state);

    if (!conference || state['features/base/conference'].leaving || iAmVisitor(state) || isPrejoinPageVisible(state)) {
        return;
    }

    resumePausedMediaElements();

    // 1. Restore camera if it was paused specifically by BACKGROUND authority.
    // eslint-disable-next-line no-bitwise
    if ((state['features/base/media'].video.muted & VIDEO_MUTISM_AUTHORITY.BACKGROUND) !== 0) {
        emitLifecycleDiagnostic('MEDIA_RECOVERY_STARTED', state, {
            mediaType: MEDIA_TYPE.VIDEO,
            reason: 'background_authority'
        });
        store.dispatch(setVideoMuted(false, VIDEO_MUTISM_AUTHORITY.BACKGROUND, true) as any);
        emitLifecycleDiagnostic('MEDIA_RECOVERY_COMPLETED', store.getState(), {
            mediaType: MEDIA_TYPE.VIDEO,
            outcome: 'unmuted_background_authority'
        });
        wasInterrupted = false;

        return;
    }

    state = store.getState();
    const tracks = state['features/base/tracks'];
    const { audio, video } = state['features/base/media'];

    // 2. Local camera recovery (only when user expects camera to be on).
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
                emitLifecycleDiagnostic('CAMERA_FRAMES_INTERRUPTED', state);
                logger.warn('Local camera track appears frozen after interruption; reacquiring');
                await recoverLocalTrack(store, MEDIA_TYPE.VIDEO);
            }
        }
    }

    // 3. Local audio recovery (preserving user-initiated mic mute state).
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
    if (!activeStore) {
        return;
    }

    const state = activeStore.getState();

    if (document.hidden) {
        wasInterrupted = true;
        if (settleTimer) {
            window.clearTimeout(settleTimer);
            settleTimer = undefined;
        }

        emitLifecycleDiagnostic('MEETING_BACKGROUND_DETECTED', state);

        // On iOS Safari/WebKit, if PiP is NOT active and NOT entering, camera hardware capture
        // is suspended by iOS when backgrounded. Muting via BACKGROUND authority prevents remote
        // participants from seeing a frozen black frame and ensures local UI reflects reality.
        // If PiP IS active or entering, leave the camera running so PiP continues showing video
        // (onMute/onEnded will still handle it if iOS later interrupts the camera).
        const caps = getWebCapabilities();
        const pipVideo = typeof document !== 'undefined'
            ? document.getElementById('pipVideo') as (HTMLVideoElement & {
                webkitPresentationMode?: string;
            }) | null
            : null;
        const isPiPActiveOrEntering = Boolean(
            state['features/pip']?.isPiPActive
            || pipVideo?.webkitPresentationMode === 'picture-in-picture'
            || pipVideo?.dataset?.pipEntering === 'true'
        );
        const videoActive = !state['features/base/media'].video.muted
            && !isScreenVideoShared(state)
            && !iAmVisitor(state)
            && !isPrejoinPageVisible(state)
            && Boolean(getCurrentConference(state))
            && !state['features/base/conference'].leaving;

        if (caps.isIosWebKit && !isPiPActiveOrEntering && videoActive) {
            emitLifecycleDiagnostic('CAMERA_FRAMES_INTERRUPTED', state, {
                reason: 'ios_safari_background_without_pip'
            });
            activeStore.dispatch(setVideoMuted(true, VIDEO_MUTISM_AUTHORITY.BACKGROUND) as any);
            window.dispatchEvent(new CustomEvent('faceonn:ios-camera-interrupted'));
        }
    } else {
        emitLifecycleDiagnostic('MEETING_FOREGROUND_RESTORED', state);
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
    syncLocalVideoTrackMonitoring(store);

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
    unbindLocalVideoTrackListeners();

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

    if (mediaType === MEDIA_TYPE.VIDEO) {
        emitLifecycleDiagnostic('CAMERA_FRAMES_INTERRUPTED', activeStore.getState());
    }

    if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        scheduleCheck(SETTLE_DELAY_MS);
    }
}
