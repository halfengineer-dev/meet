import { useSelector } from 'react-redux';

import { IReduxState } from '../app/types';
import { iAmVisitor } from '../visitors/functions';

import CollabWhiteboardButton from './components/CollabWhiteboardButton';

const collabWhiteboardButton = {
    key: 'whiteboard',
    Content: CollabWhiteboardButton,
    group: 3
};

/**
 * Returns the Faceonn collaborative whiteboard toolbar button unless in
 * visitor/recorder/SIP-gateway mode.
 *
 * @returns {Object | undefined}
 */
export function useCollabWhiteboardButton() {
    const isVisitor = useSelector(iAmVisitor);
    const { iAmRecorder, iAmSipGateway } = useSelector((state: IReduxState) => state['features/base/config']);

    if (!isVisitor && !iAmRecorder && !iAmSipGateway) {
        return collabWhiteboardButton;
    }
}
