import { MonitorUp, PenTool, Settings2 } from 'lucide-react';
import React, { useCallback, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';

import { IReduxState } from '../../../app/types';
import { IconArrowUp } from '../../../base/icons/svg';
import { isLocalParticipantModerator } from '../../../base/participants/functions';
import Popover from '../../../base/popover/components/Popover.web';
import ToolboxButtonWithIcon from '../../../base/toolbox/components/web/ToolboxButtonWithIcon';
import { setWhiteboardOpen } from '../../../collab-whiteboard/actions';
import { isCollabWhiteboardOpen } from '../../../collab-whiteboard/functions';
import { openHostTools } from '../../../host-tools/actions';
import { startScreenShareFlow } from '../../../screen-share/actions.web';
import { isScreenVideoShared } from '../../../screen-share/functions';
import { isDesktopShareButtonDisabled } from '../../functions.web';

import ShareDesktopButton from './ShareDesktopButton';

interface IProps {
    buttonKey?: string;
    notifyMode?: string;
}

const ZoomShareButton: React.FC<IProps> = ({ buttonKey, notifyMode }) => {
    const dispatch = useDispatch();
    const [ menuOpen, setMenuOpen ] = useState(false);
    const isSharing = useSelector(isScreenVideoShared);
    const isShareDisabled = useSelector(isDesktopShareButtonDisabled);
    const isWhiteboardOpen = useSelector(isCollabWhiteboardOpen);
    const isModerator = useSelector(isLocalParticipantModerator);
    const isNarrowLayout = useSelector((state: IReduxState) => state['features/base/responsive-ui'].isNarrowLayout);

    const closeMenu = useCallback(() => setMenuOpen(false), []);
    const toggleMenu = useCallback((e?: React.MouseEvent) => {
        e?.stopPropagation();
        setMenuOpen(prev => !prev);
    }, []);

    const handleShareScreen = useCallback(() => {
        closeMenu();
        if (!isShareDisabled) {
            dispatch(startScreenShareFlow(!isSharing));
        }
    }, [ closeMenu, dispatch, isShareDisabled, isSharing ]);

    const handleToggleWhiteboard = useCallback(() => {
        closeMenu();
        dispatch(setWhiteboardOpen(!isWhiteboardOpen));
    }, [ closeMenu, dispatch, isWhiteboardOpen ]);

    const handleOpenShareSettings = useCallback(() => {
        closeMenu();
        dispatch(openHostTools('share'));
    }, [ closeMenu, dispatch ]);

    const shareButton = (
        <ShareDesktopButton
            buttonKey = { buttonKey }
            customClass = { isSharing ? 'zoom-share-active' : undefined }
            notifyMode = { notifyMode } />
    );

    if (isNarrowLayout) {
        return shareButton;
    }

    const popoverContent = (
        <div className = 'zoom-share-popover'>
            <button
                className = 'zoom-share-popover-item'
                disabled = { isShareDisabled }
                onClick = { handleShareScreen }
                type = 'button'>
                <MonitorUp size = { 16 } />
                <span>{ isSharing ? 'Stop screen share' : 'Share screen' }</span>
            </button>
            <button
                className = 'zoom-share-popover-item'
                onClick = { handleToggleWhiteboard }
                type = 'button'>
                <PenTool size = { 16 } />
                <span>{ isWhiteboardOpen ? 'Close whiteboard' : 'Share whiteboard' }</span>
            </button>
            {isModerator && (
                <>
                    <div className = 'zoom-share-popover-divider' />
                    <button
                        className = 'zoom-share-popover-item'
                        onClick = { handleOpenShareSettings }
                        type = 'button'>
                        <Settings2 size = { 16 } />
                        <span>Advanced sharing options...</span>
                    </button>
                </>
            )}
        </div>
    );

    return (
        <Popover
            content = { popoverContent }
            headingLabel = 'Share options'
            onPopoverClose = { closeMenu }
            position = 'top'
            trigger = 'click'
            visible = { menuOpen }>
            <ToolboxButtonWithIcon
                ariaControls = 'zoom-share-options-menu'
                ariaExpanded = { menuOpen }
                ariaHasPopup = { true }
                ariaLabel = 'Share options'
                buttonKey = { buttonKey }
                icon = { IconArrowUp }
                iconDisabled = { false }
                iconId = 'zoom-share-settings-button'
                iconTooltip = 'Share options'
                notifyMode = { notifyMode }
                onIconClick = { toggleMenu }>
                { shareButton }
            </ToolboxButtonWithIcon>
        </Popover>
    );
};

export default ZoomShareButton;
