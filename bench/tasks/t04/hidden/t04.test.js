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

test('is exported from the index', () => assert.equal(typeof api.listOverdue, 'function'));

test('returns only open invoices past due, earliest first', () => {
  const late = seed({ open: true, dueDate: '2025-01-10T00:00:00.000Z' });
  const later = seed({ open: true, dueDate: '2025-01-14T00:00:00.000Z' });
  const earliest = seed({ open: true, dueDate: '2024-12-01T00:00:00.000Z' });
  seed({ open: true, dueDate: '2025-02-01T00:00:00.000Z' });
  seed({ dueDate: '2024-11-01T00:00:00.000Z' });
  const out = api.listOverdue();
  assert.deepEqual(out.map((i) => i.id), [earliest.id, late.id, later.id]);
});

test('uses the injectable clock, not the wall clock', () => {
  const inv = seed({ open: true, dueDate: '2025-02-01T00:00:00.000Z' });
  assert.deepEqual(api.listOverdue(), []);
  setNow('2025-02-02T00:00:00.000Z');
  assert.deepEqual(api.listOverdue().map((i) => i.id), [inv.id]);
  setNow('2025-01-01T00:00:00.000Z');
  assert.deepEqual(api.listOverdue(), []);
});

test('returns invoice records', () => {
  const inv = seed({ open: true, dueDate: '2025-01-01T00:00:00.000Z' });
  const [first] = api.listOverdue();
  assert.match(first.id, /^inv_[0-9a-f]{8}$/);
  assert.equal(first.id, inv.id);
});
