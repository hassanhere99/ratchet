Add `deleteCustomer(id)`: removes a customer from the store.
A customer that still has any invoice that is not void cannot be deleted: `CUSTOMER_HAS_INVOICES`. Unknown customers are `NOT_FOUND`.
