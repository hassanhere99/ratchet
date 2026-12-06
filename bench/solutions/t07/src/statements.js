import { now } from './time.js';
import { invoices } from './store.js';
import { getCustomer } from './customers.js';
import { invoiceBalance } from './balance.js';

export function customerStatement(customerId) {
  getCustomer(customerId);
  const mine = [...invoices.values()].filter((i) => i.customerId === customerId);
  const totalOutstandingCents = mine
    .filter((i) => i.status === 'open')
    .reduce((sum, i) => sum + invoiceBalance(i.id), 0);
  return { customerId, invoices: mine, totalOutstandingCents, generatedAt: now() };
}
