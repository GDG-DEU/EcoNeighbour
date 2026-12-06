import { NextFunction, Request, Response } from 'express';
import { randomUUID } from 'crypto';
import { getRequestLogMeta, logInfo, logWarn } from '../utils/logger';

export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const requestId = req.headers['x-request-id']?.toString() || randomUUID();
  const start = Date.now();

  (req as Request & { requestId?: string }).requestId = requestId;
  res.setHeader('x-request-id', requestId);

  logInfo('Incoming request', getRequestLogMeta(req));

  res.on('finish', () => {
    const durationMs = Date.now() - start;
    const payload = {
      ...getRequestLogMeta(req),
      statusCode: res.statusCode,
      durationMs,
      contentLength: res.getHeader('content-length'),
    };

    if (res.statusCode >= 400) {
      logWarn('Request completed with error status', payload);
      return;
    }

    logInfo('Request completed', payload);
  });

  next();
}
