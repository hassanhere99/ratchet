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

test('is exported from the index', () => assert.equal(typeof api.voidInvoice, 'function'));

test('voids draft and open invoices and stamps voidedAt', () => {
  const a = seed();
  const b = seed({ open: true });
  const outA = api.voidInvoice(a.id);
  assert.equal(outA.status, 'void');
  assert.equal(outA.voidedAt, NOW);
  assert.equal(api.voidInvoice(b.id).status, 'void');
});

test('voidedAt follows the clock', () => {
  const a = seed();
  setNow('2025-03-01T00:00:00.000Z');
  assert.equal(api.voidInvoice(a.id).voidedAt, '2025-03-01T00:00:00.000Z');
});

test('paid and already void invoices throw AppError INVALID_STATE', () => {
  const a = seed({ open: true });
  getInvoice(a.id).status = 'paid';
  assert.throws(() => api.voidInvoice(a.id), is('INVALID_STATE'));
  const b = seed();
  api.voidInvoice(b.id);
  assert.throws(() => api.voidInvoice(b.id), is('INVALID_STATE'));
});

test('unknown invoice throws NOT_FOUND', () => {
  assert.throws(() => api.voidInvoice('inv_00000000'), is('NOT_FOUND'));
});
