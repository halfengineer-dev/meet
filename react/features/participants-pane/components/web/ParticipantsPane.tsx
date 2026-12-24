import { ExternalLink, Search, X } from 'lucide-react';
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDispatch, useSelector } from 'react-redux';
import { makeStyles } from 'tss-react/mui';

import { IReduxState } from '../../../app/types';
import participantsPaneTheme from '../../../base/components/themes/participantsPaneTheme.json';
import { openDialog } from '../../../base/dialog/actions';
import { isMobileBrowser } from '../../../base/environment/utils.web';
import { getParticipantCountForDisplay, isLocalParticipantModerator } from '../../../base/participants/functions';
import { findAncestorByClass } from '../../../base/ui/functions.web';
import { isAddBreakoutRoomButtonVisible } from '../../../breakout-rooms/functions';
import { beginAddPeople } from '../../../invite/actions';
import { isButtonEnabled } from '../../../toolbox/functions.web';
import MuteEveryoneDialog from '../../../video-menu/components/web/MuteEveryoneDialog';
import { shouldDisplayCurrentVisitorsList } from '../../../visitors/functions';
import { close } from '../../actions.web';
import {
    getParticipantsPaneOpen,
    isMoreActionsVisible,
    isMuteAllVisible,
    shouldRenderInviteButton
} from '../../functions';
import { AddBreakoutRoomButton } from '../breakout-rooms/components/web/AddBreakoutRoomButton';
import { RoomList } from '../breakout-rooms/components/web/RoomList';

import CurrentVisitorsList from './CurrentVisitorsList';
import { FooterContextMenu } from './FooterContextMenu';
import LobbyParticipants from './LobbyParticipants';
import MeetingParticipants from './MeetingParticipants';
import VisitorsList from './VisitorsList';

/**
 * Interface representing the properties used for styles.
 *
 * @property {boolean} [isMobileBrowser] - Indicates whether the application is being accessed from a mobile browser.
 * @property {boolean} [isChatOpen] - Specifies whether the chat panel is currently open.
 */
interface IStylesProps {
    isChatOpen?: boolean;
}
const useStyles = makeStyles<IStylesProps>()((theme, { isChatOpen }) => {
    return {
        participantsPane: {
            backgroundColor: theme.palette.participantsPaneBackground,
            flexShrink: 0,
            position: 'relative',
            transition: 'width .16s ease-in-out',
            width: '315px',
            zIndex: isMobileBrowser() && isChatOpen ? -1 : 0,
            display: 'flex',
            flexDirection: 'column',
            fontWeight: 600,
            height: '100%',

            [[ '& > *:first-child', '& > *:last-child' ] as any]: {
                flexShrink: 0
            },

            '@media (max-width: 580px)': {
                height: '100dvh',
                position: 'fixed',
                left: 0,
                right: 0,
                top: 0,
                width: '100%'
            }
        },

        container: {
            boxSizing: 'border-box',
            flex: 1,
            overflowY: 'auto',
            position: 'relative',
            padding: `0 ${participantsPaneTheme.panePadding}px`,
            display: 'flex',
            flexDirection: 'column',

            '&::-webkit-scrollbar': {
                display: 'none'
            },

            // Temporary fix: Limit context menu width to prevent clipping
            // TODO: Long-term fix would be to portal context menus outside the scrollable container
            '& [class*="contextMenu"]': {
                maxWidth: '285px',

                '& [class*="contextMenuItem"]': {
                    whiteSpace: 'normal',

                    '& span': {
                        whiteSpace: 'normal',
                        wordBreak: 'break-word'
                    }
                }
            }
        },

        closeButton: {
            alignItems: 'center',
            cursor: 'pointer',
            display: 'flex',
            justifyContent: 'center'
        },

        header: {
            alignItems: 'center',
            boxSizing: 'border-box',
            display: 'flex',
            height: '60px',
            padding: `0 ${participantsPaneTheme.panePadding}px`,
            justifyContent: 'flex-end'
        },

        antiCollapse: {
            fontSize: 0,

            '&:first-child': {
                display: 'none'
            },

            '&:first-child + *': {
                marginTop: 0
            }
        },

        footer: {
            display: 'flex',
            justifyContent: 'flex-end',
            padding: `${theme.spacing(4)} ${participantsPaneTheme.panePadding}px`,

            '& > *:not(:last-child)': {
                marginRight: theme.spacing(3)
            }
        },

        footerMoreContainer: {
            position: 'relative'
        }
    };
});

