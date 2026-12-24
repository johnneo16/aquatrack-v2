// Dates on the site are plain 'YYYY-MM-DD' text, worked in UTC, so the server
// and every browser agree on them.
const at = (date: string) => new Date(`${date}T00:00:00Z`);
const text = (date: Date) => date.toISOString().slice(0, 10);

export function addDays(date: string, days: number) {
  const d = at(date);
  d.setUTCDate(d.getUTCDate() + days);
  return text(d);
}

// The first day of the month `months` away.
export function monthStart(date: string, months = 0) {
  const d = at(date);
  return text(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, 1)));
}

export const dayOfMonth = (date: string) => at(date).getUTCDate();
export const daysInMonth = (date: string) => dayOfMonth(addDays(monthStart(date, 1), -1));

const show = (date: string, options: Intl.DateTimeFormatOptions) => at(date).toLocaleDateString('en-GB', { ...options, timeZone: 'UTC' });
export const monthName = (date: string) => show(date, { month: 'long' });
export const dayAndMonth = (date: string) => show(date, { day: 'numeric', month: 'long' });

// Today where the server is.
export function localToday(now = new Date()) {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}
