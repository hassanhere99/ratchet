import { AppError } from './errors.js';
import { newId } from './id.js';
import { now } from './time.js';
import { customers, invoices } from './store.js';
import { assertString } from './validate.js';

export function createCustomer({ name, email }) {
  assertString(name, 'name');
  assertString(email, 'email');
  const customer = { id: newId('cus'), name, email, createdAt: now() };
  customers.set(customer.id, customer);
  return customer;
}

export function getCustomer(id) {
  const customer = customers.get(id);
  if (!customer) throw new AppError('NOT_FOUND', `customer not found: ${id}`);
  return customer;
}

export function deleteCustomer(id) {
  getCustomer(id);
  const live = [...invoices.values()].some((i) => i.customerId === id && i.status !== 'void');
  if (live) throw new AppError('CUSTOMER_HAS_INVOICES', `customer ${id} still has invoices`);
  customers.delete(id);
}
