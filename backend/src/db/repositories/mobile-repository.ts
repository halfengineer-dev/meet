import { v4 as uuidv4 } from 'uuid';
import { getDatabasePool, isUsingPostgres } from '../database';

export interface PushDeviceRecord {
  id: string;
  user_id: string;
  token: string;
  platform: 'ios' | 'android';
  device_name: string | null;
  app_version: string | null;
  created_at: Date;
  updated_at: Date;
}

class MobileRepository {
  private inMemoryDevices: Map<string, PushDeviceRecord> = new Map();
  private inMemoryReads: Map<string, Set<string>> = new Map();

  public async registerPushDevice(input: {
    userId: string;
    token: string;
    platform: 'ios' | 'android';
    deviceName?: string | null;
    appVersion?: string | null;
  }): Promise<PushDeviceRecord> {
    const now = new Date();
    const cleanToken = input.token.trim();

    if (isUsingPostgres()) {
      const pool = getDatabasePool()!;
      const id = uuidv4();
      const res = await pool.query(
        `INSERT INTO user_push_devices (id, user_id, token, platform, device_name, app_version, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (user_id, token)
         DO UPDATE SET platform = EXCLUDED.platform, device_name = EXCLUDED.device_name, app_version = EXCLUDED.app_version, updated_at = EXCLUDED.updated_at
         RETURNING *`,
        [id, input.userId, cleanToken, input.platform, input.deviceName || null, input.appVersion || null, now, now]
      );
      return res.rows[0];
    }

    const key = `${input.userId}:${cleanToken}`;
    const existing = this.inMemoryDevices.get(key);
    const record: PushDeviceRecord = {
      id: existing?.id || uuidv4(),
      user_id: input.userId,
      token: cleanToken,
      platform: input.platform,
      device_name: input.deviceName || null,
      app_version: input.appVersion || null,
      created_at: existing?.created_at || now,
      updated_at: now,
    };
    this.inMemoryDevices.set(key, record);
    return { ...record };
  }

  public async unregisterPushDevice(userId: string, token: string): Promise<boolean> {
    const cleanToken = token.trim();
    if (isUsingPostgres()) {
      const pool = getDatabasePool()!;
      const res = await pool.query(
        'DELETE FROM user_push_devices WHERE user_id = $1 AND token = $2',
        [userId, cleanToken]
      );
      return (res.rowCount || 0) > 0;
    }

    return this.inMemoryDevices.delete(`${userId}:${cleanToken}`);
  }

  public async listPushDevices(userId: string): Promise<PushDeviceRecord[]> {
    if (isUsingPostgres()) {
      const pool = getDatabasePool()!;
      const res = await pool.query(
        'SELECT * FROM user_push_devices WHERE user_id = $1 ORDER BY updated_at DESC',
        [userId]
      );
      return res.rows;
    }

    const out: PushDeviceRecord[] = [];
    for (const d of this.inMemoryDevices.values()) {
      if (d.user_id === userId) out.push({ ...d });
    }
    return out;
  }

  public async getReadNotificationIds(userId: string): Promise<Set<string>> {
    if (isUsingPostgres()) {
      const pool = getDatabasePool()!;
      const res = await pool.query(
        'SELECT notification_id FROM user_notification_reads WHERE user_id = $1',
        [userId]
      );
      return new Set(res.rows.map((r: any) => r.notification_id));
    }

    return new Set(this.inMemoryReads.get(userId) || []);
  }

  public async markNotificationRead(userId: string, notificationId: string): Promise<void> {
    if (isUsingPostgres()) {
      const pool = getDatabasePool()!;
      await pool.query(
        `INSERT INTO user_notification_reads (user_id, notification_id, read_at)
         VALUES ($1, $2, CURRENT_TIMESTAMP)
         ON CONFLICT (user_id, notification_id) DO NOTHING`,
        [userId, notificationId]
      );
      return;
    }

    const set = this.inMemoryReads.get(userId) || new Set<string>();
    set.add(notificationId);
    this.inMemoryReads.set(userId, set);
  }

  public async markManyRead(userId: string, notificationIds: string[]): Promise<void> {
    for (const nid of notificationIds) {
      await this.markNotificationRead(userId, nid);
    }
  }
}

export const mobileRepository = new MobileRepository();
