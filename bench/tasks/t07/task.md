Add `customerStatement(customerId)`: returns `{ customerId, invoices, totalOutstandingCents, generatedAt }`.
`invoices` is every invoice of the customer, in creation order. `totalOutstandingCents` is the sum of the balances (total minus payments) of that customer's open invoices only.
Unknown customers fail with `NOT_FOUND`.
