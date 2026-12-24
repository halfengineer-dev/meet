import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { connect, useDispatch, useSelector } from 'react-redux';
import { makeStyles } from 'tss-react/mui';

import { IReduxState } from '../../../app/types';
import participantsPaneTheme from '../../../base/components/themes/participantsPaneTheme.json';
import {
    addFakeParticipants,
    cancelPendingFakeParticipants,
    removeAllFakeParticipants,
    removeFakeParticipants
} from '../../../base/participants/actions';
import {
    getLoadTestFakeParticipantsCount,
    getParticipantById,
    isLocalParticipantModerator,
    isScreenShareParticipant
} from '../../../base/participants/functions';
import Button from '../../../base/ui/components/web/Button';
import Input from '../../../base/ui/components/web/Input';
import { BUTTON_TYPES } from '../../../base/ui/constants.web';
import useContextMenu from '../../../base/ui/hooks/useContextMenu.web';
import { getBreakoutRooms, getCurrentRoomId, isInBreakoutRoom } from '../../../breakout-rooms/functions';
import { isButtonEnabled, showOverflowDrawer } from '../../../toolbox/functions.web';
import { iAmVisitor } from '../../../visitors/functions';
import {
    getSortedParticipantIds,
    isCurrentRoomRenamable,
    participantMatchesSearch,
    shouldRenderInviteButton
} from '../../functions';
import { useParticipantDrawer } from '../../hooks.web';
import RenameButton from '../breakout-rooms/components/web/RenameButton';

import { InviteButton } from './InviteButton';
import MeetingParticipantContextMenu from './MeetingParticipantContextMenu';
import MeetingParticipantItems from './MeetingParticipantItems';

const useStyles = makeStyles()(theme => {
    return {
        headingW: {
            color: theme.palette.participantWarningText
        },
        heading: {
            color: theme.palette.participantSectionText,
            ...theme.typography.bodyShortBold,
            flexShrink: 0,
            marginBottom: theme.spacing(3),

            [`@media(max-width: ${participantsPaneTheme.MD_BREAKPOINT})`]: {
                ...theme.typography.bodyShortBoldLarge
            }
        },

        search: {
            flexShrink: 0,
            margin: `${theme.spacing(3)} 0`,

            '& input': {
                textAlign: 'center',
                paddingRight: '16px'
            }
        },

        listContainer: {
            flex: '0 1 auto',
            margin: `0 -${participantsPaneTheme.panePadding}px`,
            maxHeight: '100%',
            position: 'relative',
            width: `calc(100% + ${participantsPaneTheme.panePadding * 2}px)`
        },

        fakeParticipantsContainer: {
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
            margin: `${theme.spacing(2)} 0`
        },

        fakeParticipantsActions: {
            display: 'flex',
            gap: '8px',
            alignItems: 'center'
        },

        fakeParticipantsActionBtn: {
            flex: 1
        },

        fakeParticipantsStatus: {
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            color: theme.palette.text02,
            ...theme.typography.labelRegular
        }
    };
});

interface IProps {
    currentRoom?: {
        jid: string;
        name: string;
    };
    fakeParticipantsCount?: number;
    hideHeader?: boolean;
    hideInviteButton?: boolean;
    hideSearch?: boolean;
    isModerator?: boolean;
    overflowDrawer?: boolean;
    participantsCount?: number;
    pendingFakeParticipantsAddCount?: number;
    pendingFakeParticipantsRemoveCount?: number;
    searchString: string;
    setSearchString: (newValue: string) => void;
    showInviteButton?: boolean;
    sortedParticipantIds?: Array<string>;
}

/**
 * Renders the MeetingParticipantList component.
 * NOTE: This component is not using useSelector on purpose. The child components MeetingParticipantItem
 * and MeetingParticipantContextMenu are using connect. Having those mixed leads to problems.
 * When this one was using useSelector and the other two were not -the other two were re-rendered before this one was
 * re-rendered, so when participant is leaving, we first re-render the item and menu components,
 * throwing errors (closing the page) before removing those components for the participant that left.
 *
 * @returns {ReactNode} - The component.
 */
