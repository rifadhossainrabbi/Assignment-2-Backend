import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../utils/AppError';

const hasProp = <K extends string>(value: unknown, key: K): value is Record<K, unknown> =>
  typeof value === 'object' && value !== null && key in value;

export const notFoundHandler = (req: Request, _res: Response, next: NextFunction): void => {
  next(new AppError(404, `Route ${req.method} ${req.originalUrl} not found`));
};

const globalErrorHandler = (
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void => {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      message: err.message,
      ...(err.errors ? { errors: err.errors } : {}),
    });
    return;
  }

  if (hasProp(err, 'status') && typeof err.status === 'number' && err.status >= 400 && err.status < 500) {
    const isParseError = hasProp(err, 'type') && err.type === 'entity.parse.failed';
    res.status(err.status).json({
      success: false,
      message: isParseError ? 'Invalid JSON body' : 'Invalid request',
    });
    return;
  }

  if (hasProp(err, 'code') && typeof err.code === 'string') {
    if (err.code === '23505') {
      res.status(409).json({ success: false, message: 'Resource already exists' });
      return;
    }
    if (err.code === '23503') {
      res.status(404).json({ success: false, message: 'Referenced resource not found' });
      return;
    }
    if (['22003', '22P02', '22007', '22008', '23502', '23514'].includes(err.code)) {
      res.status(400).json({ success: false, message: 'Invalid input value' });
      return;
    }
  }

  console.error('Unhandled error:', err);
  res.status(500).json({
    success: false,
    message: 'Internal server error',
  });
};

export default globalErrorHandler;
