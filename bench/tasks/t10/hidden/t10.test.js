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

test('is exported from the index', () => assert.equal(typeof api.invoiceSummary, 'function'));

test('renders the expected lines', () => {
  const inv = seed({
    open: true,
    lines: [
      { description: 'Widget', quantity: 2, unitPriceCents: 1500 },
      { description: 'Server', quantity: 1, unitPriceCents: 123456 },
    ],
  });
  getInvoice(inv.id).payments.push({ id: 'pay_aaaaaaaa', amountCents: 500, paidAt: NOW });
  const out = api.invoiceSummary(inv.id);
  assert.deepEqual(out.split('\n'), [
    `Invoice ${inv.id} [open]`,
    'Widget x2 @ $15.00 = $30.00',
    'Server x1 @ $1,234.56 = $1,234.56',
    'Total: $1,264.56',
    'Paid: $5.00',
    'Balance: $1,259.56',
  ]);
});

test('small amounts keep two decimals', () => {
  const inv = seed({ lines: [{ description: 'Pen', quantity: 3, unitPriceCents: 5 }] });
  const out = api.invoiceSummary(inv.id);
  assert.match(out, /Pen x3 @ \$0\.05 = \$0\.15/);
  assert.match(out, /Balance: \$0\.15$/);
});

test('unknown invoice throws AppError NOT_FOUND', () => {
  assert.throws(() => api.invoiceSummary('inv_00000000'), is('NOT_FOUND'));
});
