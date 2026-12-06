Add `listInvoices({ status, customerId } = {})`: returns the invoices matching the given filters, in creation order. Both filters are optional; no arguments returns everything.
`status` must be one of the known invoice statuses, otherwise the call is rejected as invalid input. A customer with no invoices just yields an empty list.