function MeetingParticipants({
    currentRoom,
    fakeParticipantsCount = 0,
    hideHeader = false,
    hideInviteButton = false,
    hideSearch = false,
    isModerator,
    overflowDrawer,
    participantsCount,
    pendingFakeParticipantsAddCount = 0,
    pendingFakeParticipantsRemoveCount = 0,
    searchString,
    setSearchString,
    showInviteButton,
    sortedParticipantIds = []
}: IProps) {
    const { t } = useTranslation();

    const [ lowerMenu, , toggleMenu, menuEnter, menuLeave, raiseContext ] = useContextMenu<string>();
    const [ drawerParticipant, closeDrawer, openDrawerForParticipant ] = useParticipantDrawer();

    // Virtualization is handled via react-window in MeetingParticipantItems to keep only
    // visible rows mounted for large meetings.
    const participantActionEllipsisLabel = t('participantsPane.actions.moreParticipantOptions');
    const youText = t('chat.you');
    const isBreakoutRoom = useSelector(isInBreakoutRoom);
    const _isCurrentRoomRenamable = useSelector(isCurrentRoomRenamable);
    const dispatch = useDispatch();

    const [ numFakeParticipants, setNumFakeParticipants ] = useState<string>('');

    const handleAddFakeParticipants = useCallback(() => {
        if (numFakeParticipants.trim() !== '') {
            dispatch(addFakeParticipants(numFakeParticipants));
            setNumFakeParticipants('');
        }
    }, [ dispatch, numFakeParticipants ]);

    const handleRemoveFakeParticipants = useCallback(() => {
        if (numFakeParticipants.trim() !== '') {
            dispatch(removeFakeParticipants(numFakeParticipants));
            setNumFakeParticipants('');
        }
    }, [ dispatch, numFakeParticipants ]);

    const handleRemoveAllFakeParticipants = useCallback(() => {
        dispatch(removeAllFakeParticipants());
        setNumFakeParticipants('');
    }, [ dispatch ]);

    const handleCancelPendingFakeParticipants = useCallback(() => {
        dispatch(cancelPendingFakeParticipants());
    }, [ dispatch ]);

    const hasPendingFakeOperations = pendingFakeParticipantsAddCount > 0 || pendingFakeParticipantsRemoveCount > 0;
    const statusParts: string[] = [];

    if (pendingFakeParticipantsAddCount > 0) {
        statusParts.push(`Adding ${pendingFakeParticipantsAddCount} left...`);
    }
    if (pendingFakeParticipantsRemoveCount > 0) {
        statusParts.push(`Removing ${pendingFakeParticipantsRemoveCount} left...`);
    }

    const { classes: styles } = useStyles();

    const [ isMediumWidth, setIsMediumWidth ] = useState(() =>
        typeof window !== 'undefined' && typeof window.matchMedia === 'function'
            ? window.matchMedia(`(max-width: ${participantsPaneTheme.MD_BREAKPOINT})`).matches
            : false
    );

    useEffect(() => {
        if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
            return;
        }

        const mediaQuery = window.matchMedia(`(max-width: ${participantsPaneTheme.MD_BREAKPOINT})`);
        const handleChange = (e: MediaQueryListEvent) => setIsMediumWidth(e.matches);

        setIsMediumWidth(mediaQuery.matches);
        mediaQuery.addEventListener('change', handleChange);

        return () => {
            mediaQuery.removeEventListener('change', handleChange);
        };
    }, []);

    // ListItem height is 56px on desktop (including padding), 72px under MD_BREAKPOINT.
    const itemSize = isMediumWidth ? 72 : 56;
    const contentHeight = sortedParticipantIds.length * itemSize;

    return (
        <>
            <span
                aria-level = { 1 }
                className = 'sr-only'
                role = 'heading'>
                { t('participantsPane.title') }
            </span>
            {!hideHeader && (
                <div className = { styles.heading }>
                    {currentRoom?.name
                        ? `${currentRoom.name} (${participantsCount})`
                        : t('participantsPane.headings.participantsList', { count: participantsCount })}
                    { currentRoom?.name && _isCurrentRoomRenamable
                        && <RenameButton
                            breakoutRoomJid = { currentRoom?.jid }
                            name = { currentRoom?.name } /> }
                </div>
            )}
            {showInviteButton && !hideInviteButton && <InviteButton />}
            {isModerator && (
                <div className = { styles.fakeParticipantsContainer }>
                    <Input
                        accessibilityLabel = 'Number of fake participants or comma separated names'
                        id = 'add-fake-participants-input'
                        onChange = { setNumFakeParticipants }
                        placeholder = 'Number or Names (e.g. 5 or Bob, Alice)'
                        type = 'text'
                        value = { numFakeParticipants } />
                    <div className = { styles.fakeParticipantsActions }>
                        <Button
                            accessibilityLabel = 'Add dummy participants'
                            className = { styles.fakeParticipantsActionBtn }
                            disabled = { numFakeParticipants.trim() === '' }
                            label = 'Add'
                            onClick = { handleAddFakeParticipants }
                            size = 'small'
                            type = { BUTTON_TYPES.PRIMARY } />
                        <Button
                            accessibilityLabel = 'Remove dummy participants'
                            className = { styles.fakeParticipantsActionBtn }
                            disabled = {
                                numFakeParticipants.trim() === ''
                                || (fakeParticipantsCount === 0 && pendingFakeParticipantsAddCount === 0)
                            }
                            label = 'Remove'
                            onClick = { handleRemoveFakeParticipants }
                            size = 'small'
                            type = { BUTTON_TYPES.SECONDARY } />
                    </div>
                    {fakeParticipantsCount > 0 && (
                        <Button
                            accessibilityLabel = 'Remove all dummy participants'
                            fullWidth = { true }
                            label = { `Remove All (${fakeParticipantsCount})` }
                            onClick = { handleRemoveAllFakeParticipants }
                            size = 'small'
                            type = { BUTTON_TYPES.DESTRUCTIVE } />
                    )}
                    {hasPendingFakeOperations && (
                        <div className = { styles.fakeParticipantsStatus }>
                            <span>{ statusParts.join(' • ') }</span>
                            <Button
                                accessibilityLabel = 'Stop pending dummy participant updates'
                                label = 'Stop'
                                onClick = { handleCancelPendingFakeParticipants }
                                size = 'small'
                                type = { BUTTON_TYPES.TERTIARY } />
                        </div>
                    )}
                </div>
            )}
            {!hideSearch && (
                <Input
                    accessibilityLabel = { t('participantsPane.search') }
                    className = { styles.search }
                    clearable = { true }
                    hiddenDescription = { t('participantsPane.searchDescription') }
                    id = 'participants-search-input'
                    onChange = { setSearchString }
                    placeholder = { t('participantsPane.search') }
                    value = { searchString } />
            )}
            {sortedParticipantIds.length > 0 && (
                <div
                    className = { styles.listContainer }
                    style = {{
                        height: contentHeight,
                        minHeight: Math.min(200, contentHeight)
                    }}>
                    <MeetingParticipantItems
                        isInBreakoutRoom = { isBreakoutRoom }
                        itemSize = { itemSize }
                        lowerMenu = { lowerMenu }
                        openDrawerForParticipant = { openDrawerForParticipant }
                        overflowDrawer = { overflowDrawer }
                        participantActionEllipsisLabel = { participantActionEllipsisLabel }
                        participantIds = { sortedParticipantIds }
                        raiseContextId = { raiseContext.entity }
                        toggleMenu = { toggleMenu }
                        youText = { youText } />
                </div>
            )}
            <MeetingParticipantContextMenu
                closeDrawer = { closeDrawer }
                drawerParticipant = { drawerParticipant }
                offsetTarget = { raiseContext?.offsetTarget }
                onEnter = { menuEnter }
                onLeave = { menuLeave }
                onSelect = { lowerMenu }
                overflowDrawer = { overflowDrawer }
                participantID = { raiseContext?.entity } />
        </>
    );
}

