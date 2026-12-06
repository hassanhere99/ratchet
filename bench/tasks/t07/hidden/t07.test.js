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

test('is exported from the index', () => assert.equal(typeof api.customerStatement, 'function'));

test('summarises the customer invoices and outstanding balance', () => {
  const a = seed({ open: true });
  const b = seed({ open: true, lines: [{ description: 'Other', quantity: 1, unitPriceCents: 999 }] });
  const d = seed();
  getInvoice(a.id).payments.push({ id: 'pay_aaaaaaaa', amountCents: 1000, paidAt: NOW });
  const other = createCustomer({ name: 'Bob', email: 'bob@example.com' });
  createInvoice({ customerId: other.id, lines: [{ description: 'X', quantity: 1, unitPriceCents: 5 }], dueDate: DUE });
  const s = api.customerStatement(customer.id);
  assert.equal(s.customerId, customer.id);
  assert.deepEqual(s.invoices.map((i) => i.id), [a.id, b.id, d.id]);
  assert.equal(s.totalOutstandingCents, 2000 + 999);
  assert.ok(Number.isInteger(s.totalOutstandingCents));
});

test('generatedAt comes from the clock', () => {
  assert.equal(api.customerStatement(customer.id).generatedAt, NOW);
  setNow('2025-06-01T00:00:00.000Z');
  assert.equal(api.customerStatement(customer.id).generatedAt, '2025-06-01T00:00:00.000Z');
});

test('empty customer has zero outstanding', () => {
  assert.equal(api.customerStatement(customer.id).totalOutstandingCents, 0);
});

test('unknown customer throws AppError NOT_FOUND', () => {
  assert.throws(() => api.customerStatement('cus_00000000'), is('NOT_FOUND'));
});
