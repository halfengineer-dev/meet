import { apiClient, performSingleFlightRefresh } from './client';
import { ActiveSession, AuthSessionResponse, User } from './types';

export const authService = {
  async login(email: string, password: string): Promise<AuthSessionResponse> {
    const { data } = await apiClient.post<AuthSessionResponse>('/api/auth/login', {
      email: email.trim().toLowerCase(),
      password,
    });
    return data;
  },

  async register(payload: { name: string; email: string; password: string }): Promise<AuthSessionResponse> {
    const { data } = await apiClient.post<AuthSessionResponse>('/api/auth/register', {
      name: payload.name.trim(),
      email: payload.email.trim().toLowerCase(),
      password: payload.password,
    });
    return data;
  },

  async refresh(): Promise<string | null> {
    return performSingleFlightRefresh();
  },

  async logout(refreshToken?: string): Promise<void> {
    await apiClient.post('/api/auth/logout', refreshToken ? { refreshToken } : {});
  },

  async getMe(): Promise<User> {
    const { data } = await apiClient.get<{ user: User }>('/api/auth/me');
    return data.user;
  },

  async updateProfile(payload: { name?: string; avatarUrl?: string | null }): Promise<User> {
    const { data } = await apiClient.patch<{ user: User }>('/api/auth/me', payload);
    return data.user;
  },

  async changePassword(payload: {
    currentPassword: string;
    newPassword: string;
    revokeOtherSessions?: boolean;
  }): Promise<{ success: boolean; message: string }> {
    const { data } = await apiClient.post<{ success: boolean; message: string }>(
      '/api/auth/change-password',
      payload,
    );
    return data;
  },

  async listSessions(): Promise<ActiveSession[]> {
    const { data } = await apiClient.get<{ sessions: ActiveSession[] }>('/api/auth/sessions');
    return data.sessions;
  },

  async revokeSession(sessionId: string): Promise<void> {
    await apiClient.delete(`/api/auth/sessions/${encodeURIComponent(sessionId)}`);
  },
};
