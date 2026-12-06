import { AppError } from './errors.js';
import { newId } from './id.js';
import { now } from './time.js';
import { customers } from './store.js';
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

export function updateCustomerEmail(id, email) {
  assertString(email, 'email');
  if (!email.includes('@')) throw new AppError('VALIDATION', 'email must contain @');
  const customer = getCustomer(id);
  customer.email = email;
  customer.updatedAt = now();
  return customer;
}
