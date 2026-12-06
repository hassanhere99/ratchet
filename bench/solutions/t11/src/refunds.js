import { AppError } from './errors.js';
import { newId } from './id.js';
import { now } from './time.js';
import { getInvoice } from './invoices.js';
import { assertPositiveInt } from './validate.js';

export function refundPayment(invoiceId, paymentId, amountCents) {
  assertPositiveInt(amountCents, 'amountCents');
  const invoice = getInvoice(invoiceId);
  if (invoice.status !== 'open' && invoice.status !== 'paid') {
    throw new AppError('INVALID_STATE', `cannot refund a ${invoice.status} invoice`);
  }
  const payment = invoice.payments.find((p) => p.id === paymentId);
  if (!payment) throw new AppError('NOT_FOUND', `payment not found: ${paymentId}`);
  invoice.refunds ??= [];
  const refunded = invoice.refunds
    .filter((r) => r.paymentId === paymentId)
    .reduce((sum, r) => sum + r.amountCents, 0);
  if (amountCents > payment.amountCents - refunded) {
    throw new AppError('REFUND_EXCEEDS_PAYMENT', `refund exceeds remaining ${payment.amountCents - refunded} cents`);
  }
  const refund = { id: newId('ref'), paymentId, amountCents, refundedAt: now() };
  invoice.refunds.push(refund);
  const paid = invoice.payments.reduce((sum, p) => sum + p.amountCents, 0);
  const refundedTotal = invoice.refunds.reduce((sum, r) => sum + r.amountCents, 0);
  if (invoice.status === 'paid' && paid - refundedTotal < invoice.totalCents) invoice.status = 'open';
  return refund;
}
