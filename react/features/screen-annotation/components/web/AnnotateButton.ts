import { connect } from 'react-redux';

import { IReduxState } from '../../../app/types';
import { translate } from '../../../base/i18n/functions';
import { IconEdit } from '../../../base/icons/svg';
import AbstractButton, { IProps as AbstractButtonProps } from '../../../base/toolbox/components/AbstractButton';
import { setSeeWhatIsBeingShared } from '../../../large-video/actions.web';
import { closeOverflowMenuIfOpen } from '../../../toolbox/actions.web';
import { setTileView } from '../../../video-layout/actions.web';
import { shouldDisplayTileView } from '../../../video-layout/functions.web';
import { setAnnotationToolbarOpen } from '../../actions';
import {
    canLocalAnnotate,
    canManageAnnotationPermissions,
    getActiveScreenShareInfo
} from '../../functions';

interface IProps extends AbstractButtonProps {
    _isLocalShare: boolean;
    _isTileView: boolean;
    _toolbarOpen: boolean;
}

/**
 * Main toolbar button to open or close the floating screen-annotation toolbar
 * whenever screen sharing is active and the participant has permission.
 */
class AnnotateButton extends AbstractButton<IProps> {
    override accessibilityLabel = 'toolbar.accessibilityLabel.annotate';
    override toggledAccessibilityLabel = 'toolbar.accessibilityLabel.stopAnnotating';
    override label = 'toolbar.annotate';
    override toggledLabel = 'toolbar.stopAnnotating';
    override tooltip = 'toolbar.annotate';
    override toggledTooltip = 'toolbar.stopAnnotating';
    override icon = IconEdit;

    override _isToggled() {
        return this.props._toolbarOpen;
    }

    override _handleClick() {
        const { _isLocalShare, _isTileView, _toolbarOpen, dispatch } = this.props;
        const nextOpen = !_toolbarOpen;

        dispatch(closeOverflowMenuIfOpen());

        if (nextOpen) {
            if (_isTileView) {
                dispatch(setTileView(false));
            }
            if (_isLocalShare) {
                dispatch(setSeeWhatIsBeingShared(true));
            }
        }

        dispatch(setAnnotationToolbarOpen(nextOpen));
    }
}

function mapStateToProps(state: IReduxState) {
    const activeShare = getActiveScreenShareInfo(state);
    const allowed = canLocalAnnotate(state) || canManageAnnotationPermissions(state);

    return {
        _isLocalShare: Boolean(activeShare?.isLocal),
        _isTileView: shouldDisplayTileView(state),
        _toolbarOpen: state['features/screen-annotation'].isToolbarOpen,
        visible: Boolean(activeShare && allowed)
    };
}

export default translate(connect(mapStateToProps)(AnnotateButton));
