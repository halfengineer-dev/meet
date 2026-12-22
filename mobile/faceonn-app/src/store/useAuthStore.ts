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
      if (payload.user) {
        secureStorage.saveUser(payload.user);
      }
      set(state => ({
        status: 'authenticated',
        user: payload.user ?? state.user,
        accessToken: payload.accessToken,
        sessionError: null,
      }));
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
      const cachedUser = secureStorage.loadUser();
      try {
        const stored = await secureStorage.loadTokens();
        if (!stored || (!stored.refreshToken && !stored.accessToken)) {
          set({ status: 'unauthenticated', user: null, accessToken: null });
          return;
        }

        // Case 1: Only accessToken persisted (e.g. legacy/mobile response without refreshToken)
        if (!stored.refreshToken) {
          set({ accessToken: stored.accessToken, user: cachedUser });
          try {
            const me = await authService.getMe();
            secureStorage.saveUser(me);
            set({ status: 'authenticated', user: me, accessToken: stored.accessToken });
            return;
          } catch (err) {
            const apiErr = err as { status?: number };
            if (apiErr?.status === 401 || apiErr?.status === 403) {
              await secureStorage.clearTokens();
              set({ status: 'unauthenticated', user: null, accessToken: null });
              return;
            }
            if (cachedUser) {
              set({ status: 'authenticated', user: cachedUser, accessToken: stored.accessToken });
              return;
            }
            set({ status: 'unauthenticated', user: null, accessToken: null });
            return;
          }
        }

        // Case 2: Rotate via single-flight refresh to validate session & obtain fresh access token
        const newAccessToken = await performSingleFlightRefresh();
        if (!newAccessToken) {
          // If 401/403 invalidated & wiped storage, remain unauthenticated; if offline/timeout,
          // keep cached authenticated session so users stay logged in across restarts.
          const remaining = await secureStorage.loadTokens();
          if (remaining?.accessToken && cachedUser) {
            set({
              status: 'authenticated',
              user: cachedUser,
              accessToken: remaining.accessToken,
              sessionError: null,
            });
            return;
          }
          set({ status: 'unauthenticated', user: null, accessToken: null });
          return;
        }

        if (!get().user) {
          try {
            const user = await authService.getMe();
            secureStorage.saveUser(user);
            set({ status: 'authenticated', user, accessToken: newAccessToken });
          } catch (meErr) {
            if (cachedUser) {
              set({ status: 'authenticated', user: cachedUser, accessToken: newAccessToken });
            } else {
              throw meErr;
            }
          }
        }
      } catch (err) {
        logger.warn('AuthStore', 'Session restoration failed', {
          message: err instanceof Error ? err.message : String(err),
        });
        set({ status: 'unauthenticated', user: null, accessToken: null });
      }
    },

    setSession: async payload => {
      secureStorage.saveUser(payload.user);
      await secureStorage.saveTokens({
        accessToken: payload.accessToken,
        refreshToken: payload.refreshToken || '',
      });
      set({
        status: 'authenticated',
        user: payload.user,
        accessToken: payload.accessToken,
        sessionError: null,
      });
    },

    updateUser: user => {
      secureStorage.saveUser(user);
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
