import { apiClient } from './client';
import { MeetingInvitation, ReceivedInvitation } from './types';

export const invitationService = {
  async addInvitations(meetingId: string, emails: string[]): Promise<MeetingInvitation[]> {
    const { data } = await apiClient.post<{ invitees: MeetingInvitation[] }>(
      `/api/meetings/${encodeURIComponent(meetingId)}/invitations`,
      { emails },
    );
    return data.invitees;
  },

  async removeInvitation(meetingId: string, invitationId: string): Promise<boolean> {
    const { data } = await apiClient.delete<{ success: boolean }>(
      `/api/meetings/${encodeURIComponent(meetingId)}/invitations/${encodeURIComponent(invitationId)}`,
    );
    return data.success;
  },

  async listReceivedInvitations(): Promise<ReceivedInvitation[]> {
    const { data } = await apiClient.get<{ invitations: ReceivedInvitation[] }>(
      '/api/meetings/invitations/received',
    );
    return data.invitations;
  },

  async respondToInvitation(
    invitationId: string,
    status: 'accepted' | 'declined',
  ): Promise<ReceivedInvitation> {
    const { data } = await apiClient.post<{ invitation: ReceivedInvitation }>(
      `/api/meetings/invitations/${encodeURIComponent(invitationId)}/respond`,
      { status },
    );
    return data.invitation;
  },
};
