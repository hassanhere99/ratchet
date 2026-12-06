Add `applyDiscount(invoiceId, percent)`: applies a percentage discount to a draft invoice and returns it.
`percent` is a whole number from 1 to 100. Record `discountCents` (rounded to the nearest cent) and set `totalCents` to the subtotal minus the discount.
Non-draft invoices fail with `INVALID_STATE`.
