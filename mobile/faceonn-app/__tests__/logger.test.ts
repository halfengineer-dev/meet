import { logger } from '@/utils/logger';

describe('Redacted Diagnostics Logger', () => {
  beforeEach(() => {
    logger.clearDiagnostics();
  });

  it('redacts tokens, passwords, passcodes, and JWT strings', () => {
    logger.info('Auth', 'Attempted login', {
      email: 'user@faceonn.com',
      password: 'SuperSecretPassword123!',
      accessToken: 'abc.def.ghi',
      refreshToken: 'refresh-hex-token',
      passcode: '9999',
      nested: {
        jwt: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjMifQ.signature_part_here',
      },
    });

    const entries = logger.getRedactedDiagnostics();
    expect(entries).toHaveLength(1);
    const meta = entries[0].meta as Record<string, any>;
    expect(meta.email).toBe('user@faceonn.com');
    expect(meta.password).toBe('[REDACTED]');
    expect(meta.accessToken).toBe('[REDACTED]');
    expect(meta.refreshToken).toBe('[REDACTED]');
    expect(meta.passcode).toBe('[REDACTED]');
    expect(meta.nested.jwt).toBe('[REDACTED]');
  });
});
