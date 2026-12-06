import { addDays, now } from './time.js';
import { createInvoice, getInvoice } from './invoices.js';

export function duplicateInvoice(id) {
  const source = getInvoice(id);
  return createInvoice({
    customerId: source.customerId,
    lines: source.lines,
    dueDate: addDays(now(), 30),
  });
}
