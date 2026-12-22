import { apiClient } from './client';
import {
  JoinMeetingResult,
  Meeting,
  MeetingDetailsResponse,
  MeetingOccurrence,
  MeetingStatus,
  PublicMeetingInfo,
  PublicMeetingStatus,
  ScheduleMeetingPayload,
  ScheduleMeetingResponse,
  UserSearchResult,
} from './types';

const VALID_PUBLIC_STATUSES: ReadonlySet<PublicMeetingStatus> = new Set([
  'not_found',
  'cancelled',
  'expired',
  'ended',
  'waiting_for_host',
  'active',
]);

export function normalizePublicMeetingInfo(
  raw: PublicMeetingInfo & { status?: PublicMeetingStatus | MeetingStatus },
): PublicMeetingInfo {
  const rawStatus = raw.status as PublicMeetingStatus | MeetingStatus | undefined;
  const candidateStatus = raw.resolutionStatus ?? rawStatus;
  let status: PublicMeetingStatus = 'not_found';
  if (candidateStatus && VALID_PUBLIC_STATUSES.has(candidateStatus as PublicMeetingStatus)) {
    status = candidateStatus as PublicMeetingStatus;
  } else if (rawStatus === 'scheduled') {
    status = 'waiting_for_host';
  } else if (raw.exists === false) {
    status = 'not_found';
  }

  const resolvedScheduledAt =
    raw.scheduledAt ??
    raw.activeOccurrence?.scheduledAt ??
    raw.nextOccurrence?.scheduledAt ??
    null;

  return {
    ...raw,
    status,
    rawStatus:
      rawStatus && !VALID_PUBLIC_STATUSES.has(rawStatus as PublicMeetingStatus)
        ? (rawStatus as MeetingStatus)
        : raw.rawStatus,
    meetingId: raw.meetingId ?? raw.id,
    scheduledAt: resolvedScheduledAt,
    requiresPasscode: Boolean(raw.requiresPasscode ?? raw.passcodeEnabled),
    requiresAuthentication: Boolean(raw.requiresAuthentication ?? raw.requireAuthentication),
    isHost: Boolean(raw.isHost ?? raw.isOwner ?? raw.isAlternativeHost),
  };
}

