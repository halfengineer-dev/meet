import { Heart } from 'lucide-react';
import React, { useCallback } from 'react';
import { WithTranslation } from 'react-i18next';
import { connect } from 'react-redux';

import { IReduxState, IStore } from '../../../app/types';
import { isMobileBrowser } from '../../../base/environment/utils';
import { translate } from '../../../base/i18n/functions';
import { getLocalParticipant, hasRaisedHand } from '../../../base/participants/functions';
import ToolboxButtonWithPopup from '../../../base/toolbox/components/web/ToolboxButtonWithPopup';
import { toggleReactionsMenuVisibility } from '../../actions.web';
import { IReactionEmojiProps } from '../../constants';
import { getReactionsQueue } from '../../functions.any';
import { getReactionsMenuVisibility, isReactionsButtonEnabled } from '../../functions.web';
import { IReactionsMenuParent } from '../../types';

import ReactionEmoji from './ReactionEmoji';
import ReactionsMenu from './ReactionsMenu';

interface IProps extends WithTranslation {
    _isMobile: boolean;
    _raisedHand: boolean;
    _reactionsButtonEnabled: boolean;
    buttonKey?: string;
    dispatch: IStore['dispatch'];
    isNarrow: boolean;
    isOpen: boolean;
    notifyMode?: string;
    reactionsQueue: Array<IReactionEmojiProps>;
    showRaiseHand?: boolean;
}

/**
 * Button used for the Zoom-style React popover menu.
 *
 * @returns {ReactElement}
 */
function ReactionsMenuButton({
    _reactionsButtonEnabled,
    _raisedHand,
    dispatch,
    isOpen,
    reactionsQueue,
    showRaiseHand,
    t
}: IProps) {
    const toggleReactionsMenu = useCallback(() => {
        dispatch(toggleReactionsMenuVisibility());
    }, [ dispatch ]);

    const openReactionsMenu = useCallback(() => {
        !isOpen && toggleReactionsMenu();
    }, [ isOpen, toggleReactionsMenu ]);

    const closeReactionsMenu = useCallback(() => {
        isOpen && toggleReactionsMenu();
    }, [ isOpen, toggleReactionsMenu ]);

    const onButtonKeyDown = useCallback((e: React.KeyboardEvent) => {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            toggleReactionsMenu();
        }
    }, [ toggleReactionsMenu ]);

    if (!showRaiseHand && !_reactionsButtonEnabled) {
        return null;
    }

    const reactionsMenu = (
        <div className = 'reactions-menu-container'>
            <ReactionsMenu
                parent = { IReactionsMenuParent.Button }
                showRaisedHand = { true } />
        </div>
    );

    const isHighlighted = isOpen || _raisedHand;

    return (
        <div className = 'reactions-menu-popup-container'>
            <ToolboxButtonWithPopup
                ariaLabel = { t('toolbar.accessibilityLabel.reactionsMenu') }
                onPopoverClose = { closeReactionsMenu }
                onPopoverOpen = { openReactionsMenu }
                popoverContent = { reactionsMenu }
                trigger = 'click'
                visible = { isOpen }>
                <div
                    aria-expanded = { isOpen }
                    aria-label = { t('toolbar.accessibilityLabel.reactions') }
                    className = { `toolbox-button zoom-toolbar-btn${isHighlighted ? ' zoom-btn-active' : ''}` }
                    id = 'zoom-react-button'
                    onClick = { toggleReactionsMenu }
                    onKeyDown = { onButtonKeyDown }
                    role = 'button'
                    tabIndex = { 0 }>
                    <div className = { `toolbox-icon zoom-toolbox-icon${isHighlighted ? ' toggled' : ''}` }>
                        <Heart
                            size = { 20 }
                            strokeWidth = { 1.85 } />
                        {_raisedHand && <span className = 'zoom-raised-hand-dot'>✋</span>}
                    </div>
                    <span className = 'zoom-toolbar-label'>React</span>
                </div>
            </ToolboxButtonWithPopup>
            {reactionsQueue.map(({ reaction, uid }, index) => (
                <ReactionEmoji
                    index = { index }
                    key = { uid }
                    reaction = { reaction }
                    uid = { uid } />
            ))}
        </div>
    );
}

/**
 * Function that maps parts of Redux state tree into component props.
 *
 * @param {Object} state - Redux state.
 * @returns {Object}
 */
function mapStateToProps(state: IReduxState) {
    const { isNarrowLayout } = state['features/base/responsive-ui'];

    return {
        _reactionsButtonEnabled: isReactionsButtonEnabled(state),
        _isMobile: isMobileBrowser(),
        _raisedHand: hasRaisedHand(getLocalParticipant(state)),
        isOpen: getReactionsMenuVisibility(state),
        isNarrow: isNarrowLayout,
        reactionsQueue: getReactionsQueue(state)
    };
}

export default translate(connect(mapStateToProps)(ReactionsMenuButton));