/**
 * Redux-connected state props for {@code MeetingParticipants}.
 */
type IStateProps = Omit<IProps, 'searchString' | 'setSearchString'>;

/**
 * Compares state props by value, including element-wise comparison of {@code sortedParticipantIds},
 * so {@code MeetingParticipants} does not re-render when the list of IDs is unchanged.
 *
 * @param {IStateProps} next - Next state props.
 * @param {IStateProps} prev - Previous state props.
 * @returns {boolean}
 */
function _areStatePropsEqual(next: IStateProps, prev: IStateProps) {
    if (next.currentRoom !== prev.currentRoom
        || next.fakeParticipantsCount !== prev.fakeParticipantsCount
        || next.isModerator !== prev.isModerator
        || next.overflowDrawer !== prev.overflowDrawer
        || next.participantsCount !== prev.participantsCount
        || next.pendingFakeParticipantsAddCount !== prev.pendingFakeParticipantsAddCount
        || next.pendingFakeParticipantsRemoveCount !== prev.pendingFakeParticipantsRemoveCount
        || next.showInviteButton !== prev.showInviteButton) {
        return false;
    }

    const nextIds = next.sortedParticipantIds ?? [];
    const prevIds = prev.sortedParticipantIds ?? [];

    if (nextIds.length !== prevIds.length) {
        return false;
    }

    for (let i = 0; i < nextIds.length; i++) {
        if (nextIds[i] !== prevIds[i]) {
            return false;
        }
    }

    return true;
}

