import { AppError } from './errors.js';
import { getInvoice } from './invoices.js';
import { assertPositiveInt } from './validate.js';

export function applyDiscount(invoiceId, percent) {
  assertPositiveInt(percent, 'percent');
  if (percent > 100) throw new AppError('VALIDATION', 'percent must be between 1 and 100');
  const invoice = getInvoice(invoiceId);
  if (invoice.status !== 'draft') {
    throw new AppError('INVALID_STATE', `cannot discount a ${invoice.status} invoice`);
  }
  invoice.discountCents = Math.round((invoice.subtotalCents * percent) / 100);
  invoice.totalCents = invoice.subtotalCents - invoice.discountCents;
  return invoice;
}
