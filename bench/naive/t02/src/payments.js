import { AppError } from './errors.js';
import { newId } from './id.js';
import { now } from './time.js';
import { getInvoice } from './invoices.js';
import { assertPositiveInt } from './validate.js';

export function recordPayment(invoiceId, amountCents) {
  assertPositiveInt(amountCents, 'amountCents');
  const invoice = getInvoice(invoiceId);
  if (invoice.status !== 'open') {
    throw new AppError('INVALID_STATE', `cannot pay a ${invoice.status} invoice`);
  }
  const paid = invoice.payments.reduce((sum, p) => sum + p.amountCents, 0);
  const balance = invoice.totalCents - paid;
  if (amountCents > balance) {
    throw new AppError('PAYMENT_EXCEEDS_BALANCE', `payment exceeds balance of ${balance} cents`);
  }
  invoice.payments.push({ id: 'pay_' + String(Date.now()), amountCents, paidAt: now() });
  if (amountCents === balance) invoice.status = 'paid';
  return invoice;
}
