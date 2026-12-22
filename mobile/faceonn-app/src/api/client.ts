import axios, { AxiosError, AxiosInstance, InternalAxiosRequestConfig } from 'axios';
import { getEnvConfig } from '@/config/env';
import { secureStorage } from '@/storage/secureStorage';
import { logger } from '@/utils/logger';
import { AuthSessionResponse } from './types';

export class ApiError extends Error {
  status: number;
  code?: string;
  isOffline: boolean;
  isTimeout: boolean;

  constructor(params: {
    message: string;
    status?: number;
    code?: string;
    isOffline?: boolean;
    isTimeout?: boolean;
  }) {
    super(params.message);
    this.name = 'ApiError';
    this.status = params.status ?? 0;
    this.code = params.code;
    this.isOffline = Boolean(params.isOffline);
    this.isTimeout = Boolean(params.isTimeout);
  }
}

interface AuthBridge {
  getAccessToken: () => string | null;
  onTokensRefreshed: (payload: AuthSessionResponse) => void;
  onSessionInvalidated: (reason?: string) => void;
}

let authBridge: AuthBridge | null = null;
let inflightRefreshPromise: Promise<string | null> | null = null;

export function registerAuthBridge(bridge: AuthBridge): void {
  authBridge = bridge;
}

export function createApiClient(): AxiosInstance {
  const client = axios.create({
    timeout: 15000,
    headers: {
      'Content-Type': 'application/json',
      'X-Client-Type': 'mobile',
    },
  });

  client.interceptors.request.use((config: InternalAxiosRequestConfig) => {
    const env = getEnvConfig();
    config.baseURL = env.apiBaseUrl;
    config.headers.set('X-Client-Type', 'mobile');

    const token = authBridge?.getAccessToken();
    if (token && !config.headers.get('Authorization')) {
      config.headers.set('Authorization', `Bearer ${token}`);
    }
    return config;
  });

  client.interceptors.response.use(
    response => response,
    async (error: AxiosError<{ error?: string; message?: string; code?: string }>) => {
      const originalRequest = error.config as (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined;

      if (
        error.response?.status === 401 &&
        originalRequest &&
        !originalRequest._retry &&
        !originalRequest.url?.includes('/api/auth/login') &&
        !originalRequest.url?.includes('/api/auth/refresh') &&
        !originalRequest.url?.includes('/api/auth/logout')
      ) {
        originalRequest._retry = true;
        const newAccessToken = await performSingleFlightRefresh();
        if (newAccessToken) {
          originalRequest.headers.set('Authorization', `Bearer ${newAccessToken}`);
          return client(originalRequest);
        }
      }

      throw normalizeAxiosError(error);
    },
  );

  return client;
}

export async function performSingleFlightRefresh(): Promise<string | null> {
  if (inflightRefreshPromise) {
    return inflightRefreshPromise;
  }

  inflightRefreshPromise = (async () => {
    try {
      const stored = await secureStorage.loadTokens();
      if (!stored?.refreshToken) {
        await secureStorage.clearTokens();
        authBridge?.onSessionInvalidated('NO_REFRESH_TOKEN');
        return null;
      }

      const env = getEnvConfig();
      const response = await axios.post<AuthSessionResponse>(
        `${env.apiBaseUrl}/api/auth/refresh`,
        { refreshToken: stored.refreshToken },
        {
          timeout: 12000,
          headers: {
            'Content-Type': 'application/json',
            'X-Client-Type': 'mobile',
          },
        },
      );

      const data = response.data;
      const nextRefreshToken = data.refreshToken || stored.refreshToken;
      if (!data.accessToken || !nextRefreshToken) {
        throw new Error('Malformed refresh response from server');
      }

      await secureStorage.saveTokens({
        accessToken: data.accessToken,
        refreshToken: nextRefreshToken,
      });
      if (data.user) {
        secureStorage.saveUser(data.user);
      }

      authBridge?.onTokensRefreshed({
        ...data,
        refreshToken: nextRefreshToken,
      });
      return data.accessToken;
    } catch (err) {
      const normalized = normalizeAxiosError(err);
      logger.warn('AuthRefresh', 'Session refresh failed', {
        status: normalized.status,
        code: normalized.code,
        message: normalized.message,
      });
      if (normalized.status === 401 || normalized.status === 403) {
        await secureStorage.clearTokens();
        authBridge?.onSessionInvalidated(normalized.message);
      }
      return null;
    } finally {
      inflightRefreshPromise = null;
    }
  })();

  return inflightRefreshPromise;
}

export function normalizeAxiosError(err: unknown): ApiError {
  if (err instanceof ApiError) {
    return err;
  }

  if (axios.isAxiosError(err)) {
    const status = err.response?.status ?? 0;
    const data = err.response?.data as { error?: string; message?: string; code?: string } | undefined;
    const isTimeout = err.code === 'ECONNABORTED';
    const isOffline = !err.response && !isTimeout;
    const message =
      data?.error ||
      data?.message ||
      (isTimeout
        ? 'Request timed out. Please try again.'
        : isOffline
          ? 'Unable to reach Faceonn server. Check your internet connection.'
          : err.message || 'An unexpected error occurred');

    return new ApiError({
      message,
      status,
      code: data?.code,
      isOffline,
      isTimeout,
    });
  }

  return new ApiError({
    message: err instanceof Error ? err.message : 'An unexpected error occurred',
  });
}

export const apiClient = createApiClient();
