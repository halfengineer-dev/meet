import { apiClient } from './client';
import { UserNotification } from './types';

export const notificationService = {
  async listNotifications(): Promise<{ notifications: UserNotification[]; unreadCount: number }> {
    const { data } = await apiClient.get<{
      notifications: UserNotification[];
      unreadCount: number;
    }>('/api/notifications');
    return data;
  },

  async markAsRead(notificationId: string): Promise<void> {
    await apiClient.post(`/api/notifications/${encodeURIComponent(notificationId)}/read`, {});
  },

  async markAllAsRead(): Promise<void> {
    await apiClient.post('/api/notifications/read-all', {});
  },

  async registerPushDevice(payload: {
    token: string;
    platform: 'ios' | 'android';
    deviceName?: string;
    appVersion?: string;
  }): Promise<void> {
    await apiClient.post('/api/notifications/devices', payload);
  },

  async unregisterPushDevice(token: string): Promise<void> {
    await apiClient.delete(`/api/notifications/devices/${encodeURIComponent(token)}`);
  },
};
