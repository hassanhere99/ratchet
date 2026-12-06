import { getInvoice } from './invoices.js';

export function invoiceBalance(id) {
  const invoice = getInvoice(id);
  return invoice.totalCents - invoice.payments.reduce((sum, p) => sum + p.amountCents, 0);
}
