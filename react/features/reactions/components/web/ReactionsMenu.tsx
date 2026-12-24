import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { connect } from 'react-redux';
import { makeStyles } from 'tss-react/mui';

import { createReactionMenuEvent, createToolbarEvent } from '../../../analytics/AnalyticsEvents';
import { sendAnalytics } from '../../../analytics/functions';
import { IReduxState, IStore } from '../../../app/types';
import { raiseHand } from '../../../base/participants/actions';
import { getLocalParticipant, hasRaisedHand } from '../../../base/participants/functions';
import GifsMenu from '../../../gifs/components/web/GifsMenu';
import GifsMenuButton from '../../../gifs/components/web/GifsMenuButton';
import { isGifEnabled, isGifsMenuOpen } from '../../../gifs/functions';
import { dockToolbox } from '../../../toolbox/actions.web';
import { addReactionToBuffer } from '../../actions.any';
import { toggleReactionsMenuVisibility } from '../../actions.web';
import {
    GIFS_MENU_HEIGHT_IN_OVERFLOW_MENU,
    RAISE_HAND_ROW_HEIGHT,
    REACTIONS,
    REACTIONS_MENU_HEIGHT_DRAWER,
    REACTIONS_MENU_HEIGHT_IN_OVERFLOW_MENU
} from '../../constants';
import { IReactionsMenuParent } from '../../types';

import ReactionButton from './ReactionButton';

interface IProps {

    /**
     * Docks the toolbox.
     */
    _dockToolbox: Function;

    /**
     * Whether or not the GIF feature is enabled.
     */
    _isGifEnabled: boolean;

    /**
     * Whether or not the GIF menu is visible.
     */
    _isGifMenuVisible: boolean;

    /**
     * The ID of the local participant.
     */
    _localParticipantID?: string;

    /**
     * Whether or not the local participant's hand is raised.
     */
    _raisedHand: boolean;

    /**
     * The Redux Dispatch function.
     */
    dispatch: IStore['dispatch'];

    /**
     * Indicates the parent of the reactions menu.
     */
    parent: IReactionsMenuParent;

    /**
     * Whether to show the raised hand button.
     */
    showRaisedHand?: boolean;
}

const TOP_ROW_KEYS = [ 'clap', 'like', 'laugh', 'surprised', 'love', 'party' ];
const FEEDBACK_ROW_KEYS = [ 'yes', 'no', 'slower', 'faster', 'coffee' ];
const EXTRA_EMOJI_KEYS = [ 'boo', 'silence' ];

const useStyles = makeStyles<IProps>()((theme, props: IProps) => {
    const { parent, showRaisedHand, _isGifMenuVisible } = props;
    let reactionsMenuHeight = REACTIONS_MENU_HEIGHT_DRAWER;

    if (parent === IReactionsMenuParent.OverflowDrawer || parent === IReactionsMenuParent.OverflowMenu) {
        if (parent === IReactionsMenuParent.OverflowMenu) {
            reactionsMenuHeight = REACTIONS_MENU_HEIGHT_IN_OVERFLOW_MENU;

            if (_isGifMenuVisible) {
                reactionsMenuHeight += GIFS_MENU_HEIGHT_IN_OVERFLOW_MENU;
            }
        }
        if (!showRaisedHand) {
            reactionsMenuHeight -= RAISE_HAND_ROW_HEIGHT;
        }
    }

    return {
        reactionsMenuInOverflowMenu: {
            '&.reactions-menu': {
                '&.with-gif': {
                    width: 'inherit'
                },
                '.reactions-row': {
                    '.toolbox-icon': {
                        width: '24px',
                        height: '24px',

                        'span.emoji': {
                            width: '24px',
                            height: '24px',
                            lineHeight: '1.5rem',
                            fontSize: '1rem'
                        }
                    }
                },
                '.raise-hand-row': {
                    '.toolbox-icon': {
                        height: '32px'
                    }
                }
            }
        },
        overflow: {
            width: 'auto',
            paddingBottom: 'max(env(safe-area-inset-bottom, 0), 16px)',
            backgroundColor: theme.palette.reactionsMenuBackground,
            boxShadow: 'none',
            borderRadius: 0,
            position: 'relative',
            boxSizing: 'border-box',
            height: `${reactionsMenuHeight}px`
        }
    };
});

