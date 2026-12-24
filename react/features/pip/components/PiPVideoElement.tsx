import React, { useEffect, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { makeStyles } from 'tss-react/mui';

import { IReduxState, IStore } from '../../app/types';
import { getAvatarFont, getAvatarInitialsColor } from '../../base/avatar/components/web/styles';
import { emitLifecycleDiagnostic } from '../../base/conference/lifecycleDiagnostics.web';
import { isMobileBrowser } from '../../base/environment/utils';
import { browser } from '../../base/lib-jitsi-meet';
import { getLocalParticipant, getParticipantDisplayName } from '../../base/participants/functions';
import { getLocalVideoTrack } from '../../base/tracks/functions.any';
import { getDisplayNameColor } from '../../display-name/components/web/styles';
import { getThumbnailBackgroundColor } from '../../filmstrip/functions.web';
import { getLargeVideoParticipant } from '../../large-video/functions';
import { isPrejoinPageVisible } from '../../prejoin/functions.any';
import { exitPiP, handlePiPLeaveEvent, handlePipEnterEvent, handleWindowBlur, handleWindowFocus } from '../actions';
import { getPiPVideoTrack, isDocumentPiPSupported, shouldShowPiP, shouldShowPiPAvatar } from '../functions';
import { useCanvasAvatar } from '../hooks';
import logger from '../logger';
import type { IWebKitPictureInPictureVideoElement } from '../types';

/**
 * Electron-only delay before reacting to window focus, so that the browser's
 * leavepictureinpicture event is processed first (see the comment at the usage site).
 */
const FOCUS_CHECK_DELAY_MS = 100;

/**
 * Interval between canvas frame re-publish attempts while WebKit asynchronously wires the video
 * element to the canvas stream (see the comment at the usage site for why polling is needed).
 */
const WEBKIT_REPUBLISH_INTERVAL_MS = 50;

/**
 * Cap on canvas frame re-publish attempts (a ~1.25 s total budget). One attempt has been enough
 * in practice (Safari 26.6); the bound only prevents polling forever against a dead stream.
 */
const WEBKIT_REPUBLISH_MAX_ATTEMPTS = 25;

const baseVideoStyle = {
    width: '1px',
    height: '1px',
    pointerEvents: 'none' as const,
    opacity: 0,
    position: 'absolute' as const
};

const useStyles = makeStyles()(() => {
    return {
        hiddenVideo: {
            ...baseVideoStyle,
            left: '-9999px',
            top: '-9999px'
        },
        // Safari 26.5.2 was observed to produce black PiP content when this video was positioned offscreen.
        // Using a 0.01-opacity fixed element behind app content ensures mobile WebKit renders and decodes
        // frames cleanly for Picture-in-Picture while remaining visually invisible.
        webKitVideo: {
            width: '16px',
            height: '16px',
            pointerEvents: 'none' as const,
            opacity: 0.01,
            position: 'fixed' as const,
            left: 0,
            top: 0,
            zIndex: -1
        }
    };
});

/**
 * Component that renders a hidden video element for Picture-in-Picture.
 * Automatically switches between real video track and canvas-based avatar
 * depending on video availability.
 *
 * @returns {JSX.Element} The hidden video element.
 */
const PiPVideoElement: React.FC = () => {
    const { classes, theme } = useStyles();
    const videoRef = useRef<HTMLVideoElement>(null);
    const previousTrackRef = useRef<any>(null);

    // True only when PiP was dismissed while the tab was still hidden; reset once the tab becomes
    // visible again. Safari 26.5.2 fires `playing` after such a dismissal, which would immediately
    // reopen PiP, so automatic re-entry is suppressed while this is set.
    const webKitPiPDismissedWhileHiddenRef = useRef(false);

    // Prevents repeated automatic Video PiP attempts if the browser denies entry
    // (e.g. NotAllowedError when transient activation is required).
    const autoPipDeniedRef = useRef(false);
    const pipAllowedByConfig = useSelector(shouldShowPiP);

    // Redux selectors.
    const isOnPrejoin = useSelector(isPrejoinPageVisible);
    const localParticipant = useSelector(getLocalParticipant);
    const largeVideoParticipant = useSelector(getLargeVideoParticipant);
    const isMobile = isMobileBrowser();

    // Use local participant during prejoin, otherwise large video participant.
    const participant = isOnPrejoin ? localParticipant : largeVideoParticipant;

    // Get appropriate video track based on prejoin state.
    const primaryVideoTrack = useSelector((state: IReduxState) =>
        getPiPVideoTrack(state, participant)
    );
    const localVideoTrack = useSelector((state: IReduxState) =>
        getLocalVideoTrack(state['features/base/tracks'])
    );

    // On mobile browsers, if the large-video participant has no active video (e.g. remote camera off),
    // fall back to the local camera video when unmuted so PiP keeps showing live video and iOS WebKit
    // maintains background camera capture.
    const fallbackToLocalVideo = Boolean(
        isMobile
        && !isOnPrejoin
        && shouldShowPiPAvatar(primaryVideoTrack)
        && localVideoTrack
        && !localVideoTrack.muted
    );
    const effectiveParticipant = fallbackToLocalVideo ? localParticipant : participant;
    const videoTrack = fallbackToLocalVideo ? localVideoTrack : primaryVideoTrack;
    const displayName = useSelector((state: IReduxState) =>
        effectiveParticipant?.id
            ? getParticipantDisplayName(state, effectiveParticipant.id)
            : ''
    );
    const customAvatarBackgrounds = useSelector((state: IReduxState) =>
        state['features/dynamic-branding']?.avatarBackgrounds || []
    );

    const dispatch: IStore['dispatch'] = useDispatch();
    const avatarFont = getAvatarFont(theme);
    const fontFamily = (avatarFont as any).fontFamily ?? 'Inter, sans-serif';
    const initialsColor = getAvatarInitialsColor(theme);
    const displayNameColor = getDisplayNameColor(theme);
    const shouldShowAvatar = shouldShowPiPAvatar(videoTrack);

    const { canvasStreamRef, publishFrame } = useCanvasAvatar({
        participant: effectiveParticipant,
        displayName,
        customAvatarBackgrounds,
        backgroundColor: getThumbnailBackgroundColor(theme),
        fontFamily,
        initialsColor,
        displayNameColor,
        shouldShowAvatar
    });

    /**
     * Effect: Handle switching between real video track and canvas avatar stream.
     * Keyed on the underlying jitsiTrack instance rather than the Redux ITrack wrapper
     * so metadata updates (e.g. TRACK_UPDATED) never detach srcObject mid-PiP.
     */
    const jitsiVideoTrack = videoTrack?.jitsiTrack;

    useEffect(() => {
        const videoElement = videoRef.current;

        if (!videoElement) {
            return;
        }

        videoElement.setAttribute('webkit-playsinline', 'true');

        const previousTrack = previousTrackRef.current;
        let republishInterval: number | undefined;

        // Detach previous track only if switching to a different jitsiTrack or to avatar mode.
        if (previousTrack && (previousTrack !== jitsiVideoTrack || shouldShowAvatar)) {
            try {
                previousTrack.detach(videoElement);
            } catch (error) {
                logger.error('Error detaching previous track:', error);
            }
        }

        if (shouldShowAvatar) {
            // Use canvas stream for avatar.
            // Access ref inside effect - stream is created in useCanvasAvatar's effect.
            const canvasStream = canvasStreamRef.current;

            // Only set srcObject if it's different to avoid interrupting playback.
            if (canvasStream && videoElement.srcObject !== canvasStream) {
                videoElement.srcObject = canvasStream;
                publishFrame();
                videoElement.play().catch(() => {
                    // Autoplay may wait for the next user gesture on mobile; handled by interaction priming.
                });

                // Safari wires the element to a new srcObject asynchronously and silently drops canvas
                // frames published before that completes: streams never buffer for late sinks (W3C
                // resolution in w3c/mediacapture-transform#114) and the media-provider fetch runs
                // "in parallel" per the HTML spec, so no readiness event exists — republishing until
                // the element itself reports data is the only reliable strategy. Chromium captures
                // synchronously on requestFrame() and redelivers the current frame to late sinks,
                // so it needs no retry.
                if (browser.isWebKitBased()) {
                    let attempts = 0;

                    republishInterval = window.setInterval(() => {
                        const done = videoElement.readyState >= videoElement.HAVE_CURRENT_DATA
                            || videoElement.srcObject !== canvasStream;

                        if (done || ++attempts > WEBKIT_REPUBLISH_MAX_ATTEMPTS) {
                            window.clearInterval(republishInterval);
                            republishInterval = undefined;

                            if (!done) {
                                logger.warn('Canvas stream produced no data after repeated frame requests');
                            }

                            return;
                        }

                        publishFrame();
                    }, WEBKIT_REPUBLISH_INTERVAL_MS);
                }
            }
        } else if (jitsiVideoTrack) {
            const targetStream = jitsiVideoTrack.getOriginalStream?.();

            if (!targetStream || videoElement.srcObject !== targetStream) {
                jitsiVideoTrack.attach(videoElement)
                    .then(() => videoElement.play().catch(() => {
                        // Autoplay may wait for the next user gesture on mobile; handled by interaction priming.
                    }))
                    .catch((error: Error) => {
                        logger.error('Error attaching video track:', error);
                    });
            } else if (videoElement.paused) {
                videoElement.play().catch(() => {
                    // Autoplay may wait for the next user gesture on mobile.
                });
            }
        }

        previousTrackRef.current = shouldShowAvatar ? null : jitsiVideoTrack;

        // Cleanup on unmount or track change.
        return () => {
            if (republishInterval) {
                window.clearInterval(republishInterval);
            }
            if (jitsiVideoTrack && !shouldShowAvatar && videoElement) {
                try {
                    jitsiVideoTrack.detach(videoElement);
                } catch (error) {
                    logger.error('Error during cleanup:', error);
                }
            }
        };
    }, [ jitsiVideoTrack, shouldShowAvatar, publishFrame ]);

    /**
     * Effect: Use WebKit presentation modes to enter and leave Video PiP on tab switches.
     *
     */
    useEffect(() => {
        const videoElement = videoRef.current as IWebKitPictureInPictureVideoElement | null;

        if (!videoElement
                || !browser.isWebKitBased()
                || typeof videoElement.webkitSupportsPresentationMode !== 'function'
                || typeof videoElement.webkitSetPresentationMode !== 'function') {
            return;
        }

        let enteringWebKitPiP = false;
        let isPiPActive = false;

        const resumeWebKitPiPPlayback = () => {
            if (videoElement.webkitPresentationMode !== 'picture-in-picture'
                    || !videoElement.paused) {
                return;
            }

            // A muted live-MediaStream mirror has no meaningful paused state: any pause while in PiP
            // (Safari's hidden-tab interruption churn around the PiP transition, media keys) just
            // freezes the PiP frame, so playback is always resumed.
            videoElement.play()
                .catch(error => logger.warn('Failed to resume WebKit Picture-in-Picture video:', error));
        };
        const onEnterPiP = () => {
            if (!isPiPActive) {
                isPiPActive = true;
                dispatch(handlePipEnterEvent());
            }
        };
        const onLeavePiP = () => {
            if (!isPiPActive) {
                return;
            }

            isPiPActive = false;
            dispatch(handlePiPLeaveEvent());
            webKitPiPDismissedWhileHiddenRef.current = document.hidden;

        };
        const primePiPPlayback = () => {
            if (videoElement.paused && videoElement.srcObject) {
                videoElement.play().catch(() => {
                    // Ignore autoplay rejections when outside gesture window.
                });
            }
        };
        const enterWebKitPiP = () => {
            if (enteringWebKitPiP || videoElement.webkitPresentationMode === 'picture-in-picture') {
                return;
            }
            enteringWebKitPiP = true;

            try {
                if (!document.hidden || webKitPiPDismissedWhileHiddenRef.current) {
                    return;
                }

                const hasCurrentMedia = !videoElement.ended
                    && videoElement.readyState >= videoElement.HAVE_CURRENT_DATA;

                // Call webkitSetPresentationMode synchronously while the visibilitychange transition is active
                // whenever media is ready; awaiting play() first can miss iOS Safari's background transition window.
                if (hasCurrentMedia
                        && videoElement.webkitSupportsPresentationMode?.('picture-in-picture')) {
                    if (videoElement.paused) {
                        videoElement.play().catch(() => {
                            // Playback recovery below handles resume once in PiP.
                        });
                    }
                    emitLifecycleDiagnostic('PIP_ENTER_REQUESTED', undefined, {
                        api: 'webkitPresentationMode',
                        trigger: 'background_visibilitychange'
                    });
                    videoElement.dataset.pipEntering = 'true';
                    videoElement.webkitSetPresentationMode?.('picture-in-picture');
                } else if (videoElement.paused && videoElement.srcObject) {
                    void videoElement.play()
                        .then(() => {
                            if (document.hidden
                                    && !webKitPiPDismissedWhileHiddenRef.current
                                    && !videoElement.ended
                                    && videoElement.readyState >= videoElement.HAVE_CURRENT_DATA
                                    && videoElement.webkitSupportsPresentationMode?.('picture-in-picture')) {
                                videoElement.dataset.pipEntering = 'true';
                                videoElement.webkitSetPresentationMode?.('picture-in-picture');
                            }
                        })
                        .catch(error => logger.warn('Failed to play video before entering WebKit PiP:', error));
                }
            } catch (error) {
                logger.warn('Failed to enter WebKit Picture-in-Picture:', error);
            } finally {
                enteringWebKitPiP = false;
            }
        };
        const exitWebKitPiP = () => {
            if (videoElement.webkitPresentationMode !== 'picture-in-picture') {
                return;
            }

            try {
                videoElement.webkitSetPresentationMode?.('inline');
            } catch (error) {
                logger.warn('Failed to exit WebKit Picture-in-Picture:', error);
            }
        };
        const onVisibilityChange = (event: Event) => {
            if (!event.isTrusted) {
                return;
            }

            if (document.hidden) {
                if (!webKitPiPDismissedWhileHiddenRef.current) {
                    enterWebKitPiP();
                }
            } else {
                webKitPiPDismissedWhileHiddenRef.current = false;
                exitWebKitPiP();
            }
        };
        const onPageHide = (event: PageTransitionEvent) => {
            if (event.persisted && !webKitPiPDismissedWhileHiddenRef.current) {
                enterWebKitPiP();
            }
        };
        const onPlaying = (event: Event) => {
            if (event.isTrusted && document.hidden && !webKitPiPDismissedWhileHiddenRef.current) {
                enterWebKitPiP();
            }
        };
        const onWebKitPresentationModeChanged = () => {
            delete videoElement.dataset.pipEntering;
            if (videoElement.webkitPresentationMode === 'picture-in-picture') {
                videoElement.play().catch(error =>
                    logger.warn('Failed to play WebKit Picture-in-Picture video:', error));
                onEnterPiP();
            } else {
                onLeavePiP();
            }
        };

        document.addEventListener('visibilitychange', onVisibilityChange);
        window.addEventListener('pagehide', onPageHide);
        document.addEventListener('pointerdown', primePiPPlayback, { passive: true });
        document.addEventListener('touchstart', primePiPPlayback, { passive: true });
        videoElement.addEventListener('pause', resumeWebKitPiPPlayback);
        videoElement.addEventListener('playing', onPlaying);
        videoElement.addEventListener('webkitpresentationmodechanged', onWebKitPresentationModeChanged);

        return () => {
            document.removeEventListener('visibilitychange', onVisibilityChange);
            window.removeEventListener('pagehide', onPageHide);
            document.removeEventListener('pointerdown', primePiPPlayback);
            document.removeEventListener('touchstart', primePiPPlayback);
            videoElement.removeEventListener('pause', resumeWebKitPiPPlayback);
            videoElement.removeEventListener('playing', onPlaying);
            videoElement.removeEventListener('webkitpresentationmodechanged', onWebKitPresentationModeChanged);
            exitWebKitPiP();
        };
    }, [ dispatch ]);

    /**
     * Effect: Electron-only window blur/focus and visibility change listeners.
     * Enters PiP on blur and exits on focus, matching the old AOT behavior.
     */
    useEffect(() => {
        const videoElement = videoRef.current;

        if (!videoElement || !browser.isElectron()) {
            return;
        }

        const onWindowBlur = () => dispatch(handleWindowBlur(videoElement));
        const onWindowFocus = () => {

            // In the use case where the PiP is closed by the 'X' or 'back to main window' buttons, this handler is
            // called before the leavepictureinpicture handler. From there we call document.exitPictureInPicture()
            // which seems to put Chrome into a weird state - document.exitPictureInPicture() never resolves, the
            // leavepictureinpicture is never triggered and it is not possible to display PiP again.
            // This is probably a browser bug. To workaround it we have the 100ms timeout here. This way this event
            // is triggered after the leavepictureinpicture event and everything seems to work well.
            setTimeout(() => {
                dispatch(handleWindowFocus());
            }, FOCUS_CHECK_DELAY_MS);
        };
        const onVisibilityChange = () => {
            if (document.hidden) {
                onWindowBlur();
            }
        };

        window.addEventListener('blur', onWindowBlur);
        window.addEventListener('focus', onWindowFocus);
        document.addEventListener('visibilitychange', onVisibilityChange);

        // Check if window is already blurred on mount (handles PiP enable while app is in background).
        // Wait for video to be ready before attempting PiP (canvas stream may not be attached yet).
        const checkFocusAndEnterPiP = () => {
            if (!document.hasFocus()) {
                onWindowBlur();
            }
        };

        if (videoElement.readyState >= 1) {
            // Video already has metadata loaded (e.g., real video track was already attached).
            checkFocusAndEnterPiP();
        } else {
            // Wait for video source to be ready (e.g., canvas stream being created).
            videoElement.addEventListener('loadedmetadata', checkFocusAndEnterPiP, { once: true });
        }

        return () => {
            window.removeEventListener('blur', onWindowBlur);
            window.removeEventListener('focus', onWindowFocus);
            document.removeEventListener('visibilitychange', onVisibilityChange);
            videoElement.removeEventListener('loadedmetadata', checkFocusAndEnterPiP);
        };
    }, [ dispatch ]);

    /**
     * Effect: Web browsers without Document PiP (and non-WebKit / non-Electron):
     * Enable autoPictureInPicture and MediaSession enterpictureinpicture (for Android Chrome),
     * plus fallback Video PiP on tab switches (`document.hidden`).
     */
    useEffect(() => {
        const videoElement = videoRef.current as (HTMLVideoElement & { autoPictureInPicture?: boolean; }) | null;

        if (!videoElement
                || browser.isWebKitBased()
                || browser.isElectron()
                || isDocumentPiPSupported()
                || !pipAllowedByConfig
                || !document.pictureInPictureEnabled) {
            return;
        }

        videoElement.autoPictureInPicture = true;

        const primePlayback = () => {
            if (videoElement.paused && videoElement.srcObject) {
                videoElement.play().catch(() => {
                    // Ignore autoplay restrictions before interaction.
                });
            }
        };

        const syncPlaybackState = () => {
            if ('mediaSession' in navigator) {
                try {
                    navigator.mediaSession.playbackState = videoElement.paused ? 'paused' : 'playing';
                } catch {
                    // Ignore unsupported playbackState updates.
                }
            }
        };

        const requestVideoPiP = () => {
            if (document.pictureInPictureElement || videoElement.readyState < 1) {
                return;
            }

            videoElement.requestPictureInPicture().catch((err: Error) => {
                if (err?.name === 'NotAllowedError') {
                    autoPipDeniedRef.current = true;
                    logger.info('Browser blocked automatic Video PiP on tab switch; manual PiP toolbar toggle remains available');
                } else {
                    logger.debug('Automatic Video PiP request skipped:', err?.message || err);
                }
            });
        };

        let mediaSessionEnterRegistered = false;

        if ('mediaSession' in navigator && typeof navigator.mediaSession?.setActionHandler === 'function') {
            try {
                navigator.mediaSession.setActionHandler('enterpictureinpicture', () => {
                    requestVideoPiP();
                });
                mediaSessionEnterRegistered = true;
            } catch (error) {
                logger.debug('MediaSession enterpictureinpicture not supported for Video PiP:', error);
            }
        }

        const onVisibilityChange = () => {
            if (document.hidden) {
                if (autoPipDeniedRef.current) {
                    return;
                }
                requestVideoPiP();
            } else {
                autoPipDeniedRef.current = false;
                if (document.pictureInPictureElement === videoElement) {
                    dispatch(exitPiP());
                }
            }
        };

        syncPlaybackState();
        document.addEventListener('visibilitychange', onVisibilityChange);
        document.addEventListener('pointerdown', primePlayback, { passive: true });
        document.addEventListener('touchstart', primePlayback, { passive: true });
        videoElement.addEventListener('playing', syncPlaybackState);

        return () => {
            document.removeEventListener('visibilitychange', onVisibilityChange);
            document.removeEventListener('pointerdown', primePlayback);
            document.removeEventListener('touchstart', primePlayback);
            videoElement.removeEventListener('playing', syncPlaybackState);
            if (mediaSessionEnterRegistered) {
                try {
                    navigator.mediaSession.setActionHandler('enterpictureinpicture', null);
                } catch {
                    // Ignore cleanup errors.
                }
            }
        };
    }, [ dispatch, pipAllowedByConfig ]);

    /**
     * Effect: PiP enter/leave event listeners.
     * Updates Redux state when browser PiP events occur.
     */
    useEffect(() => {
        const videoElement = videoRef.current;

        if (!videoElement || browser.isWebKitBased()) {
            return;
        }

        const onEnterPiP = () => {
            dispatch(handlePipEnterEvent());
        };
        const onLeavePiP = () => {
            dispatch(handlePiPLeaveEvent());
        };

        videoElement.addEventListener('enterpictureinpicture', onEnterPiP);
        videoElement.addEventListener('leavepictureinpicture', onLeavePiP);

        return () => {
            videoElement.removeEventListener('enterpictureinpicture', onEnterPiP);
            videoElement.removeEventListener('leavepictureinpicture', onLeavePiP);
        };
    }, [ dispatch ]);

    return (
        <video
            autoPlay = { true }
            className = { browser.isWebKitBased() ? classes.webKitVideo : classes.hiddenVideo }
            id = 'pipVideo'
            muted = { true }
            playsInline = { true }
            ref = { videoRef } />
    );
};

export default PiPVideoElement;
