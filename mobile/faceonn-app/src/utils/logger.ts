const SENSITIVE_KEYS = new Set([
  'accesstoken',
  'refreshtoken',
  'token',
  'password',
  'currentpassword',
  'newpassword',
  'passcode',
  'authorization',
  'cookie',
  'set-cookie',
  'jwt',
  'secret',
]);

function redactValue(value: unknown, depth = 0): unknown {
  if (depth > 5 || value === null || value === undefined) {
    return value;
  }
  if (typeof value === 'string') {
    if (value.startsWith('Bearer ') || value.split('.').length === 3 && value.length > 40) {
      return '[REDACTED_TOKEN]';
    }
    return value;
  }
  if (Array.isArray(value)) {
    return value.map(item => redactValue(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEYS.has(k.toLowerCase())) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = redactValue(v, depth + 1);
      }
    }
    return out;
  }
  return value;
}

export interface DiagnosticEntry {
  timestamp: string;
  level: 'info' | 'warn' | 'error';
  scope: string;
  message: string;
  meta?: unknown;
}

const MAX_DIAGNOSTICS = 100;
const diagnosticRingBuffer: DiagnosticEntry[] = [];

function record(level: DiagnosticEntry['level'], scope: string, message: string, meta?: unknown) {
  const safeMeta = meta !== undefined ? redactValue(meta) : undefined;
  const entry: DiagnosticEntry = {
    timestamp: new Date().toISOString(),
    level,
    scope,
    message,
    ...(safeMeta !== undefined ? { meta: safeMeta } : {}),
  };
  diagnosticRingBuffer.push(entry);
  if (diagnosticRingBuffer.length > MAX_DIAGNOSTICS) {
    diagnosticRingBuffer.shift();
  }

  if (__DEV__) {
    const fn = level === 'error' ? console.error : level === 'warn' ? console.warn : console.log;
    if (safeMeta !== undefined) {
      fn(`[Faceonn:${scope}] ${message}`, safeMeta);
    } else {
      fn(`[Faceonn:${scope}] ${message}`);
    }
  }
}

export const logger = {
  info: (scope: string, message: string, meta?: unknown) => record('info', scope, message, meta),
  warn: (scope: string, message: string, meta?: unknown) => record('warn', scope, message, meta),
  error: (scope: string, message: string, meta?: unknown) => record('error', scope, message, meta),
  getRedactedDiagnostics: (): DiagnosticEntry[] => [...diagnosticRingBuffer],
  clearDiagnostics: () => {
    diagnosticRingBuffer.length = 0;
  },
};
