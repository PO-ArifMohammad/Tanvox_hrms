import { eachDay, isoDate } from '../../../shared/utils/dates';

/**
 * Knows which calendar days are working days for a company: not a weekly off and not a
 * (mandatory) holiday. Used by leave (to count leave days), attendance and payroll.
 */
export class WorkCalendar {
  private readonly holidays: Map<string, string>;

  constructor(private readonly weeklyOffs: number[], holidays: Array<{ date: Date; name: string; optional?: boolean }>) {
    this.holidays = new Map(holidays.filter((h) => !h.optional).map((h) => [isoDate(h.date), h.name]));
  }

  isWeeklyOff(day: Date): boolean {
    return this.weeklyOffs.includes(day.getUTCDay());
  }

  holidayName(day: Date): string | undefined {
    return this.holidays.get(isoDate(day));
  }

  isWorkingDay(day: Date): boolean {
    return !this.isWeeklyOff(day) && !this.holidays.has(isoDate(day));
  }

  workingDays(from: Date, to: Date): Date[] {
    return eachDay(from, to).filter((d) => this.isWorkingDay(d));
  }
}
