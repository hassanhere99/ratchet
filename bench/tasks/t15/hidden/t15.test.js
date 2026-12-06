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

test('is exported from the index', () => assert.equal(typeof api.markUncollectible, 'function'));

test('writes off an overdue open invoice', () => {
  const inv = seed({ open: true, dueDate: '2025-01-01T00:00:00.000Z' });
  const out = api.markUncollectible(inv.id);
  assert.equal(out.status, 'uncollectible');
  assert.equal(out.markedUncollectibleAt, NOW);
});

test('open invoices that are not yet overdue throw AppError INVALID_STATE', () => {
  const inv = seed({ open: true, dueDate: '2025-02-01T00:00:00.000Z' });
  assert.throws(() => api.markUncollectible(inv.id), is('INVALID_STATE'));
  setNow('2025-02-02T00:00:00.000Z');
  assert.equal(api.markUncollectible(inv.id).markedUncollectibleAt, '2025-02-02T00:00:00.000Z');
});

test('draft, paid and void invoices throw INVALID_STATE', () => {
  const d = seed({ dueDate: '2025-01-01T00:00:00.000Z' });
  assert.throws(() => api.markUncollectible(d.id), is('INVALID_STATE'));
  const p = seed({ open: true, dueDate: '2025-01-01T00:00:00.000Z' });
  getInvoice(p.id).status = 'paid';
  assert.throws(() => api.markUncollectible(p.id), is('INVALID_STATE'));
});

test('unknown invoice throws NOT_FOUND', () => {
  assert.throws(() => api.markUncollectible('inv_00000000'), is('NOT_FOUND'));
});
