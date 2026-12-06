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

test('is exported from the index', () => assert.equal(typeof api.deleteCustomer, 'function'));

test('deletes a customer without invoices', () => {
  api.deleteCustomer(customer.id);
  assert.throws(() => api.getCustomer(customer.id), is('NOT_FOUND'));
});

test('customers with live invoices throw AppError CUSTOMER_HAS_INVOICES', () => {
  seed();
  assert.throws(() => api.deleteCustomer(customer.id), is('CUSTOMER_HAS_INVOICES'));
  assert.equal(api.getCustomer(customer.id).id, customer.id);
});

test('void invoices do not block deletion', () => {
  const inv = seed();
  getInvoice(inv.id).status = 'void';
  api.deleteCustomer(customer.id);
  assert.throws(() => api.getCustomer(customer.id), is('NOT_FOUND'));
});

test('other customers invoices do not block deletion', () => {
  const other = createCustomer({ name: 'Bob', email: 'bob@example.com' });
  createInvoice({ customerId: other.id, lines: [{ description: 'X', quantity: 1, unitPriceCents: 5 }], dueDate: DUE });
  api.deleteCustomer(customer.id);
});

test('unknown customer throws AppError NOT_FOUND', () => {
  assert.throws(() => api.deleteCustomer('cus_00000000'), is('NOT_FOUND'));
});
