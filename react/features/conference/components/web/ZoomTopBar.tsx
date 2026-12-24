import {
    Check,
    Copy,
    Info,
    LayoutGrid,
    Lock,
    Maximize2,
    Minimize2,
    PictureInPicture2,
    ShieldCheck,
    SquareUser,
    X
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';

import { IReduxState } from '../../../app/types';
import { getActiveMeetingSession, getAuthUser } from '../../../auth/functions';
import { getConferenceName } from '../../../base/conference/functions';
import { getInviteURL } from '../../../base/connection/functions';
import { getWebCapabilities } from '../../../base/environment/capabilities.web';
import { isMobileBrowser } from '../../../base/environment/utils';
import { JitsiRecordingConstants } from '../../../base/lib-jitsi-meet';
import { getParticipantCount } from '../../../base/participants/functions';
import { copyText } from '../../../base/util/copyText.web';
import { togglePip } from '../../../pip/actions';
import { shouldShowPiP } from '../../../pip/functions';
import RecordingLabel from '../../../recording/components/web/RecordingLabel';
import TranscribingLabel from '../../../recording/components/web/TranscribingLabel';
import TimeTimerPill from '../../../time-timer/components/web/TimeTimerPill';
import { isTimeTimerVisible } from '../../../time-timer/functions';
import { setFullScreen } from '../../../toolbox/actions.web';
import { toggleTileView } from '../../../video-layout/actions.any';
import { shouldDisplayTileView } from '../../../video-layout/functions.any';
import VisitorsCountLabel from '../../../visitors/components/web/VisitorsCountLabel';
import ConferenceTimer from '../ConferenceTimer';

import RaisedHandsCountLabel from './RaisedHandsCountLabel';

const ZoomTopBar: React.FC = () => {
    const dispatch = useDispatch();
    const subject = useSelector(getConferenceName);
    const room = useSelector((state: IReduxState) => state['features/base/conference'].room);
    const locked = useSelector((state: IReduxState) => Boolean(state['features/base/conference'].locked));
    const password = useSelector((state: IReduxState) => state['features/base/conference'].password);
    const e2eeEnabled = useSelector((state: IReduxState) => Boolean(state['features/e2ee']?.enabled));
    const activeSession = useSelector(getActiveMeetingSession);
    const authUser = useSelector(getAuthUser);
    const hostDisplayName = activeSession?.isHost ? (authUser?.name || authUser?.email) : undefined;
    const inviteUrl = useSelector(getInviteURL);
    const isTileView = useSelector(shouldDisplayTileView);
    const fullScreen = useSelector((state: IReduxState) => Boolean(state['features/toolbox']?.fullScreen));
    const participantCount = useSelector(getParticipantCount);
    const timerActive = useSelector(isTimeTimerVisible);
    const hideConferenceTimer = useSelector((state: IReduxState) =>
        Boolean(state['features/base/config']?.hideConferenceTimer));
    const pipEnabled = useSelector(shouldShowPiP);
    const isPiPActive = useSelector((state: IReduxState) => Boolean(state['features/pip']?.isPiPActive));
    const capabilities = useMemo(() => getWebCapabilities(), []);
    const isMobile = isMobileBrowser();
    const showMobilePiPButton = isMobile && pipEnabled && capabilities.pip.userInitiatedSupported;

    const [ infoOpen, setInfoOpen ] = useState(false);
    const [ copied, setCopied ] = useState(false);
    const [ showIosHint, setShowIosHint ] = useState(false);
    const infoRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!capabilities.isIosWebKit) {
            return;
        }

        const onBackgroundInterrupted = () => {
            try {
                if (window.sessionStorage?.getItem('faceonn_ios_pip_hint_dismissed') === '1') {
                    return;
                }
            } catch {
                // Ignore storage errors.
            }
            setShowIosHint(true);
        };

        window.addEventListener('faceonn:ios-camera-interrupted', onBackgroundInterrupted);

        return () => window.removeEventListener('faceonn:ios-camera-interrupted', onBackgroundInterrupted);
    }, [ capabilities.isIosWebKit ]);

    useEffect(() => {
        if (!infoOpen) {
            return;
        }
        const handleOutside = (e: MouseEvent) => {
            if (infoRef.current && !infoRef.current.contains(e.target as Node)) {
                setInfoOpen(false);
            }
        };

        document.addEventListener('mousedown', handleOutside);

        return () => document.removeEventListener('mousedown', handleOutside);
    }, [ infoOpen ]);

    const handleCopyLink = useCallback(() => {
        copyText(inviteUrl);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    }, [ inviteUrl ]);

    const handleToggleView = useCallback(() => {
        dispatch(toggleTileView());
    }, [ dispatch ]);

    const handleToggleFullscreen = useCallback(() => {
        dispatch(setFullScreen(!fullScreen));
    }, [ dispatch, fullScreen ]);

    const handleToggleInfo = useCallback(() => {
        setInfoOpen(prev => !prev);
    }, []);

    const handleTogglePiP = useCallback(() => {
        dispatch(togglePip());
    }, [ dispatch ]);

    const handleDismissIosHint = useCallback(() => {
        setShowIosHint(false);
        try {
            window.sessionStorage?.setItem('faceonn_ios_pip_hint_dismissed', '1');
        } catch {
            // Ignore storage errors.
        }
    }, []);

    const meetingTitle = subject || activeSession?.title || room || 'Faceonn Meeting';

    return (
        <div className = 'zoom-topbar'>
            <div className = 'zoom-topbar-left'>
                <div
                    className = 'zoom-meeting-info-wrap'
                    ref = { infoRef }>
                    <button
                        aria-expanded = { infoOpen }
                        aria-label = 'Meeting information'
                        className = { `zoom-meeting-title-pill${infoOpen ? ' is-open' : ''}` }
                        onClick = { handleToggleInfo }
                        type = 'button'>
                        {e2eeEnabled ? (
                            <ShieldCheck
                                className = 'zoom-info-shield'
                                size = { 15 } />
                        ) : (
                            <Info
                                className = 'zoom-info-icon'
                                size = { 15 } />
                        )}
                        <span className = 'zoom-meeting-title-text'>{ meetingTitle }</span>
                        {locked && (
                            <Lock
                                className = 'zoom-info-lock'
                                size = { 12 } />
                        )}
                    </button>

                    {infoOpen && (
                        <div className = 'zoom-meeting-info-popover'>
                            <div className = 'zoom-info-popover-header'>
                                <span className = 'zoom-info-popover-title'>{ meetingTitle }</span>
                                {e2eeEnabled && (
                                    <span className = 'zoom-info-badge-green'>
                                        <ShieldCheck size = { 12 } /> Encrypted
                                    </span>
                                )}
                            </div>
                            <div className = 'zoom-info-popover-rows'>
                                <div className = 'zoom-info-row'>
                                    <span className = 'zoom-info-label'>Meeting ID</span>
                                    <span className = 'zoom-info-value'>{ activeSession?.publicRoomId || room || '—' }</span>
                                </div>
                                {hostDisplayName && (
                                    <div className = 'zoom-info-row'>
                                        <span className = 'zoom-info-label'>Host</span>
                                        <span className = 'zoom-info-value'>{ hostDisplayName }</span>
                                    </div>
                                )}
                                {password && (
                                    <div className = 'zoom-info-row'>
                                        <span className = 'zoom-info-label'>Passcode</span>
                                        <span className = 'zoom-info-value'>{ password }</span>
                                    </div>
                                )}
                                <div className = 'zoom-info-row'>
                                    <span className = 'zoom-info-label'>Invite Link</span>
                                    <span className = 'zoom-info-value zoom-info-link'>{ inviteUrl }</span>
                                </div>
                            </div>
                            <button
                                className = 'zoom-info-copy-btn'
                                onClick = { handleCopyLink }
                                type = 'button'>
                                {copied ? <Check size = { 14 } /> : <Copy size = { 14 } />}
                                <span>{ copied ? 'Copied invite link' : 'Copy Link' }</span>
                            </button>
                        </div>
                    )}
                </div>

                <div className = 'zoom-topbar-badges'>
                    {timerActive ? <TimeTimerPill /> : (!hideConferenceTimer && <ConferenceTimer />)}
                    <RecordingLabel mode = { JitsiRecordingConstants.mode.FILE } />
                    <RecordingLabel mode = { JitsiRecordingConstants.mode.STREAM } />
                    <TranscribingLabel />
                    <RaisedHandsCountLabel />
                    <VisitorsCountLabel />
                </div>
            </div>

            <div className = 'zoom-topbar-right'>
                {showMobilePiPButton && (
                    <button
                        aria-label = { isPiPActive ? 'Exit Picture-in-Picture' : 'Enter Picture-in-Picture' }
                        aria-pressed = { isPiPActive }
                        className = { `zoom-pip-btn${isPiPActive ? ' is-active' : ''}` }
                        onClick = { handleTogglePiP }
                        title = { capabilities.pip.mode === 'user-gesture-required'
                            ? 'Tap PiP before switching apps on iPhone Safari'
                            : 'Picture-in-Picture' }
                        type = 'button'>
                        <PictureInPicture2 size = { 15 } />
                        <span>PiP</span>
                    </button>
                )}
                {participantCount > 1 && (
                    <button
                        aria-label = { isTileView ? 'Switch to Speaker View' : 'Switch to Gallery View' }
                        className = { `zoom-view-btn${isTileView ? ' is-active' : ''}` }
                        onClick = { handleToggleView }
                        title = { isTileView ? 'Speaker View' : 'Gallery View' }
                        type = 'button'>
                        {isTileView ? <SquareUser size = { 15 } /> : <LayoutGrid size = { 15 } />}
                        <span>{ isTileView ? 'Speaker' : 'View' }</span>
                    </button>
                )}
                <button
                    aria-label = { fullScreen ? 'Exit fullscreen' : 'Fullscreen' }
                    className = 'zoom-fullscreen-btn'
                    onClick = { handleToggleFullscreen }
                    title = { fullScreen ? 'Exit Fullscreen (S)' : 'Fullscreen (S)' }
                    type = 'button'>
                    {fullScreen ? <Minimize2 size = { 15 } /> : <Maximize2 size = { 15 } />}
                </button>
            </div>
            {showIosHint && (
                <div
                    className = 'zoom-ios-pip-banner'
                    role = 'status'>
                    <span>
                        iOS Safari pauses camera in background. Tap <strong>PiP</strong> first or use the Faceonn iOS app.
                    </span>
                    <button
                        aria-label = 'Dismiss notice'
                        className = 'zoom-ios-pip-dismiss'
                        onClick = { handleDismissIosHint }
                        type = 'button'>
                        <X size = { 14 } />
                    </button>
                </div>
            )}
        </div>
    );
};

export default ZoomTopBar;
