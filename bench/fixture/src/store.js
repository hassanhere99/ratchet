export const customers = new Map();
export const invoices = new Map();

export function resetStore() {
  customers.clear();
  invoices.clear();
}
