Add `voidInvoice(id)`: cancels a draft or open invoice. Status becomes `void` and `voidedAt` is recorded. Returns the invoice.
A paid, already-void or otherwise finished invoice cannot be voided: `INVALID_STATE`.
