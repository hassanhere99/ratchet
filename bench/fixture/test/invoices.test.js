import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  AppError,
  resetStore,
  setNow,
  createCustomer,
  createInvoice,
  getInvoice,
  finalizeInvoice,
} from '../src/index.js';

const NOW = '2025-01-15T12:00:00.000Z';
const DUE = '2025-02-01T00:00:00.000Z';

let customer;
beforeEach(() => {
  resetStore();
  setNow(NOW);
  customer = createCustomer({ name: 'Ada', email: 'ada@example.com' });
});

function draft() {
  return createInvoice({
    customerId: customer.id,
    lines: [{ description: 'Widget', quantity: 2, unitPriceCents: 1500 }],
    dueDate: DUE,
  });
}

test('createInvoice computes integer totals and starts as draft', () => {
  const inv = draft();
  assert.match(inv.id, /^inv_[0-9a-f]{8}$/);
  assert.equal(inv.subtotalCents, 3000);
  assert.equal(inv.totalCents, 3000);
  assert.equal(inv.status, 'draft');
  assert.deepEqual(inv.payments, []);
  assert.equal(inv.createdAt, NOW);
});

test('createInvoice validates input', () => {
  const bad = (patch) => () =>
    createInvoice({
      customerId: customer.id,
      lines: [{ description: 'Widget', quantity: 1, unitPriceCents: 100 }],
      dueDate: DUE,
      ...patch,
    });
  const isValidation = (e) => e instanceof AppError && e.code === 'VALIDATION';
  assert.throws(bad({ lines: [] }), isValidation);
  assert.throws(bad({ lines: [{ description: 'x', quantity: 1, unitPriceCents: 9.99 }] }), isValidation);
  assert.throws(bad({ dueDate: 'tomorrow' }), isValidation);
});

test('createInvoice requires an existing customer', () => {
  assert.throws(
    () =>
      createInvoice({
        customerId: 'cus_00000000',
        lines: [{ description: 'x', quantity: 1, unitPriceCents: 1 }],
        dueDate: DUE,
      }),
    (e) => e instanceof AppError && e.code === 'NOT_FOUND',
  );
});

test('finalizeInvoice moves draft to open once', () => {
  const inv = draft();
  assert.equal(finalizeInvoice(inv.id).status, 'open');
  assert.equal(getInvoice(inv.id).status, 'open');
  assert.throws(
    () => finalizeInvoice(inv.id),
    (e) => e instanceof AppError && e.code === 'INVALID_STATE',
  );
});
