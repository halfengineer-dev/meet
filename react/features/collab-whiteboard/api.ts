import { API_BASE_URL } from '../auth/constants';

import {
    SerializedWhiteboardDocument,
    WhiteboardAccessMode,
    WhiteboardComment,
    WhiteboardMember,
    WhiteboardMetadata,
    WhiteboardOperation,
    WhiteboardRole
} from './types';

class WhiteboardApiClient {
    private async request<T>(endpoint: string, accessToken: string, options: RequestInit = {}): Promise<T> {
        const url = `${API_BASE_URL}${endpoint}`;
        const headers: Record<string, string> = {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
            ...(options.headers as Record<string, string> || {})
        };

        const res = await fetch(url, {
            ...options,
            headers,
            credentials: 'include'
        });

        const data = await res.json().catch(() => ({}));

        if (!res.ok) {
            const err: any = new Error(data.error || `Request failed with status ${res.status}`);

            err.status = res.status;
            err.code = data.code;
            throw err;
        }

        return data as T;
    }

    public listBoards(
            accessToken: string,
            params?: { includeDeleted?: boolean; meetingId?: string; roomId?: string; search?: string; }
    ): Promise<{ whiteboards: WhiteboardMetadata[]; }> {
        const q = new URLSearchParams();

        if (params?.meetingId) q.set('meetingId', params.meetingId);
        if (params?.roomId) q.set('roomId', params.roomId);
        if (params?.search) q.set('search', params.search);
        if (params?.includeDeleted) q.set('includeDeleted', 'true');
        const qs = q.toString();

        return this.request(`/api/whiteboards${qs ? `?${qs}` : ''}`, accessToken);
    }

    public listMeetingBoards(
            accessToken: string,
            roomId: string
    ): Promise<{ meetingId: string | null; roomId: string; whiteboards: WhiteboardMetadata[]; }> {
        return this.request(`/api/whiteboards/meeting/${encodeURIComponent(roomId)}`, accessToken);
    }

    public createBoard(
            accessToken: string,
            payload: {
                accessMode?: WhiteboardAccessMode;
                defaultRole?: 'editor' | 'commenter' | 'viewer';
                initialDocument?: SerializedWhiteboardDocument;
                meetingId?: string | null;
                roomId?: string | null;
                templateId?: string | null;
                title?: string;
            }
    ): Promise<{
                document: { serializedDocument: SerializedWhiteboardDocument; updatedAt: string; version: number; };
                whiteboard: WhiteboardMetadata;
            }> {
        return this.request('/api/whiteboards', accessToken, {
            method: 'POST',
            body: JSON.stringify(payload)
        });
    }

    public getBoard(
            accessToken: string,
            boardId: string,
            shareToken?: string | null
    ): Promise<{
                comments: WhiteboardComment[];
                document: { serializedDocument: SerializedWhiteboardDocument; updatedAt: string; version: number; };
                members: WhiteboardMember[];
                role: WhiteboardRole;
                whiteboard: WhiteboardMetadata;
            }> {
        const qs = shareToken ? `?token=${encodeURIComponent(shareToken)}` : '';

        return this.request(`/api/whiteboards/${encodeURIComponent(boardId)}${qs}`, accessToken);
    }

    public updateBoard(
            accessToken: string,
            boardId: string,
            updates: {
                accessMode?: WhiteboardAccessMode;
                defaultRole?: 'editor' | 'commenter' | 'viewer';
                regenerateShareToken?: boolean;
                title?: string;
            }
    ): Promise<{ whiteboard: WhiteboardMetadata; }> {
        return this.request(`/api/whiteboards/${encodeURIComponent(boardId)}`, accessToken, {
            method: 'PATCH',
            body: JSON.stringify(updates)
        });
    }

    public duplicateBoard(
            accessToken: string,
            boardId: string,
            title?: string
    ): Promise<{ whiteboard: WhiteboardMetadata; }> {
        return this.request(`/api/whiteboards/${encodeURIComponent(boardId)}/duplicate`, accessToken, {
            method: 'POST',
            body: JSON.stringify({ title })
        });
    }

