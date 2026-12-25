import { CalendarDays, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DateTimeField } from '@/components/ui/date-time-field';
import {
  agendaMaxDay, agendaMinDay, calendarRangeLabel, fullCivilDate, monthCells, stepCalendar, weekCells,
  type CalendarMode,
} from '@/lib/agenda-calendar';

export type CalendarArrival = { id: string; day: string; time: string; model: string; plate?: string; late: boolean };
const weekdays = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
const countLabel = (n: number) => n + (n === 1 ? ' chegada agendada' : ' chegadas agendadas');

interface Props {
  mode: CalendarMode;
  anchor: string;
  today: string;
  arrivals: readonly CalendarArrival[];
  onNavigate: (day: string) => void;
  onSelectDay: (day: string) => void;
  onOpenArrival: (id: string) => void;
  onCreate: (day: string) => void;
}

/** Agenda-specific calendar: points in time, not synthetic service durations. */
export function AgendaCalendar({ mode, anchor, today, arrivals, onNavigate, onSelectDay, onOpenArrival, onCreate }: Props) {
  const byDay = new Map<string, CalendarArrival[]>();
  for (const arrival of arrivals) {
    const items = byDay.get(arrival.day) ?? [];
    items.push(arrival);
    byDay.set(arrival.day, items);
  }
  const cells = mode === 'Mês' ? monthCells(anchor) : mode === 'Semana' ? weekCells(anchor) : [];
  const dailyArrivals = byDay.get(anchor) ?? [];
  const previous = stepCalendar(anchor, mode, -1);
  const next = stepCalendar(anchor, mode, 1);
  const noun = mode === 'Mês' ? 'mês' : mode === 'Semana' ? 'semana' : 'dia';
  const nextLabel = mode === 'Semana' ? 'Próxima semana' : 'Próximo ' + noun;
  const dayLabel = (day: string, items: CalendarArrival[]) => { const delayed = items.filter(item => item.late).length; return fullCivilDate(day) + ' · ' + countLabel(items.length) + (delayed ? ' · ' + delayed + ' em atraso' : ''); };
  return <>
    <div className="agenda-calendar-toolbar">
      <div className="agenda-calendar-navigation">
        <Button variant="outline" size="sm" aria-label={noun.charAt(0).toUpperCase() + noun.slice(1) + ' anterior'} disabled={previous === anchor} onClick={() => onNavigate(previous)}><ChevronLeft aria-hidden /></Button>
        <Button variant="outline" size="sm" onClick={() => onNavigate(today)}>Hoje</Button>
        <Button variant="outline" size="sm" aria-label={nextLabel} disabled={next === anchor} onClick={() => onNavigate(next)}><ChevronRight aria-hidden /></Button>
      </div>
      <strong className="agenda-range" aria-live="polite">{calendarRangeLabel(anchor, mode)}</strong>
      <DateTimeField label="Ir para data" value={anchor} onValueChange={day => { if (day) onNavigate(day); }} min={agendaMinDay} max={agendaMaxDay} />
    </div>
    {mode === 'Dia' ? (
      <div className="agenda-day-summary" role="status">
        <span><CalendarDays aria-hidden />{countLabel(dailyArrivals.length)} neste dia</span>
        {dailyArrivals.some(item => item.late) && <span className="agenda-day-late">{dailyArrivals.filter(item => item.late).length} em atraso</span>}
        <span className="agenda-day-timezone">Horários de Brasília</span>
      </div>
    ) : mode === 'Mês' ? (
      <div className="agenda-month-grid" role="group" aria-label="Calendário mensal">
        {weekdays.map(day => <div className="agenda-weekday-heading" key={day}>{day}</div>)}
        {cells.map((day, i) => {
          if (!day) return <div key={'blank-' + i} className="agenda-month-cell agenda-calendar-blank" aria-hidden />;
          const items = byDay.get(day) ?? [];
          const first = items[0];
          return <button key={day} type="button" className="agenda-month-cell" aria-label={dayLabel(day, items)}
            aria-pressed={day === anchor} data-today={day === today || undefined} onClick={() => onSelectDay(day)}>
            <span className="agenda-cell-head"><span className="agenda-cell-date">{Number(day.slice(8))}</span>
              {items.length > 0 && <span className="agenda-cell-count" data-late={items.some(item => item.late) || undefined}>{items.length}</span>}
            </span>
            {first && <span className="agenda-month-preview"><b>{first.time}</b> <span>{first.model}</span>{items.length > 1 && <small>+{items.length - 1}</small>}</span>}
          </button>;
        })}
      </div>
    ) : (
      <div className="agenda-week-grid" role="group" aria-label="Dias da semana">
        {cells.map((day, i) => {
          if (!day) return <div key={'blank-' + i} className="agenda-week-column agenda-calendar-blank" aria-hidden />;
          const items = byDay.get(day) ?? [];
          return <div className="agenda-week-column" key={day} data-today={day === today || undefined} data-selected={day === anchor || undefined}>
            <button type="button" className="agenda-week-date" aria-label={dayLabel(day, items)} aria-pressed={day === anchor} onClick={() => onSelectDay(day)}>
              <span className="agenda-cell-weekday">{weekdays[i]}</span>
              <span className="agenda-cell-date">{Number(day.slice(8))}</span>
              {items.length > 0 && <span className="agenda-cell-count" data-late={items.some(item => item.late) || undefined}>{items.length}</span>}
            </button>
            <div className="agenda-week-arrivals">
              {items.slice(0, 3).map(item => <button type="button" className="agenda-arrival-event" key={item.id} data-late={item.late || undefined}
                aria-label={'Abrir agendamento ' + item.time + ', ' + item.model + (item.plate ? ', ' + item.plate : '') + (item.late ? ' · em atraso' : '')}
                onClick={() => onOpenArrival(item.id)}>
                <span className="agenda-event-time">{item.time}{item.late && <span className="agenda-event-late">Atraso</span>}</span>
                <strong>{item.model}</strong>
                {item.plate && <small>{item.plate}</small>}
              </button>)}
              {items.length > 3 && <button type="button" className="agenda-more-arrivals" onClick={() => onSelectDay(day)}>+{items.length - 3} chegadas</button>}
              {items.length === 0 && day >= today && <button type="button" className="agenda-slot-add" aria-label={'Agendar chegada em ' + fullCivilDate(day)} onClick={() => onCreate(day)}><Plus aria-hidden /> <span>Agendar</span></button>}
            </div>
          </div>;
        })}
      </div>
    )}
    {mode !== 'Dia' && <div className="agenda-calendar-legend"><span><CalendarDays aria-hidden /> Chegadas agendadas</span><span><i aria-hidden /> Em atraso</span><span>Horários de Brasília</span></div>}
  </>;
}
