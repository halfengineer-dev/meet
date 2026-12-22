import { apiClient } from './client';
import { getEnvConfig } from '@/config/env';

export const calendarService = {
  getIcsDownloadUrl(meetingId: string): string {
    const env = getEnvConfig();
    return `${env.apiBaseUrl}/api/meetings/${encodeURIComponent(meetingId)}/calendar.ics`;
  },

  async fetchIcsContent(meetingId: string): Promise<string> {
    const { data } = await apiClient.get<string>(
      `/api/meetings/${encodeURIComponent(meetingId)}/calendar.ics`,
      { responseType: 'text' },
    );
    return data;
  },
};
