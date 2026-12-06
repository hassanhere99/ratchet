Add `duplicateInvoice(id)`: creates a new draft invoice for the same customer with the same lines and returns it.
The copy gets its own id, no payments, and is due 30 days from now. The original is left untouched; any status can be duplicated.
