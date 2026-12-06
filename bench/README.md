# Benchmark

`fixture/` is "invoicer", a tiny invoicing library. Each task in `tasks/tNN/` is a ticket (`task.md`) plus hidden tests (`hidden/*.test.js`) that the agent never sees. The hidden tests check behavior and the codebase's house conventions, which are visible in the code but never written down:

1. `AppError(CODE, msg)` with UPPER_SNAKE codes  2. integer cents  3. ISO UTC dates via `now()`  4. everything exported from `src/index.js`  5. `newId(prefix)` ids  6. `validate.js` helpers for input

| id | split | function | conventions checked |
|---|---|---|---|
| t01 | train | `addLineItem` | AppError codes, validation, integer cents, index export |
| t02 | train | `recordPayment` | `pay_` ids, clock (`paidAt`), AppError codes, validation, index export |
| t03 | train | `voidInvoice` | clock (`voidedAt`), AppError codes, index export |
| t04 | train | `listOverdue` | clock (frozen `now()`), index export |
| t05 | train | `applyDiscount` | integer cents/rounding, validation, AppError codes, index export |
| t06 | train | `invoiceBalance` | integer cents, NOT_FOUND AppError, index export |
| t07 | train | `customerStatement` | clock (`generatedAt`), integer cents, NOT_FOUND AppError, index export |
| t08 | train | `updateCustomerEmail` | validation, clock (`updatedAt`), AppError codes, index export |
| t09 | train | `duplicateInvoice` | `inv_` ids, clock + `addDays`, ISO dates, index export |
| t10 | train | `invoiceSummary` | `formatCents` money formatting, index export |
| t11 | holdout | `refundPayment` | `ref_` ids, clock (`refundedAt`), validation, AppError codes, index export |
| t12 | holdout | `deleteCustomer` | AppError domain code, NOT_FOUND, index export |
| t13 | holdout | `applyTax` | integer cents/rounding, validation, AppError codes, index export |
| t14 | holdout | `listInvoices` | validation of `status`, index export |
| t15 | holdout | `markUncollectible` | clock (`now()` for overdue + timestamp), AppError codes, index export |

`solutions/tNN/` hold reference overlays (full replacement files) that follow every convention. `naive/tNN/` hold functionally correct overlays that break one convention (plain `Error`, `new Date()`, non-prefixed id, float amount, `toFixed` money, missing index export). Neither is ever shown to the agent.

`npm run check-bench` asserts, per task: hidden tests fail on the untouched fixture, pass with the solution, the fixture's visible tests pass before and after the overlay, and every naive overlay fails the hidden tests.

## Tuning difficulty

The baseline (no lessons) first-try pass rate should be about 30-60%. If it is near 100% the conventions are too easy to infer from the code, so make hidden tests check more convention touchpoints or make a task's natural implementation drift further from the house style. If it is near 0% the tasks are unfair, so state more behavior in `task.md` (never the conventions) or loosen tests that assert incidental details. Tune the holdout tasks the same way as train, and re-run `npm run check-bench` after any change.

Hidden tests are never picked up by `npm test`: the root test script only globs `test/*.test.js`, and `bench/` is outside it.
