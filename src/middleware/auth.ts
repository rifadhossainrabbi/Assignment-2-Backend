import type { NextFunction, Request, Response } from 'express';
import jwt, { type JwtPayload } from 'jsonwebtoken';
import config from '../config';
import { ROLES, type Role } from '../types';
import { AppError } from '../utils/AppError';

const isRole = (value: unknown): value is Role =>
  typeof value === 'string' && (ROLES as readonly string[]).includes(value);

const auth = (...roles: Role[]) => {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      const header = req.headers.authorization;
      if (!header) {
        throw new AppError(401, 'Unauthorized access. Token is missing.');
      }

      const token = header.replace(/^Bearer\s+/i, '').trim();
      if (!token) {
        throw new AppError(401, 'Unauthorized access. Token is missing.');
      }

      let decode: string | JwtPayload;
      try {
        decode = jwt.verify(token, config.jwtSecret);
      } catch {
        throw new AppError(401, 'Invalid or expired token');
      }

      if (
        typeof decode === 'string' ||
        typeof decode.id !== 'number' ||
        !Number.isInteger(decode.id) ||
        decode.id <= 0 ||
        !isRole(decode.role)
      ) {
        throw new AppError(401, 'Invalid or expired token');
      }

      req.user = { id: decode.id, role: decode.role };

      if (roles.length && !roles.includes(req.user.role)) {
        throw new AppError(403, 'Forbidden: insufficient permissions');
      }

      next();
    } catch (error) {
      next(error);
    }
  };
};

export default auth;
