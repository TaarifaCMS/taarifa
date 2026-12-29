const SENSITIVE_KEYS = new Set([
  'password',
  'pass',
  'passwd',
  'secret',
  'token',
  'access_token',
  'refresh_token',
  'api_key',
  'apikey',
  'authorization',
  'cookie',
  'set-cookie',
  'session_secret',
  'app_encryption_key'
]);

function sanitizeMeta(value, depth = 0) {
  if (depth > 5) return '[MaxDepth]';
  if (value === null || value === undefined) return value;
  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message,
      code: value.code || undefined,
      stack: value.stack
    };
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeMeta(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (SENSITIVE_KEYS.has(String(k).toLowerCase())) {
        out[k] = '***REDACTED***';
      } else {
        out[k] = sanitizeMeta(v, depth + 1);
      }
    }
    return out;
  }
  return value;
}

module.exports = { sanitizeMeta };
