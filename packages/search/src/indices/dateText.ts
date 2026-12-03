const datePattern = /^(-?\d{1,4})-(\d{2})-(\d{2})/;

const dayFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

type Day = { year: number; month: number; day: number };

/**
 * When a document is from, as short as its dates allow: "1734" and "1734–1736" for whole years,
 * "11 Feb 1694" for a day, and otherwise both days. The object card writes whole years the same.
 */
export function toPeriodText(start?: string, end?: string): string | undefined {
  const from = toDay(start) ?? toDay(end);
  const to = toDay(end) ?? from;
  if (!from || !to) {
    return undefined;
  }
  const isWholeYears = from.month === 1 && from.day === 1 && to.month === 12 && to.day === 31;
  return isWholeYears ? toRange(String(from.year), String(to.year)) : toRange(toDayText(from), toDayText(to));
}

/**
 * The years in which a record is known, from all its dates: "1684–1725". The dates of a record are
 * the bounds of what is known of it (the earliest start, the latest end), so their days say less
 * than they seem to; the object card has them.
 */
export function toYearsText(dates: readonly string[]): string | undefined {
  const years = dates.flatMap((date) => toDay(date)?.year ?? []);
  return years.length > 0 ? toRange(String(Math.min(...years)), String(Math.max(...years))) : undefined;
}

// Years are joined closely, days with room around the dash
function toRange(from: string, to: string): string {
  if (from === to) {
    return from;
  }
  return from.includes(' ') ? `${from} – ${to}` : `${from}–${to}`;
}

function toDay(date?: string): Day | undefined {
  const [, year, month, day] = datePattern.exec(date ?? '') ?? [];
  return year === undefined ? undefined : { year: Number(year), month: Number(month), day: Number(day) };
}

function toDayText({ year, month, day }: Day): string {
  const date = new Date(Date.UTC(2000, month - 1, day));
  // Not through `Date.UTC`, which reads the years 0–99 as 1900–1999
  date.setUTCFullYear(year);
  return dayFormat.format(date);
}
