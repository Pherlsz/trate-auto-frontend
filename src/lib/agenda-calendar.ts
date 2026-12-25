import { parseDate } from '@internationalized/date';

export const agendaMinDay = '1900-01-01';
export const agendaMaxDay = '9999-12-31';
export type CalendarMode = 'Dia' | 'Semana' | 'Mês';

export const civilDate = (day: string) => new Date(day + 'T12:00:00Z');
const clampDay = (day: string) => day < agendaMinDay ? agendaMinDay : day > agendaMaxDay ? agendaMaxDay : day;
const mondayOffset = (day: string) => (civilDate(day).getUTCDay() + 6) % 7;

export function stepCalendar(day: string, mode: CalendarMode, direction: -1 | 1) {
  const date = parseDate(day);
  return clampDay(date.add(mode === 'Mês'
    ? { months: direction }
    : { days: (mode === 'Semana' ? 7 : 1) * direction }).toString());
}

/** Seven Monday-first cells; out-of-range days at the calendar boundary are blank. */
export function weekCells(day: string): (string | null)[] {
  const first = parseDate(day).subtract({ days: mondayOffset(day) });
  let previous = '';
  return Array.from({ length: 7 }, (_, i) => {
    const value = first.add({ days: i }).toString();
    if (value < agendaMinDay || value > agendaMaxDay || value === previous) return null;
    previous = value;
    return value;
  });
}

/** Month grid contains true civil dates only, not inferred appointment durations. */
export function monthCells(day: string): (string | null)[] {
  const first = parseDate(day).set({ day: 1 });
  const leading = mondayOffset(first.toString());
  const length = first.calendar.getDaysInMonth(first);
  return Array.from({ length: Math.ceil((leading + length) / 7) * 7 }, (_, index) => {
    const offset = index - leading;
    return offset >= 0 && offset < length ? first.add({ days: offset }).toString() : null;
  });
}

const weekday = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const monthDate = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const monthName = new Intl.DateTimeFormat('pt-BR', { month: 'long', timeZone: 'UTC' });
const shortMonth = new Intl.DateTimeFormat('pt-BR', { month: 'short', timeZone: 'UTC' });
export const fullCivilDate = (day: string) => weekday.format(civilDate(day));

export function calendarRangeLabel(day: string, mode: CalendarMode) {
  if (mode === 'Dia') return fullCivilDate(day);
  if (mode === 'Mês') { const label = monthDate.format(civilDate(day)); return label.charAt(0).toUpperCase() + label.slice(1); }
  const dates = weekCells(day).filter((value): value is string => value !== null);
  const start = dates[0], end = dates.at(-1)!;
  if (start.slice(0, 7) === end.slice(0, 7)) {
    return start.slice(8) + '–' + end.slice(8) + ' de ' + monthName.format(civilDate(end)) + ' de ' + end.slice(0, 4);
  }
  const firstYear = start.slice(0, 4) !== end.slice(0, 4) ? ' ' + start.slice(0, 4) : '';
  return start.slice(8) + ' ' + shortMonth.format(civilDate(start)) + firstYear + ' – ' +
    end.slice(8) + ' ' + shortMonth.format(civilDate(end)) + ' de ' + end.slice(0, 4);
}
