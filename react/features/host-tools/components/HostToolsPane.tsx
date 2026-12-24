import {
    Captions,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    ExternalLink,
    Globe,
    MessageSquare,
    Mic,
    PenLine,
    Share,
    Sparkles,
    UserPen,
    Video,
    X
} from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';

import { IReduxState } from '../../app/types';
import {
    requestDisableAudioModeration,
    requestDisableDesktopModeration,
    requestDisableVideoModeration,
    requestEnableAudioModeration,
    requestEnableDesktopModeration,
    requestEnableVideoModeration
} from '../../av-moderation/actions';
import { MEDIA_TYPE } from '../../av-moderation/constants';
import { isEnabled as isAvModerationEnabled } from '../../av-moderation/functions';
import { setPassword } from '../../base/conference/actions';
import { isLocalParticipantModerator } from '../../base/participants/functions';
import E2EESection from '../../e2ee/components/E2EESection';
import { toggleLobbyMode } from '../../lobby/actions';
import PasswordSection from '../../security/components/security-dialog/web/PasswordSection';
import { toggleLanguageSelectorDialog, toggleRequestingSubtitles } from '../../subtitles/actions.web';
import { isTranscribing } from '../../transcribing/functions';
import {
    closeHostTools,
    setHostMeetingNotes,
    setHostPermissions,
    setHostToolsSubview
} from '../actions';

import ZoomSwitch from './ZoomSwitch';

