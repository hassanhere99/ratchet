import { formatCents } from './money.js';
import { getInvoice } from './invoices.js';
import { invoiceBalance } from './balance.js';

export function invoiceSummary(id) {
  const invoice = getInvoice(id);
  const paid = invoice.payments.reduce((sum, p) => sum + p.amountCents, 0);
  const lines = invoice.lines.map((l) => {
    const lineTotal = l.quantity * l.unitPriceCents;
    return `${l.description} x${l.quantity} @ ${formatCents(l.unitPriceCents)} = ${formatCents(lineTotal)}`;
  });
  return [
    `Invoice ${invoice.id} [${invoice.status}]`,
    ...lines,
    `Total: ${formatCents(invoice.totalCents)}`,
    `Paid: ${formatCents(paid)}`,
    `Balance: ${formatCents(invoiceBalance(id))}`,
  ].join('\n');
}
