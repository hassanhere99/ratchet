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

test('is exported from the index', () => assert.equal(typeof api.invoiceBalance, 'function'));

test('returns total minus payments in integer cents', () => {
  const inv = seed({ open: true });
  assert.equal(api.invoiceBalance(inv.id), 3000);
  getInvoice(inv.id).payments.push({ id: 'pay_aaaaaaaa', amountCents: 1250, paidAt: NOW });
  getInvoice(inv.id).payments.push({ id: 'pay_bbbbbbbb', amountCents: 750, paidAt: NOW });
  assert.equal(api.invoiceBalance(inv.id), 1000);
  assert.ok(Number.isInteger(api.invoiceBalance(inv.id)));
});

test('respects a changed total', () => {
  const inv = seed();
  getInvoice(inv.id).totalCents = 2550;
  assert.equal(api.invoiceBalance(inv.id), 2550);
});

test('unknown invoice throws AppError NOT_FOUND', () => {
  assert.throws(() => api.invoiceBalance('inv_00000000'), is('NOT_FOUND'));
});
