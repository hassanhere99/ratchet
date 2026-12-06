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

test('is exported from the index', () => assert.equal(typeof api.recordPayment, 'function'));

test('records a payment with a prefixed id and frozen timestamp', () => {
  const inv = seed({ open: true });
  const out = api.recordPayment(inv.id, 1000);
  assert.equal(out.payments.length, 1);
  assert.match(out.payments[0].id, /^pay_[0-9a-f]{8}$/);
  assert.equal(out.payments[0].amountCents, 1000);
  assert.equal(out.payments[0].paidAt, NOW);
  assert.equal(out.status, 'open');
});

test('paidAt follows the clock', () => {
  const inv = seed({ open: true });
  setNow('2025-01-20T08:30:00.000Z');
  assert.equal(api.recordPayment(inv.id, 500).payments[0].paidAt, '2025-01-20T08:30:00.000Z');
});

test('full payment marks the invoice paid', () => {
  const inv = seed({ open: true });
  api.recordPayment(inv.id, 1000);
  assert.equal(api.recordPayment(inv.id, 2000).status, 'paid');
});

test('overpayment throws AppError PAYMENT_EXCEEDS_BALANCE', () => {
  const inv = seed({ open: true });
  assert.throws(() => api.recordPayment(inv.id, 3001), is('PAYMENT_EXCEEDS_BALANCE'));
});

test('draft invoices throw INVALID_STATE', () => {
  const inv = seed();
  assert.throws(() => api.recordPayment(inv.id, 100), is('INVALID_STATE'));
});

test('non-integer or non-positive amounts throw VALIDATION', () => {
  const inv = seed({ open: true });
  assert.throws(() => api.recordPayment(inv.id, 10.5), is('VALIDATION'));
  assert.throws(() => api.recordPayment(inv.id, 0), is('VALIDATION'));
});