    public deleteBoard(accessToken: string, boardId: string, permanent = false): Promise<{ deleted: boolean; }> {
        return this.request(
            `/api/whiteboards/${encodeURIComponent(boardId)}${permanent ? '?permanent=true' : ''}`,
            accessToken,
            { method: 'DELETE' }
        );
    }

    public restoreBoard(accessToken: string, boardId: string): Promise<{ whiteboard: WhiteboardMetadata; }> {
        return this.request(`/api/whiteboards/${encodeURIComponent(boardId)}/restore`, accessToken, {
            method: 'POST'
        });
    }

    public applyOperations(
            accessToken: string,
            boardId: string,
            operations: WhiteboardOperation[],
            shareToken?: string | null
    ): Promise<{ acceptedOps: WhiteboardOperation[]; documentVersion: number; }> {
        return this.request(`/api/whiteboards/${encodeURIComponent(boardId)}/ops`, accessToken, {
            method: 'POST',
            body: JSON.stringify({ operations, token: shareToken })
        });
    }

    public saveDocumentSnapshot(
            accessToken: string,
            boardId: string,
            serializedDocument: SerializedWhiteboardDocument,
            shareToken?: string | null
    ): Promise<{ serializedDocument: SerializedWhiteboardDocument; updatedAt: string; version: number; }> {
        return this.request(`/api/whiteboards/${encodeURIComponent(boardId)}/document`, accessToken, {
            method: 'PUT',
            body: JSON.stringify({ serializedDocument, token: shareToken })
        });
    }

    public addMember(
            accessToken: string,
            boardId: string,
            email: string,
            role: WhiteboardRole
    ): Promise<{ member: WhiteboardMember; }> {
        return this.request(`/api/whiteboards/${encodeURIComponent(boardId)}/members`, accessToken, {
            method: 'POST',
            body: JSON.stringify({ email, role })
        });
    }

    public removeMember(accessToken: string, boardId: string, userId: string): Promise<{ removed: boolean; }> {
        return this.request(
            `/api/whiteboards/${encodeURIComponent(boardId)}/members/${encodeURIComponent(userId)}`,
            accessToken,
            { method: 'DELETE' }
        );
    }

    public addComment(
            accessToken: string,
            boardId: string,
            payload: { body: string; objectId?: string | null; parentId?: string | null; token?: string | null; x?: number; y?: number; }
    ): Promise<{ comment: WhiteboardComment; }> {
        return this.request(`/api/whiteboards/${encodeURIComponent(boardId)}/comments`, accessToken, {
            method: 'POST',
            body: JSON.stringify(payload)
        });
    }

    public updateComment(
            accessToken: string,
            boardId: string,
            commentId: string,
            payload: { body?: string; resolved?: boolean; }
    ): Promise<{ comment: WhiteboardComment; }> {
        return this.request(
            `/api/whiteboards/${encodeURIComponent(boardId)}/comments/${encodeURIComponent(commentId)}`,
            accessToken,
            { method: 'PATCH', body: JSON.stringify(payload) }
        );
    }

    public deleteComment(accessToken: string, boardId: string, commentId: string): Promise<{ deleted: boolean; }> {
        return this.request(
            `/api/whiteboards/${encodeURIComponent(boardId)}/comments/${encodeURIComponent(commentId)}`,
            accessToken,
            { method: 'DELETE' }
        );
    }

    public toggleReaction(
            accessToken: string,
            boardId: string,
            commentId: string,
            emoji: string
    ): Promise<{ comment: WhiteboardComment; }> {
        return this.request(
            `/api/whiteboards/${encodeURIComponent(boardId)}/comments/${encodeURIComponent(commentId)}/react`,
            accessToken,
            { method: 'POST', body: JSON.stringify({ emoji }) }
        );
    }
}

export const whiteboardApiClient = new WhiteboardApiClient();
