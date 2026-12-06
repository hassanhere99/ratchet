import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { AppError, resetStore, setNow, now, createCustomer, getCustomer } from '../src/index.js';

const NOW = '2025-01-15T12:00:00.000Z';

beforeEach(() => {
  resetStore();
  setNow(NOW);
});

test('createCustomer returns a prefixed id and frozen timestamp', () => {
  const c = createCustomer({ name: 'Ada', email: 'ada@example.com' });
  assert.match(c.id, /^cus_[0-9a-f]{8}$/);
  assert.equal(c.createdAt, now());
  assert.equal(c.createdAt, NOW);
});

test('createCustomer rejects bad input with VALIDATION', () => {
  assert.throws(
    () => createCustomer({ name: '', email: 'a@b.c' }),
    (e) => e instanceof AppError && e.code === 'VALIDATION',
  );
});

test('getCustomer throws NOT_FOUND', () => {
  assert.throws(
    () => getCustomer('cus_00000000'),
    (e) => e instanceof AppError && e.code === 'NOT_FOUND',
  );
});
