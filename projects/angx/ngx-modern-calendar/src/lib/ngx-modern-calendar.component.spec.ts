import { Component, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { NgxModernCalendarComponent } from './ngx-modern-calendar.component';
import type { AvailableDate, AvailableWeekDay, CalendarSelection, DateLike } from './locale';

@Component({
  imports: [NgxModernCalendarComponent],
  template: `
    <modern-calendar
      [language]="language()"
      [firstDayOfWeek]="firstDayOfWeek()"
      [selectedDates]="selectedDates()"
      [datesFilter]="datesFilter()"
      [pastDates]="pastDates()"
      [availableDates]="availableDates()"
      [availableWeekDays]="availableWeekDays()"
      (dateSelected)="selections.push($event)"
      (monthChanged)="months.push($event)"
    />
  `,
})
class Host {
  readonly calendar = viewChild.required(NgxModernCalendarComponent);
  readonly language = signal('en');
  readonly firstDayOfWeek = signal<number | null>(null);
  readonly selectedDates = signal<readonly DateLike[]>([]);
  readonly datesFilter = signal(false);
  readonly pastDates = signal(true);
  readonly availableDates = signal<readonly AvailableDate[]>([]);
  readonly availableWeekDays = signal<readonly AvailableWeekDay[]>([]);
  readonly selections: CalendarSelection[] = [];
  readonly months: Date[] = [];
}

function mount() {
  const fixture = TestBed.createComponent(Host);
  fixture.detectChanges();
  const host = fixture.componentInstance;
  const root = (): HTMLElement => fixture.nativeElement;

  const api = {
    fixture,
    host,
    apply(): void {
      fixture.detectChanges();
    },
    /** Jump to a month without relying on today's date. */
    showMonth(year: number, month: number): void {
      host.calendar().showMonthOf(new Date(year, month, 1));
      fixture.detectChanges();
    },
    header(): string[] {
      return Array.from(root().querySelectorAll('.modern-calendar__week span')).map((span) =>
        (span.textContent ?? '').trim(),
      );
    },
    label(): string {
      return (root().querySelector('.modern-calendar__label')?.textContent ?? '').trim();
    },
    direction(): string | null {
      return root().querySelector('.modern-calendar')?.getAttribute('dir') ?? null;
    },
    blanks(): number {
      return root().querySelectorAll('.modern-calendar__date--blank').length;
    },
    dayButtons(): HTMLButtonElement[] {
      return Array.from(root().querySelectorAll('button.modern-calendar__date'));
    },
    dayNumbers(): number[] {
      return api.dayButtons().map((button) => Number((button.textContent ?? '').trim()));
    },
    cellCount(): number {
      return api.blanks() + api.dayButtons().length;
    },
    day(dayOfMonth: number): HTMLButtonElement {
      const button = api
        .dayButtons()
        .find((candidate) => (candidate.textContent ?? '').trim() === `${dayOfMonth}`);
      if (!button) {
        throw new Error(`day ${dayOfMonth} is not rendered`);
      }
      return button;
    },
    selectedDayNumbers(): number[] {
      return api
        .dayButtons()
        .filter((button) => button.classList.contains('modern-calendar__date--selected'))
        .map((button) => Number((button.textContent ?? '').trim()));
    },
    click(dayOfMonth: number): void {
      api.day(dayOfMonth).click();
      fixture.detectChanges();
    },
  };

  return api;
}

describe('NgxModernCalendarComponent: the month grid', () => {
  it('renders every day of a 31 day month and nothing more', () => {
    const page = mount();
    page.showMonth(2026, 6); // July 2026
    expect(page.dayNumbers()).toEqual(Array.from({ length: 31 }, (_, index) => index + 1));
  });

  it('renders 29 days in a leap February and 28 otherwise', () => {
    const page = mount();
    page.showMonth(2024, 1);
    expect(page.dayNumbers().at(-1)).toBe(29);
    page.showMonth(2026, 1);
    expect(page.dayNumbers().at(-1)).toBe(28);
    page.showMonth(2100, 1); // divisible by 100, not a leap year
    expect(page.dayNumbers().at(-1)).toBe(28);
    page.showMonth(2000, 1); // divisible by 400, a leap year
    expect(page.dayNumbers().at(-1)).toBe(29);
  });

  it('lays out a month that needs six rows', () => {
    const page = mount();
    // 1 March 2026 is a Sunday, so a Monday-first grid needs six blanks plus
    // 31 days: 37 cells, six rows.
    page.showMonth(2026, 2);
    expect(page.blanks()).toBe(6);
    expect(page.cellCount()).toBe(37);
    expect(page.cellCount()).toBeGreaterThan(35);
  });

  it('keeps one cell per calendar day across a daylight-saving boundary', () => {
    const page = mount();
    // Spring forward and fall back both land in these months in most zones
    // that observe DST. Adding 24h per cell drops or repeats a day here; a
    // local-midnight constructor per day does not.
    for (const [year, month, length] of [
      [2026, 2, 31],
      [2026, 9, 31],
      [2026, 3, 30],
      [2026, 10, 30],
    ] as const) {
      page.showMonth(year, month);
      const days = page.dayNumbers();
      expect(days).toEqual(Array.from({ length }, (_, index) => index + 1));
      expect(new Set(days).size).toBe(length);
    }
  });

  it('steps months without skipping one, and across the year boundary', () => {
    const page = mount();
    page.showMonth(2026, 11); // December 2026
    expect(page.label()).toBe('December 2026');
    page.host.calendar().goToNextMonth();
    page.apply();
    expect(page.label()).toBe('January 2027');
    page.host.calendar().goToPreviousMonth();
    page.apply();
    expect(page.label()).toBe('December 2026');

    const emitted = page.host.months.map((date) => [date.getFullYear(), date.getMonth(), date.getDate()]);
    expect(emitted).toEqual([
      [2026, 11, 1],
      [2027, 0, 1],
      [2026, 11, 1],
    ]);
  });

  it('does not overflow out of a 31 day month when stepping back', () => {
    const page = mount();
    page.host.calendar().showMonthOf(new Date(2026, 2, 31)); // 31 March
    page.apply();
    page.host.calendar().goToPreviousMonth();
    page.apply();
    expect(page.label()).toBe('February 2026');
  });
});

describe('NgxModernCalendarComponent: first day of the week', () => {
  it('starts a Monday-first locale on Monday', () => {
    const page = mount();
    page.showMonth(2026, 2); // 1 March 2026 is a Sunday
    expect(page.header()).toEqual(['M', 'T', 'W', 'T', 'F', 'S', 'S']);
    expect(page.blanks()).toBe(6);
  });

  it('starts a Sunday-first locale on Sunday', () => {
    const page = mount();
    page.host.language.set('he');
    page.apply();
    page.showMonth(2026, 2);
    expect(page.blanks()).toBe(0);
    expect(page.direction()).toBe('rtl');
  });

  it('rotates the weekday header when firstDayOfWeek overrides the locale', () => {
    const page = mount();
    page.host.firstDayOfWeek.set(0);
    page.apply();
    page.showMonth(2026, 2);
    // The grid now starts on Sunday, so the header has to as well. Before this
    // was fixed the header still read M T W T F S S over a Sunday-first grid,
    // putting every label above the wrong column.
    expect(page.header()).toEqual(['S', 'M', 'T', 'W', 'T', 'F', 'S']);
    expect(page.blanks()).toBe(0);
    expect(page.day(1).getAttribute('aria-label')).toBeNull();
  });

  it('keeps header and grid in step for every firstDayOfWeek', () => {
    const page = mount();
    for (let weekStart = 0; weekStart < 7; weekStart++) {
      page.host.firstDayOfWeek.set(weekStart);
      page.apply();
      page.showMonth(2026, 2); // 1 March 2026 is a Sunday
      const header = page.header();
      const longNames = Array.from(
        page.fixture.nativeElement.querySelectorAll('.modern-calendar__week span'),
      ).map((span) => (span as HTMLElement).getAttribute('title'));
      expect(header).toHaveLength(7);
      // The column right after the blanks holds 1 March, a Sunday.
      expect(longNames[page.blanks()]).toBe('Sunday');
    }
  });

  it('folds an out-of-range firstDayOfWeek instead of blanking the grid', () => {
    const page = mount();
    page.host.firstDayOfWeek.set(7); // same as 0
    page.apply();
    page.showMonth(2026, 2);
    expect(page.blanks()).toBe(0);
    expect(page.header()[0]).toBe('S');
  });
});

describe('NgxModernCalendarComponent: changing the locale after init', () => {
  it('re-renders the header, the label, the direction and the grid offset', () => {
    const page = mount();
    page.showMonth(2026, 2);
    expect(page.label()).toBe('March 2026');
    expect(page.direction()).toBe('ltr');
    expect(page.blanks()).toBe(6);

    page.host.language.set('fr');
    page.apply();
    expect(page.label()).toBe('mars 2026');
    expect(page.header()).toEqual(['lu', 'ma', 'me', 'je', 've', 'sa', 'di']);
    expect(page.blanks()).toBe(6);

    page.host.language.set('he');
    page.apply();
    expect(page.direction()).toBe('rtl');
    expect(page.label()).toBe('מרץ 2026');
    // Hebrew starts the week on Sunday, so the same month loses its blanks.
    expect(page.blanks()).toBe(0);
    expect(page.dayNumbers()).toHaveLength(31);
  });

  it('falls back to English for an unknown language code', () => {
    const page = mount();
    page.host.language.set('zz');
    page.apply();
    page.showMonth(2026, 2);
    expect(page.label()).toBe('March 2026');
    expect(page.header()[0]).toBe('M');
  });
});

describe('NgxModernCalendarComponent: selectedDates', () => {
  it('marks a Date as selected', () => {
    const page = mount();
    page.host.selectedDates.set([new Date(2026, 2, 14)]);
    page.apply();
    page.showMonth(2026, 2);
    expect(page.selectedDayNumbers()).toEqual([14]);
  });

  it('marks a date given as a string, without throwing', () => {
    const page = mount();
    // A value straight out of JSON or a route parameter. This used to throw
    // `date.getMonth is not a function` and take the whole calendar with it.
    page.host.selectedDates.set(['2026-03-14', '2026-3-15']);
    page.apply();
    page.showMonth(2026, 2);
    expect(page.selectedDayNumbers()).toEqual([14, 15]);
  });

  it('marks a date given as a timestamp, and ignores a time component', () => {
    const page = mount();
    page.host.selectedDates.set([new Date(2026, 2, 14, 23, 45).getTime()]);
    page.apply();
    page.showMonth(2026, 2);
    expect(page.selectedDayNumbers()).toEqual([14]);
  });

  it('ignores a junk value rather than failing to render', () => {
    const page = mount();
    page.host.selectedDates.set(['tomorrow please', new Date(Number.NaN), '2026-03-14']);
    page.apply();
    page.showMonth(2026, 2);
    expect(page.dayNumbers()).toHaveLength(31);
    expect(page.selectedDayNumbers()).toEqual([14]);
  });
});

describe('NgxModernCalendarComponent: selection', () => {
  it('emits the clicked day at local midnight, once', () => {
    const page = mount();
    page.showMonth(2026, 2);
    page.click(14);

    expect(page.host.selections).toHaveLength(1);
    const selection = page.host.selections[0]!;
    expect(selection.date instanceof Date).toBe(true);
    expect([
      selection.date.getFullYear(),
      selection.date.getMonth(),
      selection.date.getDate(),
      selection.date.getHours(),
      selection.date.getMinutes(),
    ]).toEqual([2026, 2, 14, 0, 0]);
    expect(selection.data).toBeUndefined();
  });

  it('carries the payload of the matching availableDates entry', () => {
    const page = mount();
    page.host.datesFilter.set(true);
    // Unpadded on one entry, padded on the other: both should still match.
    page.host.availableDates.set([
      { date: '2026-3-14', slotId: 42 },
      { date: '2026-03-15', slotId: 43 },
    ]);
    page.apply();
    page.showMonth(2026, 2);

    expect(page.day(14).disabled).toBe(false);
    expect(page.day(13).disabled).toBe(true);
    page.click(14);
    page.click(15);
    expect(page.host.selections.map((selection) => selection.data?.['slotId'])).toEqual([42, 43]);
  });

  it('matches an available weekday by index and by the locale name', () => {
    const page = mount();
    page.host.datesFilter.set(true);
    page.host.availableWeekDays.set([{ day: 'Saturday', label: 'weekend' }]);
    page.apply();
    page.showMonth(2026, 2);
    // 7, 14, 21 and 28 March 2026 are Saturdays.
    expect(page.day(7).disabled).toBe(false);
    expect(page.day(8).disabled).toBe(true);

    page.host.availableWeekDays.set([{ day: 0, label: 'sunday' }]);
    page.apply();
    expect(page.day(1).disabled).toBe(false);
    expect(page.day(7).disabled).toBe(true);
  });

  it('still resolves a weekday name when firstDayOfWeek overrides the locale', () => {
    const page = mount();
    page.host.datesFilter.set(true);
    page.host.firstDayOfWeek.set(0);
    page.host.availableWeekDays.set([{ day: 'Saturday' }]);
    page.apply();
    page.showMonth(2026, 2);
    expect(page.day(7).disabled).toBe(false);
    expect(page.day(8).disabled).toBe(true);
  });

  it('emits nothing when a disabled day is clicked', () => {
    const page = mount();
    page.host.datesFilter.set(true);
    page.host.availableDates.set([{ date: '2026-03-14' }]);
    page.apply();
    page.showMonth(2026, 2);
    page.day(13).click();
    page.apply();
    expect(page.host.selections).toHaveLength(0);
  });
});

describe('NgxModernCalendarComponent: the past-dates boundary', () => {
  it('leaves today selectable and only blocks the day before it', () => {
    const page = mount();
    page.host.pastDates.set(false);
    page.apply();

    const today = new Date();
    page.showMonth(today.getFullYear(), today.getMonth());
    // Exactly at the boundary: today itself must stay selectable.
    expect(page.day(today.getDate()).disabled).toBe(false);
    expect(page.day(today.getDate()).classList.contains('modern-calendar__date--today')).toBe(true);

    const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
    if (yesterday.getMonth() === today.getMonth()) {
      expect(page.day(yesterday.getDate()).disabled).toBe(true);
    }
  });

  it('marks exactly one day as today', () => {
    const page = mount();
    const today = new Date();
    page.showMonth(today.getFullYear(), today.getMonth());
    const marked = page
      .dayButtons()
      .filter((button) => button.classList.contains('modern-calendar__date--today'));
    expect(marked).toHaveLength(1);
    expect((marked[0]?.textContent ?? '').trim()).toBe(`${today.getDate()}`);
  });

  it('marks no day as today in another month', () => {
    const page = mount();
    const today = new Date();
    page.showMonth(today.getFullYear() + 1, today.getMonth());
    expect(
      page
        .dayButtons()
        .filter((button) => button.classList.contains('modern-calendar__date--today')),
    ).toHaveLength(0);
  });
});
