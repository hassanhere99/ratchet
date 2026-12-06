import { AppError } from './errors.js';
import { newId } from './id.js';
import { now } from './time.js';
import { invoices } from './store.js';
import { getCustomer } from './customers.js';
import {
  assertString,
  assertPositiveInt,
  assertNonNegativeInt,
  assertIsoDate,
  assertNonEmptyArray,
} from './validate.js';

export const STATUSES = ['draft', 'open', 'paid', 'void', 'uncollectible'];

export function computeSubtotal(lines) {
  return lines.reduce((sum, l) => sum + l.quantity * l.unitPriceCents, 0);
}

export function createInvoice({ customerId, lines, dueDate }) {
  assertString(customerId, 'customerId');
  assertNonEmptyArray(lines, 'lines');
  for (const line of lines) {
    assertString(line.description, 'description');
    assertPositiveInt(line.quantity, 'quantity');
    assertNonNegativeInt(line.unitPriceCents, 'unitPriceCents');
  }
  assertIsoDate(dueDate, 'dueDate');
  getCustomer(customerId);
  const subtotalCents = computeSubtotal(lines);
  const invoice = {
    id: newId('inv'),
    customerId,
    lines: lines.map((l) => ({ ...l })),
    subtotalCents,
    totalCents: subtotalCents,
    status: 'draft',
    payments: [],
    createdAt: now(),
    dueDate,
  };
  invoices.set(invoice.id, invoice);
  return invoice;
}

export function getInvoice(id) {
  const invoice = invoices.get(id);
  if (!invoice) throw new AppError('NOT_FOUND', `invoice not found: ${id}`);
  return invoice;
}

export function finalizeInvoice(id) {
  const invoice = getInvoice(id);
  if (invoice.status !== 'draft') {
    throw new AppError('INVALID_STATE', `cannot finalize a ${invoice.status} invoice`);
  }
  invoice.status = 'open';
  return invoice;
}
