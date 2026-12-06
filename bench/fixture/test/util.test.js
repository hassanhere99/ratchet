import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { AppError, setNow, now, addDays, formatCents, newId, assertOneOf } from '../src/index.js';

beforeEach(() => setNow('2025-01-15T12:00:00.000Z'));

test('formatCents formats integer cents as dollars', () => {
  assert.equal(formatCents(123456), '$1,234.56');
  assert.equal(formatCents(5), '$0.05');
});

test('now follows setNow and addDays works in UTC', () => {
  assert.equal(now(), '2025-01-15T12:00:00.000Z');
  assert.equal(addDays(now(), 30), '2025-02-14T12:00:00.000Z');
});

test('newId uses the given prefix', () => {
  assert.match(newId('abc'), /^abc_[0-9a-f]{8}$/);
});

test('assertOneOf throws VALIDATION', () => {
  assert.throws(
    () => assertOneOf('x', ['a', 'b'], 'letter'),
    (e) => e instanceof AppError && e.code === 'VALIDATION',
  );
});
