import { AppError, type FieldError } from './AppError';

export const INT_MAX = 2147483647;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const ensureBodyObject = (body: unknown): Record<string, unknown> => {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new AppError(400, 'Validation Error', [
      { field: 'body', message: 'Request body must be a JSON object' },
    ]);
  }
  return body as Record<string, unknown>;
};

export const parseId = (value: unknown, field = 'id'): number => {
  const raw = Array.isArray(value) ? value[0] : value;
  const text = typeof raw === 'string' ? raw : '';
  const id = /^\d+$/.test(text) ? Number(text) : NaN;

  if (!Number.isSafeInteger(id) || id < 1 || id > INT_MAX) {
    throw new AppError(400, 'Validation Error', [
      { field, message: 'Must be a positive integer' },
    ]);
  }
  return id;
};

export const validateString = (
  value: unknown,
  field: string,
  errors: FieldError[],
  options: { min?: number; max?: number; trim?: boolean; email?: boolean; lowercase?: boolean } = {},
): string | undefined => {
  const { min = 1, max = 255, trim = true, email = false, lowercase = false } = options;

  if (value === undefined || value === null) {
    errors.push({ field, message: 'Required' });
    return undefined;
  }
  if (typeof value !== 'string') {
    errors.push({ field, message: 'Must be a string' });
    return undefined;
  }

  let normalized = trim ? value.trim() : value;
  if (lowercase) {
    normalized = normalized.toLowerCase();
  }

  if (normalized.length === 0) {
    errors.push({ field, message: 'Must not be empty' });
    return undefined;
  }
  if (normalized.length < min) {
    errors.push({ field, message: `Must be at least ${min} characters` });
    return undefined;
  }
  if (normalized.length > max) {
    errors.push({ field, message: `Must be at most ${max} characters` });
    return undefined;
  }
  if (email && !EMAIL_REGEX.test(normalized)) {
    errors.push({ field, message: 'Must be a valid email address' });
    return undefined;
  }

  return normalized;
};

export const validatePositiveInt = (
  value: unknown,
  field: string,
  errors: FieldError[],
): number | undefined => {
  if (value === undefined || value === null) {
    errors.push({ field, message: 'Required' });
    return undefined;
  }
  if (typeof value !== 'number' || Number.isNaN(value)) {
    errors.push({ field, message: 'Must be a number' });
    return undefined;
  }
  if (!Number.isInteger(value)) {
    errors.push({ field, message: 'Must be an integer' });
    return undefined;
  }
  if (value < 1) {
    errors.push({ field, message: 'Must be at least 1' });
    return undefined;
  }
  if (value > INT_MAX) {
    errors.push({ field, message: `Must be at most ${INT_MAX}` });
    return undefined;
  }
  return value;
};

export const validatePrice = (
  value: unknown,
  field: string,
  errors: FieldError[],
): number | undefined => {
  if (value === undefined || value === null) {
    errors.push({ field, message: 'Required' });
    return undefined;
  }
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    errors.push({ field, message: 'Must be a valid number' });
    return undefined;
  }
  if (value < 0) {
    errors.push({ field, message: 'Must be 0 or greater' });
    return undefined;
  }
  if (value > 99999999.99) {
    errors.push({ field, message: 'Must be at most 99999999.99' });
    return undefined;
  }
  return value;
};

export const validateIsoDate = (
  value: unknown,
  field: string,
  errors: FieldError[],
): string | undefined => {
  if (value === undefined || value === null) {
    errors.push({ field, message: 'Required' });
    return undefined;
  }
  if (typeof value !== 'string') {
    errors.push({ field, message: 'Must be a date string' });
    return undefined;
  }

  const trimmed = value.trim();
  const parsed = new Date(trimmed);
  const year = parsed.getUTCFullYear();
  if (!trimmed || Number.isNaN(parsed.getTime()) || year < 1970 || year > 9999) {
    errors.push({
      field,
      message: 'Must be a valid date (ISO 8601, e.g. 2026-12-10T10:00:00.000Z)',
    });
    return undefined;
  }

  return parsed.toISOString();
};

export const throwIfErrors = (errors: FieldError[]): void => {
  if (errors.length > 0) {
    throw new AppError(400, 'Validation Error', errors);
  }
};
