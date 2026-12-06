import { AppError } from './errors.js';

export function assertString(value, field) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new AppError('VALIDATION', `${field} must be a non-empty string`);
  }
}

export function assertNonNegativeInt(value, field) {
  if (!Number.isInteger(value) || value < 0) {
    throw new AppError('VALIDATION', `${field} must be a non-negative integer`);
  }
}

export function assertPositiveInt(value, field) {
  if (!Number.isInteger(value) || value <= 0) {
    throw new AppError('VALIDATION', `${field} must be a positive integer`);
  }
}

export function assertIsoDate(value, field) {
  const ok = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T.*Z$/.test(value) && !Number.isNaN(Date.parse(value));
  if (!ok) throw new AppError('VALIDATION', `${field} must be an ISO-8601 UTC date`);
}

export function assertOneOf(value, list, field) {
  if (!list.includes(value)) {
    throw new AppError('VALIDATION', `${field} must be one of: ${list.join(', ')}`);
  }
}

export function assertNonEmptyArray(value, field) {
  if (!Array.isArray(value) || value.length === 0) {
    throw new AppError('VALIDATION', `${field} must be a non-empty array`);
  }
}
