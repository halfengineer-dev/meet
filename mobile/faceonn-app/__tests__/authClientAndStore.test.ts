import axios from 'axios';
import { authService } from '@/api/authService';
import { performSingleFlightRefresh } from '@/api/client';
import { secureStorage } from '@/storage/secureStorage';
import { useAuthStore } from '@/store/useAuthStore';

jest.mock('axios', () => {
  const actual = jest.requireActual('axios');
  const mockPost = jest.fn();
  const mockInstance = {
    interceptors: { request: { use: jest.fn() }, response: { use: jest.fn() } },
    post: jest.fn(async () => ({ data: { success: true } })),
    get: jest.fn(async () => ({ data: {} })),
  };
  return {
    ...actual,
    default: {
      ...actual.default,
      create: () => mockInstance,
      post: mockPost,
      isAxiosError: actual.isAxiosError,
    },
    create: () => mockInstance,
    post: mockPost,
  };
});

describe('Auth Store & Single-Flight Token Refresh', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await secureStorage.clearTokens();
    useAuthStore.setState({
      status: 'unauthenticated',
      user: null,
      accessToken: null,
      sessionError: null,
    });
  });

  it('coalesces concurrent refresh calls into a single /api/auth/refresh request and rotates tokens', async () => {
    await secureStorage.saveTokens({
      accessToken: 'expired-access',
      refreshToken: 'refresh-1',
    });

    (axios.post as jest.Mock).mockResolvedValueOnce({
      data: {
        accessToken: 'fresh-access-2',
        refreshToken: 'refresh-2',
        user: {
          id: 'u1',
          name: 'Alex',
          email: 'alex@faceonn.com',
          avatarUrl: null,
          emailVerified: true,
          role: 'user',
          status: 'active',
          createdAt: new Date().toISOString(),
          lastLoginAt: null,
        },
      },
    });

    const [t1, t2, t3] = await Promise.all([
      performSingleFlightRefresh(),
      performSingleFlightRefresh(),
      performSingleFlightRefresh(),
    ]);

    expect(axios.post).toHaveBeenCalledTimes(1);
    expect(t1).toBe('fresh-access-2');
    expect(t2).toBe('fresh-access-2');
    expect(t3).toBe('fresh-access-2');

    const persisted = await secureStorage.loadTokens();
    expect(persisted).toEqual({
      accessToken: 'fresh-access-2',
      refreshToken: 'refresh-2',
    });
    expect(useAuthStore.getState().status).toBe('authenticated');
  });

  it('clears tokens and invalidates session on logout', async () => {
    await useAuthStore.getState().setSession({
      accessToken: 'acc',
      refreshToken: 'ref',
      user: {
        id: 'u1',
        name: 'Alex',
        email: 'alex@faceonn.com',
        avatarUrl: null,
        emailVerified: true,
        role: 'user',
        status: 'active',
        createdAt: new Date().toISOString(),
        lastLoginAt: null,
      },
    });

    await useAuthStore.getState().logout();
    expect(useAuthStore.getState().status).toBe('unauthenticated');
    expect(useAuthStore.getState().user).toBeNull();
    expect(await secureStorage.loadTokens()).toBeNull();
  });

  it('persists and restores session across restarts even when server omits refreshToken', async () => {
    const sampleUser = {
      id: 'u-persist',
      name: 'Demo User',
      email: 'demo@faceonn.com',
      avatarUrl: null,
      emailVerified: true,
      role: 'user' as const,
      status: 'active',
      createdAt: '2026-01-01T00:00:00.000Z',
      lastLoginAt: null,
    };

    await useAuthStore.getState().setSession({
      accessToken: 'acc-only-token',
      user: sampleUser,
    });

    // Simulate fresh cold start in-memory state
    useAuthStore.setState({
      status: 'initializing',
      user: null,
      accessToken: null,
      sessionError: null,
    });

    jest.spyOn(authService, 'getMe').mockResolvedValueOnce(sampleUser);
    await useAuthStore.getState().restoreSession();

    expect(useAuthStore.getState().status).toBe('authenticated');
    expect(useAuthStore.getState().user?.email).toBe('demo@faceonn.com');
    expect(useAuthStore.getState().accessToken).toBe('acc-only-token');
  });

  it('keeps cached session authenticated offline when refresh encounters a network error', async () => {
    const sampleUser = {
      id: 'u-offline',
      name: 'Offline User',
      email: 'offline@faceonn.com',
      avatarUrl: null,
      emailVerified: true,
      role: 'user' as const,
      status: 'active',
      createdAt: '2026-01-01T00:00:00.000Z',
      lastLoginAt: null,
    };

    await useAuthStore.getState().setSession({
      accessToken: 'cached-acc',
      refreshToken: 'cached-ref',
      user: sampleUser,
    });

    useAuthStore.setState({
      status: 'initializing',
      user: null,
      accessToken: null,
      sessionError: null,
    });

    (axios.post as jest.Mock).mockRejectedValueOnce(new Error('Network Error'));
    await useAuthStore.getState().restoreSession();

    expect(useAuthStore.getState().status).toBe('authenticated');
    expect(useAuthStore.getState().user?.email).toBe('offline@faceonn.com');
    expect(useAuthStore.getState().accessToken).toBe('cached-acc');
  });
});
