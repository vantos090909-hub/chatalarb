const DATE = new Intl.DateTimeFormat('ar-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' });
const MOMENT = new Intl.DateTimeFormat('ar-u-nu-latn', { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });
const CLOCK = new Intl.DateTimeFormat('ar-u-nu-latn', { hour: 'numeric', minute: '2-digit' });

export const dateText = (iso: string) => DATE.format(new Date(iso));
export const momentText = (iso: string) => MOMENT.format(new Date(iso));

/** The time alone when it is today, otherwise with the date. */
export const untilText = (iso: string) =>
  new Date(iso).toDateString() === new Date().toDateString() ? CLOCK.format(new Date(iso)) : momentText(iso);

/** The value of a date field `days` from now, in local time. */
export function dayFromNow(days: number): string {
  const day = new Date();
  day.setDate(day.getDate() + days);
  return toDayValue(day);
}
export function toDayValue(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
/** A period runs to the end of its last day. */
export const endOfDay = (value: string) => new Date(`${value}T23:59:59`).toISOString();
