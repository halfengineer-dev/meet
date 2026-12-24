import { Shield } from 'lucide-react';
import React, { useCallback } from 'react';
import { useDispatch, useSelector } from 'react-redux';

import { getActiveMeetingSession } from '../../auth/functions';
import { isLocalParticipantModerator } from '../../base/participants/functions';
import { closeOverflowMenuIfOpen } from '../../toolbox/actions.web';
import { closeHostTools, openHostTools } from '../actions';
import { getHostToolsOpen } from '../functions';

interface IProps {
    buttonKey?: string;
    contextMenu?: boolean;
    notifyMode?: string;
    showLabel?: boolean;
}

const HostToolsButton: React.FC<IProps> = () => {
    const dispatch = useDispatch();
    const isOpen = useSelector(getHostToolsOpen);
    const isModerator = useSelector(isLocalParticipantModerator);
    const activeSession = useSelector(getActiveMeetingSession);

    const canAccessHostTools = activeSession ? activeSession.isHost || isModerator : isModerator;

    const onClick = useCallback(() => {
        dispatch(closeOverflowMenuIfOpen());
        if (isOpen) {
            dispatch(closeHostTools());
        } else {
            dispatch(openHostTools('main'));
        }
    }, [ dispatch, isOpen ]);

    const onKeyDown = useCallback((e: React.KeyboardEvent) => {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onClick();
        }
    }, [ onClick ]);

    if (!canAccessHostTools) {
        return null;
    }

    return (
        <div
            aria-label = 'Host tools'
            aria-pressed = { isOpen }
            className = { `toolbox-button zoom-toolbar-btn${isOpen ? ' zoom-btn-active' : ''}` }
            id = 'zoom-host-tools-button'
            onClick = { onClick }
            onKeyDown = { onKeyDown }
            role = 'button'
            tabIndex = { 0 }>
            <div className = { `toolbox-icon zoom-toolbox-icon${isOpen ? ' toggled' : ''}` }>
                <Shield
                    size = { 20 }
                    strokeWidth = { 1.85 } />
            </div>
            <span className = 'zoom-toolbar-label'>Host tools</span>
        </div>
    );
};

export default HostToolsButton;
