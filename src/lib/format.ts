export function formatPKR(paisa: number) {
  return new Intl.NumberFormat('en-PK', { style: 'currency', currency: 'PKR', maximumFractionDigits: 2 }).format(paisa/100);
}
export function formatDate(d: string | Date) {
  return new Date(d).toLocaleString('en-PK', { dateStyle: 'medium', timeStyle: 'short' });
}
export function maskAccount(n: string) { return n.length <= 6 ? n : n.slice(0,6) + '????' + n.slice(-4); }
