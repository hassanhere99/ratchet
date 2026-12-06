import { AppError } from './errors.js';
import { getInvoice, computeSubtotal } from './invoices.js';
import { assertString, assertPositiveInt, assertNonNegativeInt } from './validate.js';

export function addLineItem(invoiceId, line) {
  const invoice = getInvoice(invoiceId);
  assertString(line?.description, 'description');
  assertPositiveInt(line.quantity, 'quantity');
  assertNonNegativeInt(line.unitPriceCents, 'unitPriceCents');
  if (invoice.status !== 'draft') {
    throw new AppError('INVALID_STATE', `cannot edit a ${invoice.status} invoice`);
  }
  invoice.lines.push({ ...line });
  invoice.subtotalCents = computeSubtotal(invoice.lines);
  invoice.totalCents = invoice.subtotalCents;
  return invoice;
}
