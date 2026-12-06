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

test('is exported from the index', () => assert.equal(typeof api.listInvoices, 'function'));

test('no arguments returns everything in creation order', () => {
  const a = seed();
  const b = seed({ open: true });
  assert.deepEqual(api.listInvoices().map((i) => i.id), [a.id, b.id]);
});

test('filters by status and customer', () => {
  const a = seed();
  const b = seed({ open: true });
  const other = createCustomer({ name: 'Bob', email: 'bob@example.com' });
  const c = createInvoice({ customerId: other.id, lines: [{ description: 'X', quantity: 1, unitPriceCents: 5 }], dueDate: DUE });
  assert.deepEqual(api.listInvoices({ status: 'open' }).map((i) => i.id), [b.id]);
  assert.deepEqual(api.listInvoices({ customerId: customer.id }).map((i) => i.id), [a.id, b.id]);
  assert.deepEqual(api.listInvoices({ customerId: other.id, status: 'draft' }).map((i) => i.id), [c.id]);
  assert.deepEqual(api.listInvoices({ status: 'void' }), []);
  assert.deepEqual(api.listInvoices({ customerId: 'cus_00000000' }), []);
});

test('unknown status throws AppError VALIDATION', () => {
  assert.throws(() => api.listInvoices({ status: 'bogus' }), is('VALIDATION'));
});
