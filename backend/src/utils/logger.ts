import { Request } from 'express';

const SENSITIVE_KEYS = new Set([
  'password',
  'passwordhash',
  'token',
  'refreshtoken',
  'authorization',
  'accesstoken',
]);

type LogMeta = Record<string, unknown>;

function redact(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(redact);
  }

  if (value && typeof value === 'object') {
    const output: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      output[key] = SENSITIVE_KEYS.has(key.toLowerCase()) ? '[REDACTED]' : redact(val);
    }
    return output;
  }

  return value;
}

export function sanitizeForLog(value: unknown): unknown {
  return redact(value);
}

export function serializeError(error: unknown): Record<string, unknown> {
  if (error instanceof Error) {
    const asAny = error as Error & { code?: string; meta?: unknown; details?: unknown };
    return {
      name: asAny.name,
      message: asAny.message,
      stack: asAny.stack,
      code: asAny.code,
      meta: sanitizeForLog(asAny.meta),
      details: sanitizeForLog(asAny.details),
    };
  }

  return { value: sanitizeForLog(error) };
}

function writeLog(level: 'info' | 'warn' | 'error', message: string, meta?: LogMeta): void {
  const payload = {
    timestamp: new Date().toISOString(),
    level,
    message,
    ...(meta ?? {}),
  };

  const line = JSON.stringify(payload);
  if (level === 'error') {
    console.error(line);
    return;
  }
  if (level === 'warn') {
    console.warn(line);
    return;
  }
  console.log(line);
}

export function logInfo(message: string, meta?: LogMeta): void {
  writeLog('info', message, meta);
}

export function logWarn(message: string, meta?: LogMeta): void {
  writeLog('warn', message, meta);
}

export function logError(message: string, error?: unknown, meta?: LogMeta): void {
  writeLog('error', message, {
    ...(meta ?? {}),
    ...(error !== undefined ? { error: serializeError(error) } : {}),
  });
}

export function getRequestLogMeta(req: Request): LogMeta {
  const authHeader = req.headers.authorization;
  const authType = authHeader ? authHeader.split(' ')[0] : undefined;
  const userId = (req as Request & { user?: { id?: string } }).user?.id;

  return {
    requestId: (req as Request & { requestId?: string }).requestId,
    method: req.method,
    path: req.originalUrl,
    ip: req.ip,
    userAgent: req.headers['user-agent'],
    userId,
    authType,
    params: sanitizeForLog(req.params),
    query: sanitizeForLog(req.query),
    body: sanitizeForLog(req.body),
  };
}
