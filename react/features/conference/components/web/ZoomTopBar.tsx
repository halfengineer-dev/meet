import {
    Check,
    Copy,
    Info,
    LayoutGrid,
    Lock,
    Maximize2,
    Minimize2,
    ShieldCheck,
    SquareUser
} from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';

import { IReduxState } from '../../../app/types';
import { getActiveMeetingSession, getAuthUser } from '../../../auth/functions';
import { getConferenceName } from '../../../base/conference/functions';
import { getInviteURL } from '../../../base/connection/functions';
import { JitsiRecordingConstants } from '../../../base/lib-jitsi-meet';
import { getParticipantCount } from '../../../base/participants/functions';
import { copyText } from '../../../base/util/copyText.web';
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

    const [ infoOpen, setInfoOpen ] = useState(false);
    const [ copied, setCopied ] = useState(false);
    const infoRef = useRef<HTMLDivElement>(null);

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
        </div>
    );
};

export default ZoomTopBar;
