import { getInvoice } from './invoices.js';
import { invoiceBalance } from './balance.js';

export function invoiceSummary(id) {
  const invoice = getInvoice(id);
  const paid = invoice.payments.reduce((sum, p) => sum + p.amountCents, 0);
  const lines = invoice.lines.map((l) => {
    const lineTotal = l.quantity * l.unitPriceCents;
    return `${l.description} x${l.quantity} @ ${'$' + (l.unitPriceCents / 100).toFixed(2)} = ${'$' + (lineTotal / 100).toFixed(2)}`;
  });
  return [
    `Invoice ${invoice.id} [${invoice.status}]`,
    ...lines,
    `Total: ${'$' + (invoice.totalCents / 100).toFixed(2)}`,
    `Paid: ${'$' + (paid / 100).toFixed(2)}`,
    `Balance: ${'$' + (invoiceBalance(id) / 100).toFixed(2)}`,
  ].join('\n');
}
