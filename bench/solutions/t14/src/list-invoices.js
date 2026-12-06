import { invoices } from './store.js';
import { STATUSES } from './invoices.js';
import { assertOneOf } from './validate.js';

export function listInvoices({ status, customerId } = {}) {
  if (status !== undefined) assertOneOf(status, STATUSES, 'status');
  return [...invoices.values()].filter(
    (i) => (status === undefined || i.status === status) && (customerId === undefined || i.customerId === customerId),
  );
}
