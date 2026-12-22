import * as Keychain from 'react-native-keychain';
import { logger } from '@/utils/logger';

const SERVICE_NAME = 'com.faceonn.meet.auth.session';
const ACCOUNT_KEY = 'faceonn_tokens';

export interface StoredSessionTokens {
  accessToken: string;
  refreshToken: string;
}

export const secureStorage = {
  async saveTokens(tokens: StoredSessionTokens): Promise<void> {
    try {
      await Keychain.setGenericPassword(ACCOUNT_KEY, JSON.stringify(tokens), {
        service: SERVICE_NAME,
        accessible: Keychain.ACCESSIBLE.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
      });
    } catch (error) {
      logger.error('SecureStorage', 'Failed to persist session tokens', {
        message: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  },

  async loadTokens(): Promise<StoredSessionTokens | null> {
    try {
      const credentials = await Keychain.getGenericPassword({
        service: SERVICE_NAME,
      });
      if (!credentials) {
        return null;
      }
      const parsed = JSON.parse(credentials.password) as Partial<StoredSessionTokens>;
      if (!parsed.refreshToken) {
        return null;
      }
      return {
        accessToken: parsed.accessToken || '',
        refreshToken: parsed.refreshToken,
      };
    } catch (error) {
      logger.warn('SecureStorage', 'Failed to load session tokens', {
        message: error instanceof Error ? error.message : String(error),
      });
      return null;
    }
  },

  async clearTokens(): Promise<void> {
    try {
      await Keychain.resetGenericPassword({
        service: SERVICE_NAME,
      });
    } catch (error) {
      logger.warn('SecureStorage', 'Failed to clear session tokens', {
        message: error instanceof Error ? error.message : String(error),
      });
    }
  },
};
