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

test('is exported from the index', () => assert.equal(typeof api.updateCustomerEmail, 'function'));

test('updates email and stamps updatedAt from the clock', () => {
  setNow('2025-04-01T10:00:00.000Z');
  const out = api.updateCustomerEmail(customer.id, 'new@example.com');
  assert.equal(out.email, 'new@example.com');
  assert.equal(out.updatedAt, '2025-04-01T10:00:00.000Z');
  assert.equal(out.createdAt, NOW);
  assert.equal(api.getCustomer(customer.id).email, 'new@example.com');
});

test('invalid emails throw AppError VALIDATION', () => {
  assert.throws(() => api.updateCustomerEmail(customer.id, 'nope'), is('VALIDATION'));
  assert.throws(() => api.updateCustomerEmail(customer.id, 42), is('VALIDATION'));
  assert.throws(() => api.updateCustomerEmail(customer.id, ''), is('VALIDATION'));
  assert.equal(api.getCustomer(customer.id).email, 'ada@example.com');
});

test('unknown customer throws AppError NOT_FOUND', () => {
  assert.throws(() => api.updateCustomerEmail('cus_00000000', 'a@b.c'), is('NOT_FOUND'));
});
