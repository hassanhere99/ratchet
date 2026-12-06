import { AppError } from './errors.js';
import { getInvoice } from './invoices.js';
import { assertNonNegativeInt } from './validate.js';

export function applyTax(invoiceId, basisPoints) {
  assertNonNegativeInt(basisPoints, 'basisPoints');
  if (basisPoints > 10000) throw new AppError('VALIDATION', 'basisPoints must be between 0 and 10000');
  const invoice = getInvoice(invoiceId);
  if (invoice.status !== 'draft') {
    throw new AppError('INVALID_STATE', `cannot tax a ${invoice.status} invoice`);
  }
  invoice.taxCents = Math.round((invoice.subtotalCents * basisPoints) / 10000);
  invoice.totalCents = invoice.subtotalCents + invoice.taxCents;
  return invoice;
}
