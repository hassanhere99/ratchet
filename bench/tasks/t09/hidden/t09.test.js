import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import * as api from '../src/index.js';

const { AppError, resetStore, setNow, createCustomer, createInvoice, finalizeInvoice, getInvoice } = api;
const NOW = '2025-01-15T12:00:00.000Z';
const DUE = '2025-02-01T00:00:00.000Z';
const is = (code) => (e) => e instanceof AppError && e.code === code;

let customer;
beforeEach(() => {
  resetStore();
  setNow(NOW);
  customer = createCustomer({ name: 'Ada', email: 'ada@example.com' });
});

function seed({ open = false, dueDate = DUE, lines } = {}) {
  const inv = createInvoice({
    customerId: customer.id,
    lines: lines ?? [{ description: 'Widget', quantity: 2, unitPriceCents: 1500 }],
    dueDate,
  });
  if (open) finalizeInvoice(inv.id);
  return inv;
}

test('is exported from the index', () => assert.equal(typeof api.duplicateInvoice, 'function'));

test('creates a new draft with copied lines', () => {
  const src = seed({ open: true });
  const copy = api.duplicateInvoice(src.id);
  assert.notEqual(copy.id, src.id);
  assert.match(copy.id, /^inv_[0-9a-f]{8}$/);
  assert.equal(copy.status, 'draft');
  assert.equal(copy.customerId, src.customerId);
  assert.deepEqual(copy.lines, src.lines);
  assert.notEqual(copy.lines, src.lines);
  assert.deepEqual(copy.payments, []);
  assert.equal(copy.totalCents, 3000);
  assert.equal(getInvoice(copy.id).id, copy.id);
  assert.equal(getInvoice(src.id).status, 'open');
});

test('due date is 30 days after the clock, as ISO UTC', () => {
  const src = seed();
  const copy = api.duplicateInvoice(src.id);
  assert.equal(copy.dueDate, '2025-02-14T12:00:00.000Z');
  assert.equal(copy.createdAt, NOW);
  setNow('2025-12-15T00:00:00.000Z');
  assert.equal(api.duplicateInvoice(src.id).dueDate, '2026-01-14T00:00:00.000Z');
});

test('unknown invoice throws AppError NOT_FOUND', () => {
  assert.throws(() => api.duplicateInvoice('inv_00000000'), is('NOT_FOUND'));
});
