import { describe, expect, it } from 'vitest';
import {
  addMonths,
  daysInMonth,
  leadingBlankCount,
  normalizeWeekday,
  orderWeekdays,
  toDateKey,
  toLocalDate,
} from './date-utils';
import { engLocale } from './english';
import { heLocale } from './hebrew';

describe('toDateKey', () => {
  it('formats in local time with padding', () => {
    expect(toDateKey(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(toDateKey(new Date(2026, 11, 31))).toBe('2026-12-31');
  });

  it('does not shift the day near midnight the way toISOString would', () => {
    const justAfterMidnight = new Date(2026, 2, 1, 0, 30);
    expect(toDateKey(justAfterMidnight)).toBe('2026-03-01');
  });
});

describe('addMonths', () => {
  it('crosses year boundaries', () => {
    expect(toDateKey(addMonths(new Date(2026, 0, 1), -1))).toBe('2025-12-01');
    expect(toDateKey(addMonths(new Date(2026, 11, 1), 1))).toBe('2027-01-01');
  });

  it('does not overflow from a 31 day month into the wrong month', () => {
    // `new Date(2026, 2, 31).setMonth(1)` lands in March, not February.
    expect(toDateKey(addMonths(new Date(2026, 2, 31), -1))).toBe('2026-02-01');
  });
});

describe('daysInMonth', () => {
  it('handles leap years', () => {
    expect(daysInMonth(2024, 1)).toBe(29);
    expect(daysInMonth(2026, 1)).toBe(28);
  });

  it('handles 30 and 31 day months', () => {
    expect(daysInMonth(2026, 3)).toBe(30);
    expect(daysInMonth(2026, 6)).toBe(31);
  });
});

describe('leadingBlankCount', () => {
  // 1 March 2026 is a Sunday.
  const march2026 = new Date(2026, 2, 1);

  it('puts a Sunday first in a Sunday-start locale', () => {
    expect(leadingBlankCount(march2026, 0)).toBe(0);
  });

  it('offsets a Sunday by six in a Monday-start locale', () => {
    // The previous implementation used `getDay() * 14.28%` regardless of the
    // locale, which shifted every Monday-first month by one column.
    expect(leadingBlankCount(march2026, 1)).toBe(6);
  });

  it('stays within a single week for every weekday', () => {
    for (let day = 1; day <= 31; day++) {
      for (let weekStart = 0; weekStart < 7; weekStart++) {
        const blanks = leadingBlankCount(new Date(2026, 0, day), weekStart);
        expect(blanks).toBeGreaterThanOrEqual(0);
        expect(blanks).toBeLessThanOrEqual(6);
      }
    }
  });
});

describe('toLocalDate', () => {
  it('reads a YYYY-MM-DD string as a local day, not UTC midnight', () => {
    // `new Date('2026-08-14')` is UTC midnight, which is 13 August for every
    // consumer west of Greenwich.
    const parsed = toLocalDate('2026-08-14');
    expect(parsed).not.toBeNull();
    expect(parsed?.getFullYear()).toBe(2026);
    expect(parsed?.getMonth()).toBe(7);
    expect(parsed?.getDate()).toBe(14);
    expect(parsed?.getHours()).toBe(0);
  });

  it('accepts unpadded strings, timestamps and Dates', () => {
    expect(toDateKey('2026-8-4')).toBe('2026-08-04');
    expect(toDateKey(new Date(2026, 7, 4, 23, 59).getTime())).toBe('2026-08-04');
    expect(toDateKey(new Date(2026, 7, 4, 23, 59))).toBe('2026-08-04');
  });

  it('rejects rather than rolls forward an impossible day', () => {
    // `new Date(2026, 1, 30)` would silently become 2 March.
    expect(toLocalDate('2026-02-30')).toBeNull();
    expect(toLocalDate('2026-02-29')).toBeNull();
    expect(toDateKey('2024-02-29')).toBe('2024-02-29');
  });

  it('returns null for values that are not dates at all', () => {
    expect(toLocalDate(null)).toBeNull();
    expect(toLocalDate(undefined)).toBeNull();
    expect(toLocalDate('not a date')).toBeNull();
    expect(toLocalDate(new Date(Number.NaN))).toBeNull();
    expect(toDateKey('not a date')).toBe('');
  });
});

describe('normalizeWeekday', () => {
  it('folds any integer into 0-6', () => {
    expect(normalizeWeekday(0)).toBe(0);
    expect(normalizeWeekday(7)).toBe(0);
    expect(normalizeWeekday(-1)).toBe(6);
    expect(normalizeWeekday(-8)).toBe(6);
    expect(normalizeWeekday(Number.NaN)).toBe(0);
  });
});

describe('orderWeekdays', () => {
  const symbols = (days: readonly { symbol: string }[]) => days.map((day) => day.symbol).join('');

  it('leaves a locale alone when nothing overrides its first column', () => {
    expect(symbols(orderWeekdays(engLocale.days, 1, 1))).toBe('MTWTFSS');
    expect(symbols(orderWeekdays(heLocale.days, 0, 0))).toBe('אבגדהוש');
  });

  it('rotates the header when firstDayOfWeek overrides the locale', () => {
    // A Sunday-start grid over the Monday-first English locale: the header has
    // to rotate with the grid, or every label sits above the wrong column.
    expect(symbols(orderWeekdays(engLocale.days, 1, 0))).toBe('SMTWTFS');
    expect(symbols(orderWeekdays(engLocale.days, 1, 6))).toBe('SSMTWTF');
    // And the other way round: a Monday-start grid over Sunday-first Hebrew.
    expect(symbols(orderWeekdays(heLocale.days, 0, 1))).toBe('בגדהושא');
  });

  it('keeps the rotation in step with leadingBlankCount for every weekStart', () => {
    // 1 March 2026 is a Sunday. Whatever the first column is, the weekday
    // whose label lands in the column after the blanks must be Sunday.
    const firstOfMarch = new Date(2026, 2, 1);
    for (let weekStart = 0; weekStart < 7; weekStart++) {
      const column = leadingBlankCount(firstOfMarch, weekStart);
      const header = orderWeekdays(engLocale.days, 1, weekStart);
      expect(header[column]?.longName).toBe('Sunday');
    }
  });

  it('survives an empty day list', () => {
    expect(orderWeekdays([], 1, 0)).toEqual([]);
  });
});
