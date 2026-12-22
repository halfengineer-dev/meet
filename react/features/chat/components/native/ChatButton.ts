import { connect } from 'react-redux';

import { IReduxState } from '../../../app/types';
import { openSheet } from '../../../base/dialog/actions';
import { CHAT_ENABLED } from '../../../base/flags/constants';
import { getFeatureFlag } from '../../../base/flags/functions';
import { translate } from '../../../base/i18n/functions';
import { IconChatUnread, IconMessage } from '../../../base/icons/svg';
import AbstractButton, { IProps as AbstractButtonProps } from '../../../base/toolbox/components/AbstractButton';
import { arePollsDisabled } from '../../../conference/functions.any';
import { getUnreadPollCount } from '../../../polls/functions';
import { OPEN_CHAT } from '../../actionTypes';
import { setFocusedTab } from '../../actions.any';
import { ChatTabs } from '../../constants';
import { getUnreadCount, getUnreadFilesCount, isChatDisabled } from '../../functions';

import ChatSheet from './ChatSheet';

interface IProps extends AbstractButtonProps {

    /**
     * True if the polls feature is disabled.
     */
    _isPollsDisabled?: boolean;

    /**
     * The unread message count.
     */
    _unreadMessageCount: number;
}

/**
 * Implements an {@link AbstractButton} to open the chat screen on mobile.
 */
class ChatButton extends AbstractButton<IProps> {
    override accessibilityLabel = 'toolbar.accessibilityLabel.chat';
    override icon = IconMessage;
    override label = 'toolbar.chat';
    override toggledIcon = IconChatUnread;

    /**
     * Handles clicking / pressing the button, and opens the appropriate dialog.
     *
     * @private
     * @returns {void}
     */
    override _handleClick() {
        this.props.dispatch(openSheet(ChatSheet));
        this.props.dispatch(setFocusedTab(ChatTabs.CHAT));
        this.props.dispatch({ type: OPEN_CHAT });
    }

    /**
     * Renders the button toggled when there are unread messages.
     *
     * @protected
     * @returns {boolean}
     */
    override _isToggled() {
        return Boolean(this.props._unreadMessageCount);
    }
}

/**
 * Maps part of the redux state to the component's props.
 *
 * @param {Object} state - The Redux state.
 * @returns {IProps}
 */
function _mapStateToProps(state: IReduxState) {
    const enabled = getFeatureFlag(state, CHAT_ENABLED, true);

    return {
        _isPollsDisabled: arePollsDisabled(state),
        _unreadMessageCount: getUnreadCount(state) || getUnreadPollCount(state) || getUnreadFilesCount(state),
        visible: enabled && !isChatDisabled(state)
    };
}

export default translate(connect(_mapStateToProps)(ChatButton));
