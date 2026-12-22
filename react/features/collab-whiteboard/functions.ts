import { IReduxState } from '../app/types';
import { getLocalParticipant } from '../base/participants/functions';
import { iAmVisitor } from '../visitors/functions';

import { ICollabWhiteboardState, WhiteboardRole } from './types';

export function getCollabWhiteboardState(state: IReduxState): ICollabWhiteboardState {
    return (state as any)['features/collab-whiteboard'];
}

export function isCollabWhiteboardOpen(state: IReduxState): boolean {
    const { iAmRecorder, iAmSipGateway } = state['features/base/config'];

    if (iAmRecorder || iAmSipGateway) return false;

    return Boolean(getCollabWhiteboardState(state)?.isOpen);
}

export function canEditWhiteboard(role: WhiteboardRole, state?: IReduxState): boolean {
    if (state && iAmVisitor(state)) return false;

    return role === 'owner' || role === 'editor';
}

export function canCommentWhiteboard(role: WhiteboardRole, state?: IReduxState): boolean {
    if (state && iAmVisitor(state)) return false;

    return role === 'owner' || role === 'editor' || role === 'commenter';
}

export function getWhiteboardActorInfo(state: IReduxState): { actorId: string; actorName: string; } {
    const user = (state as any)['features/auth']?.user;
    const localParticipant = getLocalParticipant(state);

    return {
        actorId: user?.id || localParticipant?.id || 'local-user',
        actorName: user?.name || user?.email || localParticipant?.name || 'Faceonn User'
    };
}