export const meetingService = {
  async getTurnConfig(): Promise<{ iceServers: Array<{ urls: string | string[]; username?: string; credential?: string }> }> {
    const { data } = await apiClient.get('/api/meetings/turn-config');
    return data;
  },

  async getPublicInfo(roomId: string): Promise<PublicMeetingInfo> {
    const { data } = await apiClient.get<PublicMeetingInfo>(
      `/api/meetings/${encodeURIComponent(roomId.trim())}/public-info`,
    );
    return normalizePublicMeetingInfo(data);
  },

  async guestJoin(
    roomId: string,
    payload: { displayName: string; passcode?: string },
  ): Promise<JoinMeetingResult> {
    const { data } = await apiClient.post<JoinMeetingResult>(
      `/api/meetings/${encodeURIComponent(roomId.trim())}/guest-join`,
      payload,
    );
    return data;
  },

  async createInstantMeeting(title?: string): Promise<JoinMeetingResult> {
    const { data } = await apiClient.post<JoinMeetingResult>('/api/meetings', { title });
    return data;
  },

  async scheduleMeeting(payload: ScheduleMeetingPayload): Promise<ScheduleMeetingResponse> {
    const { data } = await apiClient.post<ScheduleMeetingResponse>('/api/meetings/schedule', payload);
    return data;
  },

  async listMeetings(): Promise<Meeting[]> {
    const { data } = await apiClient.get<{ meetings: Meeting[] }>('/api/meetings');
    return data.meetings;
  },

  async listUpcomingMeetings(): Promise<Meeting[]> {
    const { data } = await apiClient.get<{ meetings: Meeting[] }>('/api/meetings/upcoming');
    return data.meetings;
  },

  async listPastMeetings(): Promise<Meeting[]> {
    const { data } = await apiClient.get<{ meetings: Meeting[] }>('/api/meetings/past');
    return data.meetings;
  },

  async getMeetingDetails(meetingId: string): Promise<MeetingDetailsResponse> {
    const { data } = await apiClient.get<MeetingDetailsResponse>(
      `/api/meetings/${encodeURIComponent(meetingId)}`,
    );
    return data;
  },

  async getOccurrences(meetingId: string): Promise<MeetingOccurrence[]> {
    const { data } = await apiClient.get<{ occurrences: MeetingOccurrence[] }>(
      `/api/meetings/${encodeURIComponent(meetingId)}/occurrences`,
    );
    return data.occurrences;
  },

  async updateMeeting(meetingId: string, payload: Partial<ScheduleMeetingPayload>): Promise<Meeting> {
    const { data } = await apiClient.patch<{ meeting: Meeting }>(
      `/api/meetings/${encodeURIComponent(meetingId)}`,
      payload,
    );
    return data.meeting;
  },

  async updateOccurrence(
    meetingId: string,
    occurrenceId: string,
    payload: { scheduledAt?: string; durationMinutes?: number },
  ): Promise<MeetingOccurrence> {
    const { data } = await apiClient.patch<{ occurrence: MeetingOccurrence }>(
      `/api/meetings/${encodeURIComponent(meetingId)}/occurrences/${encodeURIComponent(occurrenceId)}`,
      payload,
    );
    return data.occurrence;
  },

  async startMeeting(meetingId: string, occurrenceId?: string): Promise<JoinMeetingResult> {
    const endpoint = occurrenceId
      ? `/api/meetings/${encodeURIComponent(meetingId)}/occurrences/${encodeURIComponent(occurrenceId)}/start`
      : `/api/meetings/${encodeURIComponent(meetingId)}/start`;
    const { data } = await apiClient.post<JoinMeetingResult>(endpoint, {});
    return data;
  },

  async joinMeeting(
    roomId: string,
    options?: { passcode?: string; allowHostAutoStart?: boolean; occurrenceId?: string },
  ): Promise<JoinMeetingResult> {
    const endpoint = options?.occurrenceId
      ? `/api/meetings/${encodeURIComponent(roomId)}/occurrences/${encodeURIComponent(options.occurrenceId)}/join`
      : `/api/meetings/${encodeURIComponent(roomId)}/join`;
    const { data } = await apiClient.post<JoinMeetingResult>(endpoint, {
      passcode: options?.passcode,
      allowHostAutoStart: options?.allowHostAutoStart ?? true,
    });
    return data;
  },

  async getMeetingToken(
    roomId: string,
    options?: { passcode?: string; autoStart?: boolean; occurrenceId?: string },
  ): Promise<JoinMeetingResult> {
    const { data } = await apiClient.get<JoinMeetingResult>(
      `/api/meetings/${encodeURIComponent(roomId)}/token`,
      {
        params: {
          passcode: options?.passcode,
          autoStart: options?.autoStart === false ? 'false' : 'true',
          occurrenceId: options?.occurrenceId,
        },
      },
    );
    return data;
  },

  async recordHostJoined(meetingId: string, sessionId?: string): Promise<void> {
    await apiClient.post(`/api/meetings/${encodeURIComponent(meetingId)}/host-joined`, {
      sessionId,
    });
  },

  async recordHostLeft(meetingId: string, sessionId?: string): Promise<void> {
    await apiClient.post(`/api/meetings/${encodeURIComponent(meetingId)}/host-left`, {
      sessionId,
    });
  },

  async endOccurrence(meetingId: string, occurrenceId?: string): Promise<void> {
    await apiClient.post(`/api/meetings/${encodeURIComponent(meetingId)}/end-occurrence`, {
      occurrenceId,
    });
  },

  async endSeries(meetingId: string): Promise<void> {
    await apiClient.post(`/api/meetings/${encodeURIComponent(meetingId)}/end-series`, {});
  },

  async cancelMeeting(
    meetingId: string,
    scope: 'occurrence' | 'series' = 'occurrence',
    occurrenceId?: string,
  ): Promise<void> {
    await apiClient.post(`/api/meetings/${encodeURIComponent(meetingId)}/cancel`, {
      scope,
      occurrenceId,
    });
  },

  async cancelOccurrence(meetingId: string, occurrenceId: string): Promise<MeetingOccurrence> {
    const { data } = await apiClient.post<{ occurrence: MeetingOccurrence }>(
      `/api/meetings/${encodeURIComponent(meetingId)}/occurrences/${encodeURIComponent(occurrenceId)}/cancel`,
      {},
    );
    return data.occurrence;
  },

  async searchUsers(query: string): Promise<UserSearchResult[]> {
    const { data } = await apiClient.get<{ users: UserSearchResult[] }>('/api/meetings/users/search', {
      params: { q: query },
    });
    return data.users;
  },
};