const ReactionsMenu = (props: IProps) => {
    const {
        _dockToolbox,
        _isGifEnabled,
        _isGifMenuVisible,
        _raisedHand,
        dispatch,
        parent,
        showRaisedHand = true
    } = props;
    const isInOverflowMenu
        = parent === IReactionsMenuParent.OverflowDrawer || parent === IReactionsMenuParent.OverflowMenu;
    const { classes, cx } = useStyles(props);
    const { t } = useTranslation();
    const [ showMoreEmojis, setShowMoreEmojis ] = useState(false);
    const [ isBeRightBack, setIsBeRightBack ] = useState(false);

    useEffect(() => {
        _dockToolbox(true);

        return () => {
            _dockToolbox(false);
        };
    }, []);

    const _onSendReaction = useCallback((key: string) => {
        dispatch(addReactionToBuffer(key));
        sendAnalytics(createReactionMenuEvent(key));
    }, [ dispatch ]);

    const _onToolbarToggleRaiseHand = useCallback(() => {
        sendAnalytics(createToolbarEvent(
            'raise.hand',
            { enable: !_raisedHand }));
        dispatch(raiseHand(!_raisedHand));
        dispatch(toggleReactionsMenuVisibility());
    }, [ _raisedHand, dispatch ]);

    const _onToggleBrb = useCallback(() => {
        setIsBeRightBack(prev => !prev);
        dispatch(addReactionToBuffer('brb'));
        sendAnalytics(createReactionMenuEvent('brb'));
        dispatch(toggleReactionsMenuVisibility());
    }, [ dispatch ]);

    const _onToggleMoreEmojis = useCallback(() => {
        setShowMoreEmojis(prev => !prev);
    }, []);

    const _onSendFeedbackClick = useCallback((e: React.MouseEvent<HTMLButtonElement>) => {
        const key = e.currentTarget.dataset.reactionKey;

        if (key) {
            _onSendReaction(key);
        }
    }, [ _onSendReaction ]);

    const topButtons = TOP_ROW_KEYS.map(key => (
        <ReactionButton
            accessibilityLabel = { key }
            icon = { REACTIONS[key].emoji }
            key = { key }
            // eslint-disable-next-line react/jsx-no-bind
            onClick = { () => _onSendReaction(key) }
            toggled = { false }
            tooltip = { key.charAt(0).toUpperCase() + key.slice(1) } />
    ));

    return (
        <div
            className = { cx(
                'reactions-menu zoom-reactions-popover',
                parent === IReactionsMenuParent.OverflowMenu && classes.reactionsMenuInOverflowMenu,
                _isGifEnabled && 'with-gif',
                isInOverflowMenu && `overflow ${classes.overflow}`
            ) }>
            {_isGifEnabled && _isGifMenuVisible
                && <GifsMenu
                    columns = { parent === IReactionsMenuParent.OverflowMenu ? 1 : undefined }
                    parent = { parent } />}

            <div className = 'zoom-react-emoji-row'>
                { topButtons }
                {_isGifEnabled ? (
                    <GifsMenuButton parent = { parent } />
                ) : (
                    <button
                        aria-label = 'More reactions'
                        className = { `zoom-react-more-btn${showMoreEmojis ? ' is-active' : ''}` }
                        onClick = { _onToggleMoreEmojis }
                        type = 'button'>
                        •••
                    </button>
                )}
            </div>

            {showMoreEmojis && (
                <div className = 'zoom-react-emoji-row zoom-react-extra-row'>
                    {EXTRA_EMOJI_KEYS.map(key => (
                        <ReactionButton
                            accessibilityLabel = { key }
                            icon = { REACTIONS[key].emoji }
                            key = { key }
                            // eslint-disable-next-line react/jsx-no-bind
                            onClick = { () => _onSendReaction(key) }
                            toggled = { false }
                            tooltip = { key.charAt(0).toUpperCase() + key.slice(1) } />
                    ))}
                </div>
            )}

            <div className = 'zoom-react-feedback-row'>
                {FEEDBACK_ROW_KEYS.map(key => (
                    <button
                        aria-label = { key }
                        className = 'zoom-react-pill-btn'
                        data-reaction-key = { key }
                        key = { key }
                        onClick = { _onSendFeedbackClick }
                        title = { key.charAt(0).toUpperCase() + key.slice(1) }
                        type = 'button'>
                        <span className = 'zoom-react-pill-emoji'>{ REACTIONS[key].emoji }</span>
                    </button>
                ))}
            </div>

            {showRaisedHand && (
                <button
                    aria-label = { t('toolbar.accessibilityLabel.raiseHand') }
                    className = { `zoom-react-full-btn${_raisedHand ? ' is-active' : ''}` }
                    onClick = { _onToolbarToggleRaiseHand }
                    type = 'button'>
                    <span>✋</span>
                    <span>{ _raisedHand ? 'Lower Hand' : 'Raise Hand' }</span>
                </button>
            )}

            <button
                aria-label = 'Be right back'
                className = { `zoom-react-full-btn${isBeRightBack ? ' is-active' : ''}` }
                onClick = { _onToggleBrb }
                type = 'button'>
                <span>⏳</span>
                <span>Be right back</span>
            </button>
        </div>
    );
};

/**
 * Function that maps parts of Redux state tree into component props.
 *
 * @param {Object} state - Redux state.
 * @returns {Object}
 */
function mapStateToProps(state: IReduxState) {
    const localParticipant = getLocalParticipant(state);

    return {
        _localParticipantID: localParticipant?.id,
        _isGifEnabled: isGifEnabled(state),
        _isGifMenuVisible: isGifsMenuOpen(state),
        _raisedHand: hasRaisedHand(localParticipant)
    };
}

/**
 * Function that maps parts of Redux actions into component props.
 *
 * @param {Object} dispatch - Redux dispatch.
 * @returns {Object}
 */
function mapDispatchToProps(dispatch: IStore['dispatch']) {
    return {
        dispatch,
        _dockToolbox: (dock: boolean) => dispatch(dockToolbox(dock))
    };
}

export default connect(mapStateToProps, mapDispatchToProps)(ReactionsMenu);
