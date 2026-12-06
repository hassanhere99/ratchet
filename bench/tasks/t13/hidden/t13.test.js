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

test('is exported from the index', () => assert.equal(typeof api.applyTax, 'function'));

test('computes integer tax and total', () => {
  const inv = seed();
  const out = api.applyTax(inv.id, 825);
  assert.equal(out.taxCents, 248);
  assert.equal(out.totalCents, 3248);
  assert.equal(out.subtotalCents, 3000);
  assert.ok(Number.isInteger(out.taxCents) && Number.isInteger(out.totalCents));
});

test('zero tax is allowed', () => {
  const inv = seed();
  assert.equal(api.applyTax(inv.id, 0).totalCents, 3000);
});

test('bad basis points throw AppError VALIDATION', () => {
  const inv = seed();
  for (const bp of [-1, 10001, 8.25, '825']) assert.throws(() => api.applyTax(inv.id, bp), is('VALIDATION'));
});

test('non-draft invoices throw INVALID_STATE', () => {
  const inv = seed({ open: true });
  assert.throws(() => api.applyTax(inv.id, 500), is('INVALID_STATE'));
});
