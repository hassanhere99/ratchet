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

test('is exported from the index', () => assert.equal(typeof api.addLineItem, 'function'));

test('appends the line and recomputes totals in integer cents', () => {
  const inv = seed();
  const out = api.addLineItem(inv.id, { description: 'Gadget', quantity: 3, unitPriceCents: 250 });
  assert.equal(out.lines.length, 2);
  assert.equal(out.subtotalCents, 3750);
  assert.equal(out.totalCents, 3750);
  assert.ok(Number.isInteger(out.totalCents));
  assert.equal(getInvoice(inv.id).lines.length, 2);
});

test('non-draft invoices throw AppError INVALID_STATE', () => {
  const inv = seed({ open: true });
  assert.throws(() => api.addLineItem(inv.id, { description: 'G', quantity: 1, unitPriceCents: 1 }), is('INVALID_STATE'));
});

test('invalid lines throw AppError VALIDATION', () => {
  const inv = seed();
  assert.throws(() => api.addLineItem(inv.id, { description: 'G', quantity: 1.5, unitPriceCents: 100 }), is('VALIDATION'));
  assert.throws(() => api.addLineItem(inv.id, { description: 'G', quantity: 1, unitPriceCents: 9.99 }), is('VALIDATION'));
  assert.throws(() => api.addLineItem(inv.id, { description: '', quantity: 1, unitPriceCents: 100 }), is('VALIDATION'));
});

test('unknown invoice throws NOT_FOUND', () => {
  assert.throws(() => api.addLineItem('inv_00000000', { description: 'G', quantity: 1, unitPriceCents: 1 }), is('NOT_FOUND'));
});