const ParticipantsPane = () => {
    const isChatOpen = useSelector((state: IReduxState) => state['features/chat'].isOpen);
    const { classes } = useStyles({ isChatOpen });
    const paneOpen = useSelector(getParticipantsPaneOpen);
    const isBreakoutRoomsSupported = useSelector((state: IReduxState) => state['features/base/conference'])
        .conference?.getBreakoutRooms()?.isSupported();
    const showCurrentVisitorsList = useSelector(shouldDisplayCurrentVisitorsList);
    const showAddRoomButton = useSelector(isAddBreakoutRoomButtonVisible);
    const showFooter = useSelector(isLocalParticipantModerator);
    const showInviteButton = useSelector((state: IReduxState) =>
        shouldRenderInviteButton(state) && isButtonEnabled('invite', state));
    const participantsCount = useSelector(getParticipantCountForDisplay);
    const showMuteAllButton = useSelector(isMuteAllVisible);
    const showMoreActionsButton = useSelector(isMoreActionsVisible);
    const dispatch = useDispatch();
    const { t } = useTranslation();

    const [ contextOpen, setContextOpen ] = useState(false);
    const [ searchString, setSearchString ] = useState('');
    const [ showSearch, setShowSearch ] = useState(false);
    const [ isExpanded, setIsExpanded ] = useState(false);

    const paneRef = useRef<HTMLDivElement>(null);
    const triggerRef = useRef<HTMLElement | null>(null);

    const onWindowClickListener = useCallback((e: any) => {
        if (contextOpen && !findAncestorByClass(e.target, classes.footerMoreContainer)) {
            setContextOpen(false);
        }
    }, [ contextOpen ]);

    useEffect(() => {
        window.addEventListener('click', onWindowClickListener);

        return () => {
            window.removeEventListener('click', onWindowClickListener);
        };
    }, [ onWindowClickListener ]);
    useLayoutEffect(() => {
        if (paneOpen) {
            const activeElement = document.activeElement;

            if (activeElement instanceof HTMLElement) {
                triggerRef.current = activeElement;
            }

            paneRef.current?.focus();
        } else {
            triggerRef.current?.focus();
        }
    }, [ paneOpen ]);

    const onClosePane = useCallback(() => {
        dispatch(close());
    }, []);

    const onDrawerClose = useCallback(() => {
        setContextOpen(false);
    }, []);

    const onMuteAll = useCallback(() => {
        dispatch(openDialog('MuteEveryoneDialog', MuteEveryoneDialog));
    }, []);

    const onToggleContext = useCallback(() => {
        setContextOpen(open => !open);
    }, []);

    const onInvite = useCallback(() => {
        dispatch(beginAddPeople());
    }, [ dispatch ]);

    const onToggleSearch = useCallback(() => {
        setShowSearch(prev => {
            if (prev) {
                setSearchString('');
            }

            return !prev;
        });
    }, []);

    const onToggleExpanded = useCallback(() => {
        setIsExpanded(prev => !prev);
    }, []);

    if (!paneOpen) {
        return null;
    }

    return (
        <aside
            aria-label = { `Participants (${participantsCount})` }
            className = { `${classes.participantsPane} zoom-side-panel zoom-participants-panel${isExpanded ? ' is-expanded' : ''}` }
            id = 'participants-pane'
            ref = { paneRef }
            tabIndex = { -1 }>

            <div className = 'zoom-side-panel-header'>
                <div className = 'zoom-side-panel-header-left'>
                    <button
                        aria-label = 'Search participants'
                        className = { `zoom-panel-icon-btn${showSearch ? ' is-active' : ''}` }
                        onClick = { onToggleSearch }
                        title = 'Search participants'
                        type = 'button'>
                        <Search size = { 15 } />
                    </button>
                </div>
                <h2 className = 'zoom-side-panel-title'>
                    { `Participants (${participantsCount})` }
                </h2>
                <div className = 'zoom-side-panel-header-actions'>
                    <button
                        aria-label = 'Toggle panel width'
                        className = 'zoom-panel-icon-btn'
                        onClick = { onToggleExpanded }
                        title = { isExpanded ? 'Compact panel' : 'Expand panel' }
                        type = 'button'>
                        <ExternalLink size = { 15 } />
                    </button>
                    <button
                        aria-label = { t('participantsPane.close', 'Close') }
                        className = 'zoom-panel-icon-btn'
                        onClick = { onClosePane }
                        title = 'Close'
                        type = 'button'>
                        <X size = { 16 } />
                    </button>
                </div>
            </div>

            <div className = { classes.container }>
                <VisitorsList />
                <br className = { classes.antiCollapse } />
                <LobbyParticipants />
                <br className = { classes.antiCollapse } />
                <MeetingParticipants
                    hideHeader = { true }
                    hideInviteButton = { true }
                    hideSearch = { !showSearch }
                    searchString = { searchString }
                    setSearchString = { setSearchString } />
                {isBreakoutRoomsSupported && <RoomList searchString = { searchString } />}
                {showAddRoomButton && <AddBreakoutRoomButton />}
                {showCurrentVisitorsList && <CurrentVisitorsList searchString = { searchString } />}
            </div>

            {(showInviteButton || showFooter) && (
                <div className = { `${classes.footer} zoom-participants-footer` }>
                    {showInviteButton && (
                        <button
                            className = 'zoom-participants-pill-btn'
                            onClick = { onInvite }
                            type = 'button'>
                            Invite
                        </button>
                    )}
                    {showFooter && showMuteAllButton && (
                        <button
                            className = 'zoom-participants-pill-btn'
                            onClick = { onMuteAll }
                            type = 'button'>
                            Mute All
                        </button>
                    )}
                    {showFooter && showMoreActionsButton && (
                        <div className = { classes.footerMoreContainer }>
                            <button
                                className = 'zoom-participants-pill-btn'
                                id = 'participants-pane-context-menu'
                                onClick = { onToggleContext }
                                type = 'button'>
                                More
                            </button>
                            <FooterContextMenu
                                isOpen = { contextOpen }
                                onDrawerClose = { onDrawerClose }
                                onMouseLeave = { onToggleContext } />
                        </div>
                    )}
                </div>
            )}
        </aside>
    );
};


export default ParticipantsPane;
