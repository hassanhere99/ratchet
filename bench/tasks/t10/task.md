Add `invoiceSummary(id)`: returns a plain-text, multi-line summary of an invoice (lines joined with `\n`):
a header `Invoice <id> [<status>]`, one line per item `<description> x<quantity> @ <unit price> = <line total>`, then `Total: <amount>`, `Paid: <amount>` and `Balance: <amount>`.
Show amounts the same way the rest of the app does.
