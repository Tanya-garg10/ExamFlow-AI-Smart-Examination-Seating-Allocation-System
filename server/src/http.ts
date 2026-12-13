import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';

export class ApiError extends Error {
  status: number;
  details?: unknown;

  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

type Handler = (req: Request, res: Response, next: NextFunction) => unknown | Promise<unknown>;

export function asyncHandler(fn: Handler) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export function parseBody<T>(schema: { parse: (value: unknown) => T }, body: unknown): T {
  try {
    return schema.parse(body);
  } catch (error) {
    if (error instanceof ZodError) {
      const details = error.issues.map((issue) => ({
        field: issue.path.join('.') || '(body)',
        message: issue.message,
      }));
      throw new ApiError(422, details[0]?.message ?? 'Validation failed', details);
    }
    throw error;
  }
}

export function errorMiddleware(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ApiError) {
    res.status(err.status).json({ error: err.message, details: err.details ?? null });
    return;
  }
  if (err instanceof ZodError) {
    res.status(422).json({
      error: err.issues[0]?.message ?? 'Validation failed',
      details: err.issues.map((i) => ({ field: i.path.join('.'), message: i.message })),
    });
    return;
  }
  const message = err instanceof Error ? err.message : 'Unexpected server error';
  // A UNIQUE constraint failure is a user-facing conflict, not a crash.
  if (/UNIQUE constraint failed/i.test(message)) {
    res.status(409).json({ error: 'A record with the same unique identifier already exists.', details: message });
    return;
  }
  if (/FOREIGN KEY constraint failed/i.test(message)) {
    res.status(409).json({ error: 'This record is still referenced by other data and cannot be changed.', details: message });
    return;
  }
  console.error('[examflow] unhandled error:', err);
  res.status(500).json({ error: message });
}
