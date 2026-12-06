import { AppError } from './errors.js';
import { now } from './time.js';
import { getInvoice } from './invoices.js';

export function markUncollectible(id) {
  const invoice = getInvoice(id);
  if (invoice.status !== 'open' || !(invoice.dueDate < now())) {
    throw new AppError('INVALID_STATE', 'only overdue open invoices can be marked uncollectible');
  }
  invoice.status = 'uncollectible';
  invoice.markedUncollectibleAt = new Date().toISOString();
  return invoice;
}