const HostToolsPane: React.FC = () => {
    const dispatch = useDispatch<any>();
    const isOpen = useSelector((state: IReduxState) => Boolean(state['features/host-tools']?.isOpen));
    const subview = useSelector((state: IReduxState) => state['features/host-tools']?.subview ?? 'main');
    const permissions = useSelector((state: IReduxState) => state['features/host-tools']?.permissions);
    const notes = useSelector((state: IReduxState) => state['features/host-tools']?.notes ?? '');

    const isModerator = useSelector(isLocalParticipantModerator);
    const conference = useSelector((state: IReduxState) => state['features/base/conference'].conference);
    const locked = useSelector((state: IReduxState) => Boolean(state['features/base/conference'].locked));
    const lobbyEnabled = useSelector((state: IReduxState) => Boolean(state['features/lobby'].lobbyEnabled));
    const e2eeSupported = useSelector((state: IReduxState) => state['features/base/conference'].e2eeSupported);
    const requestingSubtitles = useSelector((state: IReduxState) => state['features/subtitles']._requestingSubtitles);
    const transcribing = useSelector(isTranscribing);

    const isAudioModerationOn = useSelector(isAvModerationEnabled(MEDIA_TYPE.AUDIO));
    const isVideoModerationOn = useSelector(isAvModerationEnabled(MEDIA_TYPE.VIDEO));
    const isDesktopModerationOn = useSelector(isAvModerationEnabled(MEDIA_TYPE.DESKTOP));

    const [ isPoppedOut, setIsPoppedOut ] = useState(false);
    const paneRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (isOpen) {
            paneRef.current?.focus();
        }
    }, [ isOpen ]);

    const onClose = useCallback(() => {
        dispatch(closeHostTools());
    }, [ dispatch ]);

    const onBackToMain = useCallback(() => {
        dispatch(setHostToolsSubview('main'));
    }, [ dispatch ]);

    const onOpenShare = useCallback(() => {
        dispatch(setHostToolsSubview('share'));
    }, [ dispatch ]);

    const onOpenAdvanced = useCallback(() => {
        dispatch(setHostToolsSubview('advanced'));
    }, [ dispatch ]);

    const onOpenNotes = useCallback(() => {
        dispatch(setHostToolsSubview('notes'));
    }, [ dispatch ]);

    const onOpenCaptions = useCallback(() => {
        dispatch(setHostToolsSubview('captions'));
    }, [ dispatch ]);

    const onTogglePopout = useCallback(() => {
        setIsPoppedOut(prev => !prev);
    }, []);

    const onToggleWaitingRoom = useCallback((nextVal: boolean) => {
        dispatch(toggleLobbyMode(nextVal));
    }, [ dispatch ]);

    const onToggleLockMeeting = useCallback((nextVal: boolean) => {
        if (!conference) {
            return;
        }
        if (nextVal) {
            const generatedCode = String(Math.floor(100000 + Math.random() * 900000));

            dispatch(setPassword(conference, conference.lock, generatedCode));
        } else {
            dispatch(setPassword(conference, conference.lock, ''));
        }
    }, [ conference, dispatch ]);

    const onToggleUnmuteSelf = useCallback((allowUnmute: boolean) => {
        if (allowUnmute) {
            dispatch(requestDisableAudioModeration());
        } else {
            dispatch(requestEnableAudioModeration());
        }
    }, [ dispatch ]);

    const onToggleStartVideo = useCallback((allowVideo: boolean) => {
        if (allowVideo) {
            dispatch(requestDisableVideoModeration());
        } else {
            dispatch(requestEnableVideoModeration());
        }
    }, [ dispatch ]);

    const onToggleShareScreen = useCallback((allowShare: boolean) => {
        if (allowShare) {
            dispatch(requestDisableDesktopModeration());
        } else {
            dispatch(requestEnableDesktopModeration());
        }
    }, [ dispatch ]);

    const onToggleChatPermission = useCallback((val: boolean) => {
        dispatch(setHostPermissions({ allowChat: val }));
    }, [ dispatch ]);

    const onToggleRenamePermission = useCallback((val: boolean) => {
        dispatch(setHostPermissions({ allowRename: val }));
    }, [ dispatch ]);

    const onToggleLanguagePermission = useCallback((val: boolean) => {
        dispatch(setHostPermissions({ allowLanguageChange: val }));
    }, [ dispatch ]);

    const onToggleWhiteboardPermission = useCallback((val: boolean) => {
        dispatch(setHostPermissions({ allowWhiteboard: val }));
    }, [ dispatch ]);

    const onChangeScreenMaxCount = useCallback((e: React.ChangeEvent<HTMLSelectElement>) => {
        dispatch(setHostPermissions({
            screenShareMaxCount: e.target.value as 'one' | 'multiple'
        }));
    }, [ dispatch ]);

    const onChangeScreenOverride = useCallback((e: React.ChangeEvent<HTMLSelectElement>) => {
        dispatch(setHostPermissions({
            screenShareOverride: e.target.value as 'host' | 'all'
        }));
    }, [ dispatch ]);

    const onChangeWhiteboardOverride = useCallback((e: React.ChangeEvent<HTMLSelectElement>) => {
        dispatch(setHostPermissions({
            whiteboardOverride: e.target.value as 'host' | 'all'
        }));
    }, [ dispatch ]);

    const onChangeWhiteboardInitiate = useCallback((e: React.ChangeEvent<HTMLSelectElement>) => {
        dispatch(setHostPermissions({
            whiteboardInitiate: e.target.value as 'host' | 'all'
        }));
    }, [ dispatch ]);

    const onToggleSubtitles = useCallback(() => {
        dispatch(toggleRequestingSubtitles());
    }, [ dispatch ]);

    const onOpenLanguageDialog = useCallback(() => {
        dispatch(toggleLanguageSelectorDialog());
    }, [ dispatch ]);

    const onNotesChange = useCallback((e: React.ChangeEvent<HTMLTextAreaElement>) => {
        dispatch(setHostMeetingNotes(e.target.value));
    }, [ dispatch ]);

    const onTurnAllOff = useCallback(() => {
        dispatch(requestEnableAudioModeration());
        dispatch(requestEnableVideoModeration());
        dispatch(requestEnableDesktopModeration());
        dispatch(setHostPermissions({
            allowChat: false,
            allowRename: false,
            allowLanguageChange: false,
            allowWhiteboard: false
        }));
    }, [ dispatch ]);

    if (!isOpen) {
        return null;
    }

    const headerTitle = subview === 'share'
        ? 'Share'
        : subview === 'advanced'
            ? 'Advanced'
            : subview === 'captions'
                ? 'Captions'
                : subview === 'notes'
                    ? 'My Notes'
                    : 'Host tools';

    return (
        <aside
            aria-label = { headerTitle }
            className = { `zoom-side-panel zoom-host-tools-panel${isPoppedOut ? ' is-expanded' : ''}` }
            id = 'host-tools-pane'
            ref = { paneRef }
            tabIndex = { -1 }>
            <div className = 'zoom-side-panel-header'>
                <div className = 'zoom-side-panel-header-left'>
                    {subview !== 'main' && (
                        <button
                            aria-label = 'Back to Host tools'
                            className = 'zoom-panel-back-btn'
                            onClick = { onBackToMain }
                            type = 'button'>
                            <ChevronLeft size = { 16 } />
                        </button>
                    )}
                </div>
                <h2 className = 'zoom-side-panel-title'>{ headerTitle }</h2>
                <div className = 'zoom-side-panel-header-actions'>
                    <button
                        aria-label = 'Toggle panel width'
                        className = 'zoom-panel-icon-btn'
                        onClick = { onTogglePopout }
                        title = { isPoppedOut ? 'Compact panel' : 'Expand panel' }
                        type = 'button'>
                        <ExternalLink size = { 15 } />
                    </button>
                    <button
                        aria-label = 'Close'
                        className = 'zoom-panel-icon-btn'
                        onClick = { onClose }
                        title = 'Close'
                        type = 'button'>
                        <X size = { 16 } />
                    </button>
                </div>
            </div>

            <div className = 'zoom-host-tools-body'>
                {subview === 'main' && (
                    <>
                        <div className = 'zoom-host-section'>
                            <div className = 'zoom-host-section-title'>Meeting controls</div>

                            <div className = 'zoom-host-row'>
                                <span className = 'zoom-host-row-label'>Waiting room</span>
                                <ZoomSwitch
                                    ariaLabel = 'Waiting room'
                                    checked = { lobbyEnabled }
                                    disabled = { !isModerator }
                                    onChange = { onToggleWaitingRoom } />
                            </div>

                            <div className = 'zoom-host-row'>
                                <span className = 'zoom-host-row-label'>Lock meeting</span>
                                <ZoomSwitch
                                    ariaLabel = 'Lock meeting'
                                    checked = { locked }
                                    disabled = { !isModerator }
                                    onChange = { onToggleLockMeeting } />
                            </div>

                            <button
                                className = 'zoom-host-nav-row'
                                onClick = { onOpenAdvanced }
                                type = 'button'>
                                <span className = 'zoom-host-row-label'>Advanced</span>
                                <ChevronRight
                                    className = 'zoom-host-chevron'
                                    size = { 16 } />
                            </button>
                        </div>

                        <div className = 'zoom-host-divider' />

                        <div className = 'zoom-host-section'>
                            <div className = 'zoom-host-section-header'>
                                <span className = 'zoom-host-section-title'>Participant permissions</span>
                                <button
                                    className = 'zoom-host-pill-btn'
                                    onClick = { onTurnAllOff }
                                    type = 'button'>
                                    Turn all off
                                </button>
                            </div>

                            <div className = 'zoom-host-row'>
                                <span className = 'zoom-host-row-left'>
                                    <Mic
                                        className = 'zoom-host-row-icon'
                                        size = { 16 } />
                                    <span className = 'zoom-host-row-label'>Unmute self</span>
                                </span>
                                <ZoomSwitch
                                    ariaLabel = 'Unmute self'
                                    checked = { !isAudioModerationOn }
                                    disabled = { !isModerator }
                                    onChange = { onToggleUnmuteSelf } />
                            </div>

                            <div className = 'zoom-host-row'>
                                <span className = 'zoom-host-row-left'>
                                    <Video
                                        className = 'zoom-host-row-icon'
                                        size = { 16 } />
                                    <span className = 'zoom-host-row-label'>Start video</span>
                                </span>
                                <ZoomSwitch
                                    ariaLabel = 'Start video'
                                    checked = { !isVideoModerationOn }
                                    disabled = { !isModerator }
                                    onChange = { onToggleStartVideo } />
                            </div>

                            <div className = 'zoom-host-row'>
                                <span className = 'zoom-host-row-left'>
                                    <MessageSquare
                                        className = 'zoom-host-row-icon'
                                        size = { 16 } />
                                    <span className = 'zoom-host-row-label'>Chat</span>
                                </span>
                                <ZoomSwitch
                                    ariaLabel = 'Chat'
                                    checked = { permissions?.allowChat ?? true }
                                    onChange = { onToggleChatPermission } />
                            </div>

                            <div className = 'zoom-host-row'>
                                <span className = 'zoom-host-row-left'>
                                    <UserPen
                                        className = 'zoom-host-row-icon'
                                        size = { 16 } />
                                    <span className = 'zoom-host-row-label'>Rename self</span>
                                </span>
                                <ZoomSwitch
                                    ariaLabel = 'Rename self'
                                    checked = { permissions?.allowRename ?? true }
                                    onChange = { onToggleRenamePermission } />
                            </div>

                            <div className = 'zoom-host-row'>
                                <span className = 'zoom-host-row-left'>
                                    <Globe
                                        className = 'zoom-host-row-icon'
                                        size = { 16 } />
                                    <span className = 'zoom-host-row-label'>Update meeting language</span>
                                </span>
                                <ZoomSwitch
                                    ariaLabel = 'Update meeting language'
                                    checked = { permissions?.allowLanguageChange ?? true }
                                    onChange = { onToggleLanguagePermission } />
                            </div>

                            <button
                                className = 'zoom-host-nav-row'
                                onClick = { onOpenNotes }
                                type = 'button'>
                                <span className = 'zoom-host-row-left'>
                                    <Sparkles
                                        className = 'zoom-host-row-icon'
                                        size = { 16 } />
                                    <span className = 'zoom-host-row-label'>Faceonn AI</span>
                                </span>
                                <ChevronRight
                                    className = 'zoom-host-chevron'
                                    size = { 16 } />
                            </button>

                            <button
                                className = 'zoom-host-nav-row'
                                onClick = { onOpenShare }
                                type = 'button'>
                                <span className = 'zoom-host-row-left'>
                                    <Share
                                        className = 'zoom-host-row-icon'
                                        size = { 16 } />
                                    <span className = 'zoom-host-row-label'>Share</span>
                                </span>
                                <ChevronRight
                                    className = 'zoom-host-chevron'
                                    size = { 16 } />
                            </button>

                            <button
                                className = 'zoom-host-nav-row'
                                onClick = { onOpenNotes }
                                type = 'button'>
                                <span className = 'zoom-host-row-left'>
                                    <PenLine
                                        className = 'zoom-host-row-icon'
                                        size = { 16 } />
                                    <span className = 'zoom-host-row-label'>My Notes</span>
                                </span>
                                <ChevronRight
                                    className = 'zoom-host-chevron'
                                    size = { 16 } />
                            </button>

                            <button
                                className = 'zoom-host-nav-row'
                                onClick = { onOpenCaptions }
                                type = 'button'>
                                <span className = 'zoom-host-row-left'>
                                    <Captions
                                        className = 'zoom-host-row-icon'
                                        size = { 16 } />
                                    <span className = 'zoom-host-row-label'>Captions</span>
                                </span>
                                <ChevronRight
                                    className = 'zoom-host-chevron'
                                    size = { 16 } />
                            </button>
                        </div>
                    </>
                )}

                {subview === 'share' && (
                    <>
                        <div className = 'zoom-host-section'>
                            <div className = 'zoom-host-section-title'>Screen</div>

                            <div className = 'zoom-host-row'>
                                <span className = 'zoom-host-row-label'>Share screen</span>
                                <ZoomSwitch
                                    ariaLabel = 'Share screen'
                                    checked = { !isDesktopModerationOn }
                                    disabled = { !isModerator }
                                    onChange = { onToggleShareScreen } />
                            </div>

                            <div className = 'zoom-host-field'>
                                <label className = 'zoom-host-field-label'>
                                    How many participants can share at a time
                                </label>
                                <div className = 'zoom-host-select-wrap'>
                                    <select
                                        className = 'zoom-host-select'
                                        onChange = { onChangeScreenMaxCount }
                                        value = { permissions?.screenShareMaxCount ?? 'one' }>
                                        <option value = 'one'>One participant can share at a time</option>
                                        <option value = 'multiple'>Multiple participants can share simultaneously</option>
                                    </select>
                                    <ChevronDown
                                        className = 'zoom-host-select-arrow'
                                        size = { 15 } />
                                </div>
                            </div>

                            <div className = 'zoom-host-field'>
                                <label className = 'zoom-host-field-label'>
                                    Who can override sharing
                                </label>
                                <div className = 'zoom-host-select-wrap'>
                                    <select
                                        className = 'zoom-host-select'
                                        disabled = { permissions?.screenShareMaxCount === 'multiple' || isDesktopModerationOn }
                                        onChange = { onChangeScreenOverride }
                                        value = { permissions?.screenShareOverride ?? 'host' }>
                                        <option value = 'host'>Host Only</option>
                                        <option value = 'all'>All Participants</option>
                                    </select>
                                    <ChevronDown
                                        className = 'zoom-host-select-arrow'
                                        size = { 15 } />
                                </div>
                            </div>
                        </div>

                        <div className = 'zoom-host-divider' />

                        <div className = 'zoom-host-section'>
                            <div className = 'zoom-host-section-title'>Whiteboards</div>

                            <div className = 'zoom-host-row'>
                                <span className = 'zoom-host-row-label'>Share whiteboard</span>
                                <ZoomSwitch
                                    ariaLabel = 'Share whiteboard'
                                    checked = { permissions?.allowWhiteboard ?? true }
                                    onChange = { onToggleWhiteboardPermission } />
                            </div>

                            <div className = 'zoom-host-field'>
                                <label className = 'zoom-host-field-label'>
                                    Who can override sharing
                                </label>
                                <div className = 'zoom-host-select-wrap'>
                                    <select
                                        className = 'zoom-host-select'
                                        onChange = { onChangeWhiteboardOverride }
                                        value = { permissions?.whiteboardOverride ?? 'host' }>
                                        <option value = 'host'>Host Only</option>
                                        <option value = 'all'>All Participants</option>
                                    </select>
                                    <ChevronDown
                                        className = 'zoom-host-select-arrow'
                                        size = { 15 } />
                                </div>
                            </div>

                            <div className = 'zoom-host-field'>
                                <label className = 'zoom-host-field-label'>
                                    Who can initiate new whiteboard
                                </label>
                                <div className = 'zoom-host-select-wrap'>
                                    <select
                                        className = 'zoom-host-select'
                                        onChange = { onChangeWhiteboardInitiate }
                                        value = { permissions?.whiteboardInitiate ?? 'all' }>
                                        <option value = 'all'>All Participants</option>
                                        <option value = 'host'>Host Only</option>
                                    </select>
                                    <ChevronDown
                                        className = 'zoom-host-select-arrow'
                                        size = { 15 } />
                                </div>
                            </div>
                        </div>
                    </>
                )}

                {subview === 'advanced' && (
                    <div className = 'zoom-host-section zoom-host-advanced'>
                        <div className = 'zoom-host-section-title'>Meeting Passcode & Encryption</div>
                        <div className = 'zoom-host-subcard'>
                            <PasswordSection />
                        </div>
                        {Boolean(e2eeSupported) && isModerator && (
                            <div className = 'zoom-host-subcard'>
                                <E2EESection />
                            </div>
                        )}
                    </div>
                )}

                {subview === 'captions' && (
                    <div className = 'zoom-host-section'>
                        <div className = 'zoom-host-section-title'>Live Captions & Transcription</div>
                        <div className = 'zoom-host-row'>
                            <span className = 'zoom-host-row-label'>Enable live captions</span>
                            <ZoomSwitch
                                ariaLabel = 'Enable live captions'
                                checked = { Boolean(requestingSubtitles || transcribing) }
                                onChange = { onToggleSubtitles } />
                        </div>
                        <button
                            className = 'zoom-host-nav-row'
                            onClick = { onOpenLanguageDialog }
                            type = 'button'>
                            <span className = 'zoom-host-row-left'>
                                <Globe
                                    className = 'zoom-host-row-icon'
                                    size = { 16 } />
                                <span className = 'zoom-host-row-label'>Select caption language</span>
                            </span>
                            <ChevronRight
                                className = 'zoom-host-chevron'
                                size = { 16 } />
                        </button>
                    </div>
                )}

                {subview === 'notes' && (
                    <div className = 'zoom-host-section'>
                        <div className = 'zoom-host-section-title'>Meeting Notes</div>
                        <p className = 'zoom-host-hint'>
                            Keep private notes during this meeting. Notes stay on your device for this session.
                        </p>
                        <textarea
                            className = 'zoom-host-notes-textarea'
                            onChange = { onNotesChange }
                            placeholder = 'Write meeting notes, action items, or key takeaways...'
                            rows = { 12 }
                            value = { notes } />
                    </div>
                )}
            </div>
        </aside>
    );
};

export default HostToolsPane;
