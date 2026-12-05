import type { CalendarDay, DateLike } from './locale';

const ISO_DATE = /^(\d{4})-(\d{1,2})-(\d{1,2})$/;

/** Stable `YYYY-MM-DD` key in local time. `toISOString` would shift the day. */
function formatDateKey(date: Date): string {
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/**
 * Coerces a `Date`, a timestamp or a date string to local midnight, or null
 * when the value is not a date at all.
 *
 * A `YYYY-MM-DD` string is read as a local calendar day on purpose:
 * `new Date('2026-08-14')` is parsed as UTC midnight by the spec, which lands
 * on 13 August for every consumer west of Greenwich.
 */
export function toLocalDate(value: DateLike | null | undefined): Date | null {
  if (value === null || value === undefined) {
    return null;
  }

  if (typeof value === 'string') {
    const match = ISO_DATE.exec(value.trim());
    if (match) {
      const year = Number(match[1]);
      const month = Number(match[2]) - 1;
      const day = Number(match[3]);
      const date = new Date(year, month, day);
      // Rejects impossible days such as `2026-02-30`, which the `Date`
      // constructor would silently roll forward into March.
      return date.getMonth() === month && date.getDate() === day ? date : null;
    }
  }

  if (value instanceof Date || typeof value === 'string' || typeof value === 'number') {
    const parsed = value instanceof Date ? value : new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : startOfDay(parsed);
  }

  return null;
}

/**
 * Stable `YYYY-MM-DD` key in local time, for a `Date`, a timestamp or a date
 * string. Empty string when the value is not a date, which never matches a
 * real day in the grid.
 */
export function toDateKey(value: DateLike | null | undefined): string {
  const date = toLocalDate(value);
  return date === null ? '' : formatDateKey(date);
}

/** Midnight on the first of `date`'s month. */
export function startOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

/** Midnight on the same day, dropping any time component. */
export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/**
 * Shifts by whole months without the end-of-month overflow that
 * `setMonth` has (31 March minus one month would otherwise land in March).
 */
export function addMonths(date: Date, months: number): Date {
  return new Date(date.getFullYear(), date.getMonth() + months, 1);
}

export function daysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate();
}

/** Folds any integer into the 0-6 range `Date.prototype.getDay` uses. */
export function normalizeWeekday(day: number): number {
  if (!Number.isFinite(day)) {
    return 0;
  }
  return ((Math.trunc(day) % 7) + 7) % 7;
}

/**
 * Number of blank cells before the first of the month, given the weekday the
 * grid starts on. Always 0-6.
 */
export function leadingBlankCount(firstOfMonth: Date, firstDayOfWeek: number): number {
  return (firstOfMonth.getDay() - normalizeWeekday(firstDayOfWeek) + 7) % 7;
}

/**
 * Orders a locale's weekdays for the header row.
 *
 * `days` is ordered by `priority`, and that ordering is anchored to the
 * locale's own `firstDayOfWeek`. When a caller overrides the first column the
 * list has to rotate with it, or every header label sits above the wrong
 * column of dates.
 */
export function orderWeekdays(
  days: readonly CalendarDay[],
  localeFirstDayOfWeek: number,
  firstDayOfWeek: number,
): readonly CalendarDay[] {
  const sorted = [...days].sort((a, b) => a.priority - b.priority);
  if (sorted.length === 0) {
    return sorted;
  }
  const shift =
    (((normalizeWeekday(firstDayOfWeek) - normalizeWeekday(localeFirstDayOfWeek)) % sorted.length) +
      sorted.length) %
    sorted.length;
  return shift === 0 ? sorted : [...sorted.slice(shift), ...sorted.slice(0, shift)];
}
