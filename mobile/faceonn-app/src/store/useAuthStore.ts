import { create } from 'zustand';
import { authService } from '@/api/authService';
import { performSingleFlightRefresh, registerAuthBridge } from '@/api/client';
import { queryClient } from '@/api/queryClient';
import { AuthSessionResponse, User } from '@/api/types';
import { secureStorage } from '@/storage/secureStorage';
import { logger } from '@/utils/logger';

export type AuthStatus = 'initializing' | 'authenticated' | 'unauthenticated';

interface AuthState {
  status: AuthStatus;
  user: User | null;
  accessToken: string | null;
  sessionError: string | null;

  restoreSession: () => Promise<void>;
  setSession: (payload: AuthSessionResponse) => Promise<void>;
  updateUser: (user: User) => void;
  logout: () => Promise<void>;
  clearError: () => void;
}

export const useAuthStore = create<AuthState>((set, get) => {
  registerAuthBridge({
    getAccessToken: () => get().accessToken,
    onTokensRefreshed: payload => {
      set({
        status: 'authenticated',
        user: payload.user,
        accessToken: payload.accessToken,
        sessionError: null,
      });
    },
    onSessionInvalidated: reason => {
      logger.warn('AuthStore', 'Session invalidated', { reason });
      queryClient.clear();
      set({
        status: 'unauthenticated',
        user: null,
        accessToken: null,
        sessionError: reason && reason !== 'NO_REFRESH_TOKEN' ? reason : null,
      });
    },
  });

  return {
    status: 'initializing',
    user: null,
    accessToken: null,
    sessionError: null,

    restoreSession: async () => {
      set({ status: 'initializing', sessionError: null });
      try {
        const stored = await secureStorage.loadTokens();
        if (!stored?.refreshToken) {
          set({ status: 'unauthenticated', user: null, accessToken: null });
          return;
        }

        // Always rotate via single-flight refresh to validate session & obtain fresh user + access token
        const newAccessToken = await performSingleFlightRefresh();
        if (!newAccessToken) {
          // If offline and we had an access token, fall back gracefully to unauthenticated or retry on dashboard
          const current = get();
          if (current.status === 'initializing') {
            set({ status: 'unauthenticated', user: null, accessToken: null });
          }
          return;
        }

        // Fetch fresh user if refresh bridge didn't already populate it
        if (!get().user) {
          const user = await authService.getMe();
          set({ status: 'authenticated', user, accessToken: newAccessToken });
        }
      } catch (err) {
        logger.warn('AuthStore', 'Session restoration failed', {
          message: err instanceof Error ? err.message : String(err),
        });
        set({ status: 'unauthenticated', user: null, accessToken: null });
      }
    },

    setSession: async payload => {
      if (payload.refreshToken) {
        await secureStorage.saveTokens({
          accessToken: payload.accessToken,
          refreshToken: payload.refreshToken,
        });
      }
      set({
        status: 'authenticated',
        user: payload.user,
        accessToken: payload.accessToken,
        sessionError: null,
      });
    },

    updateUser: user => {
      set({ user });
    },

    logout: async () => {
      const stored = await secureStorage.loadTokens();
      try {
        if (stored?.refreshToken) {
          await authService.logout(stored.refreshToken);
        }
      } catch (err) {
        logger.warn('AuthStore', 'Server logout request failed; clearing local session', {
          message: err instanceof Error ? err.message : String(err),
        });
      } finally {
        await secureStorage.clearTokens();
        queryClient.clear();
        set({
          status: 'unauthenticated',
          user: null,
          accessToken: null,
          sessionError: null,
        });
      }
    },

    clearError: () => set({ sessionError: null }),
  };
});
