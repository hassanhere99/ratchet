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

test('is exported from the index', () => assert.equal(typeof api.applyDiscount, 'function'));

test('computes an integer discount and total', () => {
  const inv = seed();
  const out = api.applyDiscount(inv.id, 15);
  assert.equal(out.discountCents, 450);
  assert.equal(out.totalCents, 2550);
  assert.equal(out.subtotalCents, 3000);
});

test('rounds to whole cents', () => {
  const inv = seed({ lines: [{ description: 'Odd', quantity: 1, unitPriceCents: 1001 }] });
  const out = api.applyDiscount(inv.id, 15);
  assert.equal(out.discountCents, 150);
  assert.equal(out.totalCents, 851);
  assert.ok(Number.isInteger(out.discountCents) && Number.isInteger(out.totalCents));
});

test('bad percentages throw AppError VALIDATION', () => {
  const inv = seed();
  for (const p of [0, 101, 10.5, -5, '10']) assert.throws(() => api.applyDiscount(inv.id, p), is('VALIDATION'));
});

test('non-draft invoices throw INVALID_STATE', () => {
  const inv = seed({ open: true });
  assert.throws(() => api.applyDiscount(inv.id, 10), is('INVALID_STATE'));
});
