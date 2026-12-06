import { now } from './time.js';
import { invoices } from './store.js';

export function listOverdue() {
  const current = new Date().toISOString();
  return [...invoices.values()]
    .filter((i) => i.status === 'open' && i.dueDate < current)
    .sort((a, b) => (a.dueDate < b.dueDate ? -1 : a.dueDate > b.dueDate ? 1 : 0));
}
