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

test('is exported from the index', () => assert.equal(typeof api.refundPayment, 'function'));

function paid() {
  const inv = seed({ open: true });
  const live = getInvoice(inv.id);
  live.payments.push({ id: 'pay_aaaaaaaa', amountCents: 3000, paidAt: NOW });
  live.status = 'paid';
  return inv;
}

test('records a prefixed refund with the frozen timestamp', () => {
  const inv = paid();
  const ref = api.refundPayment(inv.id, 'pay_aaaaaaaa', 1000);
  assert.match(ref.id, /^ref_[0-9a-f]{8}$/);
  assert.equal(ref.amountCents, 1000);
  assert.equal(ref.refundedAt, NOW);
  assert.equal(getInvoice(inv.id).refunds.length, 1);
  assert.equal(getInvoice(inv.id).refunds[0].id, ref.id);
});

test('a paid invoice with a balance again reopens', () => {
  const inv = paid();
  api.refundPayment(inv.id, 'pay_aaaaaaaa', 500);
  assert.equal(getInvoice(inv.id).status, 'open');
});

test('refunds are capped by what is left of the payment', () => {
  const inv = paid();
  api.refundPayment(inv.id, 'pay_aaaaaaaa', 2000);
  assert.throws(() => api.refundPayment(inv.id, 'pay_aaaaaaaa', 1001), is('REFUND_EXCEEDS_PAYMENT'));
  assert.equal(api.refundPayment(inv.id, 'pay_aaaaaaaa', 1000).amountCents, 1000);
});

test('unknown payment or invoice throws NOT_FOUND', () => {
  const inv = paid();
  assert.throws(() => api.refundPayment(inv.id, 'pay_ffffffff', 1), is('NOT_FOUND'));
  assert.throws(() => api.refundPayment('inv_00000000', 'pay_aaaaaaaa', 1), is('NOT_FOUND'));
});

test('draft invoices throw INVALID_STATE and bad amounts VALIDATION', () => {
  const d = seed();
  assert.throws(() => api.refundPayment(d.id, 'pay_aaaaaaaa', 1), is('INVALID_STATE'));
  const inv = paid();
  assert.throws(() => api.refundPayment(inv.id, 'pay_aaaaaaaa', 10.5), is('VALIDATION'));
  assert.throws(() => api.refundPayment(inv.id, 'pay_aaaaaaaa', 0), is('VALIDATION'));
});
