import { buildMeetingShareUrl, parseMeetingInput } from '@/utils/deepLink';

describe('Deep Link and Meeting Input Parser', () => {
  it('parses https://faceonn.com/meeting/ID and https://meet.faceonn.com/ID', () => {
    expect(parseMeetingInput('https://faceonn.com/meeting/abc-def-ghi')).toEqual({
      roomId: 'abc-def-ghi',
      passcode: undefined,
      source: 'url',
    });
    expect(parseMeetingInput('https://faceonn.com/faceonn-l0g-kon-tl0-38f6fd3c46')).toEqual({
      roomId: 'l0g-kon-tl0',
      passcode: undefined,
      source: 'url',
    });
    expect(parseMeetingInput('https://meet.faceonn.com/team-sync?passcode=1234')).toEqual({
      roomId: 'team-sync',
      passcode: '1234',
      source: 'url',
    });
  });

  it('parses faceonn:// custom scheme links', () => {
    expect(parseMeetingInput('faceonn://meeting/Room_99?pwd=secret')).toEqual({
      roomId: 'room_99',
      passcode: 'secret',
      source: 'scheme',
    });
    expect(parseMeetingInput('faceonn://faceonn.com/uix-x3q-jkk')).toEqual({
      roomId: 'uix-x3q-jkk',
      passcode: undefined,
      source: 'scheme',
    });
  });

  it('parses plain meeting codes and rejects reserved routes or foreign hosts', () => {
    expect(parseMeetingInput('  xyz-123-abc  ')).toEqual({
      roomId: 'xyz-123-abc',
      source: 'code',
    });
    expect(parseMeetingInput('https://evil.example.com/meeting/abc')).toBeNull();
    expect(parseMeetingInput('https://faceonn.com/login')).toBeNull();
    expect(parseMeetingInput('admin')).toBeNull();
    expect(parseMeetingInput('ab')).toBeNull();
  });

  it('builds canonical share URLs', () => {
    expect(buildMeetingShareUrl('abc-def-ghi')).toBe('https://faceonn.com/abc-def-ghi');
  });
});
