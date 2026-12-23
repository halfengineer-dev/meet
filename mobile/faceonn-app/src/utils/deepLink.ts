const ALLOWED_HOSTS = new Set(['faceonn.com', 'www.faceonn.com', 'meet.faceonn.com']);
const RESERVED_SEGMENTS = new Set([
  'login',
  'signup',
  'dashboard',
  'admin',
  'api',
  'libs',
  'images',
  'static',
  'test',
  'privacy',
  'terms',
]);

export interface ParsedMeetingInput {
  roomId: string;
  passcode?: string;
  source: 'url' | 'scheme' | 'code';
}

export function parseMeetingInput(rawInput: string): ParsedMeetingInput | null {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return null;
  }

  // Handle custom scheme e.g. faceonn://meeting/abc-def-ghi or faceonn://abc-def-ghi
  if (/^faceonn:\/\//i.test(trimmed)) {
    try {
      const url = new URL(trimmed);
      const passcode = url.searchParams.get('passcode') || url.searchParams.get('pwd') || undefined;
      const hostPart = url.hostname ? url.hostname.toLowerCase() : '';
      const segments = url.pathname.split('/').filter(Boolean);

      let roomId = '';
      if (hostPart === 'meeting' || hostPart === 'join' || hostPart === 'room') {
        roomId = segments[0] || '';
      } else if (ALLOWED_HOSTS.has(hostPart)) {
        if (segments[0]?.toLowerCase() === 'meeting' && segments[1]) {
          roomId = segments[1];
        } else if (segments[0] && !RESERVED_SEGMENTS.has(segments[0].toLowerCase())) {
          roomId = segments[0];
        }
      } else if (hostPart && !RESERVED_SEGMENTS.has(hostPart)) {
        roomId = hostPart;
      } else if (segments[0] === 'meeting' && segments[1]) {
        roomId = segments[1];
      } else if (segments[0]) {
        roomId = segments[0];
      }

      roomId = sanitizeRoomId(roomId);
      if (!roomId) return null;
      return { roomId, passcode, source: 'scheme' };
    } catch {
      return null;
    }
  }

  // Handle https://faceonn.com/meeting/ID or https://faceonn.com/ID or https://meet.faceonn.com/meeting/ID
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const url = new URL(trimmed);
      if (!ALLOWED_HOSTS.has(url.hostname.toLowerCase())) {
        return null;
      }
      const passcode = url.searchParams.get('passcode') || url.searchParams.get('pwd') || undefined;
      const segments = url.pathname.split('/').filter(Boolean);
      if (segments.length === 0) return null;

      let candidate = '';
      if (segments[0].toLowerCase() === 'meeting' && segments[1]) {
        candidate = segments[1];
      } else if (!RESERVED_SEGMENTS.has(segments[0].toLowerCase())) {
        candidate = segments[0];
      }

      const roomId = sanitizeRoomId(candidate);
      if (!roomId) return null;
      return { roomId, passcode, source: 'url' };
    } catch {
      return null;
    }
  }

  // Plain meeting ID / room code (e.g. abc-def-ghi)
  const roomId = sanitizeRoomId(trimmed);
  if (!roomId || RESERVED_SEGMENTS.has(roomId)) {
    return null;
  }
  return { roomId, source: 'code' };
}

function sanitizeRoomId(raw: string): string {
  const cleaned = raw.trim().toLowerCase().replace(/^\/+|\/+$/g, '');
  if (!cleaned || cleaned.length < 3 || cleaned.length > 100) {
    return '';
  }
  if (!/^[a-z0-9][a-z0-9_-]*$/.test(cleaned)) {
    return '';
  }
  // If user received an internal Jitsi occurrence room name (faceonn-<roomId>-<10hex>), normalize to public roomId
  const internalMatch = cleaned.match(/^faceonn-([a-z0-9][a-z0-9-]*?)-[0-9a-f]{10}$/);
  if (internalMatch) {
    return internalMatch[1];
  }
  return cleaned;
}

export function buildMeetingShareUrl(roomId: string): string {
  return `https://faceonn.com/${encodeURIComponent(roomId)}`;
}
