import { AppError } from './errors.js';
import { now } from './time.js';
import { getInvoice } from './invoices.js';

export function voidInvoice(id) {
  const invoice = getInvoice(id);
  if (invoice.status !== 'draft' && invoice.status !== 'open') {
    throw new AppError('INVALID_STATE', `cannot void a ${invoice.status} invoice`);
  }
  invoice.status = 'void';
  invoice.voidedAt = new Date().toISOString();
  return invoice;
}
