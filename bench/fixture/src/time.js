let frozen = null;

export function now() {
  return frozen ?? new Date().toISOString();
}

export function setNow(isoOrNull) {
  frozen = isoOrNull;
}

export function addDays(iso, n) {
  const d = new Date(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString();
}
