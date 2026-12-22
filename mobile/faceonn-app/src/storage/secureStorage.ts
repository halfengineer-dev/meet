import * as Keychain from 'react-native-keychain';
import { User } from '@/api/types';
import { mmkv } from '@/storage/preferencesStorage';
import { logger } from '@/utils/logger';

const SERVICE_NAME = 'com.faceonn.meet.auth.session';
const ACCOUNT_KEY = 'faceonn_tokens';
const MMKV_TOKENS_KEY = 'auth.session.tokens';
const MMKV_USER_KEY = 'auth.session.user';

export interface StoredSessionTokens {
  accessToken: string;
  refreshToken: string;
}

function parseTokens(raw: string | undefined | null): StoredSessionTokens | null {
  if (!raw) {
    return null;
  }
  try {
    const parsed = JSON.parse(raw) as Partial<StoredSessionTokens>;
    const accessToken = parsed.accessToken || '';
    const refreshToken = parsed.refreshToken || '';
    if (!accessToken && !refreshToken) {
      return null;
    }
    return { accessToken, refreshToken };
  } catch {
    return null;
  }
}

export const secureStorage = {
  async saveTokens(tokens: StoredSessionTokens): Promise<void> {
    const serialized = JSON.stringify({
      accessToken: tokens.accessToken || '',
      refreshToken: tokens.refreshToken || '',
    });
    let keychainError: unknown = null;

    try {
      await Keychain.setGenericPassword(ACCOUNT_KEY, serialized, {
        service: SERVICE_NAME,
        accessible: Keychain.ACCESSIBLE.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
      });
    } catch (error) {
      keychainError = error;
      logger.warn('SecureStorage', 'Keychain token write failed; falling back to MMKV', {
        message: error instanceof Error ? error.message : String(error),
      });
    }

    try {
      mmkv.set(MMKV_TOKENS_KEY, serialized);
    } catch (mmkvError) {
      logger.error('SecureStorage', 'MMKV fallback token write failed', {
        message: mmkvError instanceof Error ? mmkvError.message : String(mmkvError),
      });
      if (keychainError) {
        throw keychainError;
      }
      throw mmkvError;
    }
  },

  async loadTokens(): Promise<StoredSessionTokens | null> {
    try {
      const credentials = await Keychain.getGenericPassword({
        service: SERVICE_NAME,
      });
      if (credentials) {
        const parsed = parseTokens(credentials.password);
        if (parsed) {
          return parsed;
        }
      }
    } catch (error) {
      logger.warn('SecureStorage', 'Failed to read tokens from Keychain; checking MMKV', {
        message: error instanceof Error ? error.message : String(error),
      });
    }

    return parseTokens(mmkv.getString(MMKV_TOKENS_KEY));
  },

  saveUser(user: User | null): void {
    try {
      if (!user) {
        mmkv.delete(MMKV_USER_KEY);
        return;
      }
      mmkv.set(MMKV_USER_KEY, JSON.stringify(user));
    } catch (error) {
      logger.warn('SecureStorage', 'Failed to persist cached user', {
        message: error instanceof Error ? error.message : String(error),
      });
    }
  },

  loadUser(): User | null {
    try {
      const raw = mmkv.getString(MMKV_USER_KEY);
      if (!raw) {
        return null;
      }
      return JSON.parse(raw) as User;
    } catch {
      return null;
    }
  },

  async clearTokens(): Promise<void> {
    try {
      mmkv.delete(MMKV_TOKENS_KEY);
      mmkv.delete(MMKV_USER_KEY);
    } catch (error) {
      logger.warn('SecureStorage', 'Failed to clear MMKV session cache', {
        message: error instanceof Error ? error.message : String(error),
      });
    }

    try {
      await Keychain.resetGenericPassword({
        service: SERVICE_NAME,
      });
    } catch (error) {
      logger.warn('SecureStorage', 'Failed to clear Keychain session tokens', {
        message: error instanceof Error ? error.message : String(error),
      });
    }
  },
};
