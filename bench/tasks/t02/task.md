Add `recordPayment(invoiceId, amountCents)`: records a payment against an open invoice and returns the updated invoice.
Each payment is `{ id, amountCents, paidAt }` and gets an id with prefix `pay`. When the invoice is fully paid its status becomes `paid`.
Paying more than the remaining balance fails with `PAYMENT_EXCEEDS_BALANCE`. Only open invoices accept payments (`INVALID_STATE` otherwise).
