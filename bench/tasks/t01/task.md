Add `addLineItem(invoiceId, line)`: appends a line `{ description, quantity, unitPriceCents }` to a draft invoice and returns the updated invoice.
The invoice subtotal and total must be recomputed.
Only draft invoices can be edited; anything else is rejected with the domain error code `INVALID_STATE`.
