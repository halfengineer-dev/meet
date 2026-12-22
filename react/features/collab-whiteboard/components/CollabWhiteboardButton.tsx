import React, { useCallback, useState } from 'react';
import { connect, useDispatch, useSelector } from 'react-redux';

import { IReduxState } from '../../app/types';
import { translate } from '../../base/i18n/functions';
import { IconArrowUp, IconWhiteboard, IconWhiteboardHide } from '../../base/icons/svg';
import AbstractButton, { IProps as AbstractButtonProps } from '../../base/toolbox/components/AbstractButton';
import ToolboxButtonWithPopup from '../../base/toolbox/components/web/ToolboxButtonWithPopup';
import { closeOverflowMenuIfOpen } from '../../toolbox/actions.web';
import { iAmVisitor } from '../../visitors/functions';
import { setWhiteboardOpen } from '../actions';
import { isCollabWhiteboardOpen } from '../functions';

import { MeetingCollaborateMenu } from './MeetingCollaborateMenu';

interface IProps extends AbstractButtonProps {
    _isOpen: boolean;
}

class WhiteboardInnerButton extends AbstractButton<IProps> {
    override accessibilityLabel = 'toolbar.accessibilityLabel.showWhiteboard';
    override toggledAccessibilityLabel = 'toolbar.accessibilityLabel.hideWhiteboard';
    override icon = IconWhiteboard;
    override label = 'toolbar.showWhiteboard';
    override toggledIcon = IconWhiteboardHide;
    override toggledLabel = 'toolbar.hideWhiteboard';
    override tooltip = 'toolbar.showWhiteboard';
    override toggledTooltip = 'toolbar.hideWhiteboard';

    override _isToggled() {
        return this.props._isOpen;
    }

    override _handleClick() {
        const { _isOpen, dispatch } = this.props;

        dispatch(closeOverflowMenuIfOpen());
        dispatch(setWhiteboardOpen(!_isOpen));
    }
}

const ConnectedWhiteboardInner = translate(connect((state: IReduxState) => ({
    _isOpen: isCollabWhiteboardOpen(state)
}))(WhiteboardInnerButton));

export default function CollabWhiteboardButton({
    buttonKey,
    notifyMode
}: {
    buttonKey?: string;
    notifyMode?: string;
}) {
    const [ menuOpen, setMenuOpen ] = useState(false);
    const dispatch = useDispatch();
    const isVisitor = useSelector(iAmVisitor);
    const isOpen = useSelector(isCollabWhiteboardOpen);

    const handleCloseMenu = useCallback(() => setMenuOpen(false), []);
    const handleOpenMenu = useCallback(() => setMenuOpen(true), []);
    const handleButtonClick = useCallback(() => {
        dispatch(closeOverflowMenuIfOpen());
        if (isOpen) {
            dispatch(setWhiteboardOpen(false));
        } else {
            setMenuOpen(prev => !prev);
        }
    }, [ dispatch, isOpen ]);

    if (isVisitor) {
        return null;
    }

    return (
        <ToolboxButtonWithPopup
            ariaLabel = 'Collaborate options'
            icon = { IconArrowUp }
            iconDisabled = { false }
            onPopoverClose = { handleCloseMenu }
            onPopoverOpen = { handleOpenMenu }
            popoverContent = { <MeetingCollaborateMenu onClose = { handleCloseMenu } /> }
            trigger = 'click'
            visible = { menuOpen }>
            <ConnectedWhiteboardInner
                buttonKey = { buttonKey }
                handleClick = { handleButtonClick }
                notifyMode = { notifyMode } />
        </ToolboxButtonWithPopup>
    );
}