/**
 * Maps (parts of) the redux state to the associated props for this component.
 *
 * @param {Object} state - The Redux state.
 * @param {Object} ownProps - The own props of the component.
 * @private
 * @returns {IProps}
 */
function _mapStateToProps(state: IReduxState, ownProps: Pick<IProps, 'searchString'>) {
    const _iAmVisitor = iAmVisitor(state);

    // Filter out the virtual screenshare participants since we do not want them to be displayed as separate
    // participants in the participants pane.
    // Filter local participant when in visitor mode
    let sortedParticipantIds = getSortedParticipantIds(state).filter((id): id is string => {
        if (!id) {
            return false;
        }

        const participant = getParticipantById(state, id);

        if (_iAmVisitor && participant?.local) {
            return false;
        }

        return !isScreenShareParticipant(participant);
    });

    const participantsCount = sortedParticipantIds.length;
    const showInviteButton = shouldRenderInviteButton(state) && isButtonEnabled('invite', state);
    const overflowDrawer = showOverflowDrawer(state);
    const currentRoomId = getCurrentRoomId(state);
    const currentRoom = getBreakoutRooms(state)[currentRoomId];
    const {
        pendingFakeParticipantsAddCount = 0,
        pendingFakeParticipantsRemoveCount = 0
    } = state['features/base/participants'];

    const { searchString } = ownProps;

    if (searchString) {
        sortedParticipantIds = sortedParticipantIds.filter((id: string) => {
            const participant = getParticipantById(state, id);

            return participantMatchesSearch(participant, searchString);
        });
    }

    return {
        currentRoom,
        fakeParticipantsCount: getLoadTestFakeParticipantsCount(state),
        isModerator: isLocalParticipantModerator(state),
        overflowDrawer,
        participantsCount,
        pendingFakeParticipantsAddCount,
        pendingFakeParticipantsRemoveCount,
        showInviteButton,
        sortedParticipantIds
    };
}

export default connect(
    _mapStateToProps,
    undefined,
    undefined,
    { areStatePropsEqual: _areStatePropsEqual }
)(MeetingParticipants);
