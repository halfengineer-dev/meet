import { useSelector } from 'react-redux';

import AnnotateButton from './components/web/AnnotateButton';
import {
    canLocalAnnotate,
    canManageAnnotationPermissions,
    getActiveScreenShareInfo
} from './functions';

const annotate = {
    key: 'annotate',
    Content: AnnotateButton,
    group: 2
};

/**
 * A hook that returns the Annotate toolbar button when screen sharing is active
 * and the local participant is allowed to annotate or manage annotation permissions.
 *
 * @returns {Object | undefined}
 */
export function useAnnotateButton() {
    const activeShare = useSelector(getActiveScreenShareInfo);
    const canAnnotate = useSelector(canLocalAnnotate);
    const canManage = useSelector(canManageAnnotationPermissions);

    if (activeShare && (canAnnotate || canManage)) {
        return annotate;
    }
}
