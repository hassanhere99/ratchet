Add `applyTax(invoiceId, basisPoints)`: adds tax to a draft invoice and returns it. `basisPoints` is a whole number from 0 to 10000 (825 means 8.25%).
Record `taxCents` (rounded to the nearest cent) and set `totalCents` to subtotal plus tax. Non-draft invoices fail with `INVALID_STATE`.
