Add `refundPayment(invoiceId, paymentId, amountCents)`: refunds some or all of a payment on an open or paid invoice and returns the refund.
Refunds are stored on the invoice in a `refunds` array as `{ id, amountCents, refundedAt }` (plus the `paymentId`), with an id prefixed `ref`.
A payment cannot be refunded for more than it is still worth (earlier refunds of it count): `REFUND_EXCEEDS_PAYMENT`. Unknown payments are `NOT_FOUND`.
If a paid invoice has a balance again after the refund, it goes back to `open`.
