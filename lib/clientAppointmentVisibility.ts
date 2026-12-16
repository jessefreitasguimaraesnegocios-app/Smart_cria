import type { Appointment } from '../types';
import { getBrazilDateStringISO } from './brazilCalendarDate';

type Slot = Pick<Appointment, 'date' | 'time' | 'status' | 'cancelledAt'>;
const HOUR = 3_600_000;
const start = (a: Slot) => Date.parse(`${a.date}T${a.time}-03:00`);

export function missedAppointment(a: Slot, now = Date.now()) {
  return (a.status === 'PAID' || a.status === 'PENDING') && now >= start(a);
}

export function isClientListVisibleAppointment(a: Slot, now = Date.now()) {
  if (a.status === 'CANCELLED') return !!a.cancelledAt && now < Date.parse(a.cancelledAt) + 2 * HOUR;
  if (a.status === 'COMPLETED') return a.date >= getBrazilDateStringISO(new Date(now));
  return now < start(a) + 24 * HOUR;
}

// Filtrar antes de paginar, inclusive no limite de ontem no horário de Brasília.
export function appointmentsClientVisibleOrFilter(now = Date.now()) {
  const today = getBrazilDateStringISO(new Date(now));
  const yesterday = new Date(now - 27 * HOUR).toISOString();
  const date = yesterday.slice(0, 10);
  const time = yesterday.slice(11, 23);
  const cutoff = new Date(now - 2 * HOUR).toISOString();
  return [
    `and(status.eq.COMPLETED,date.gte.${today})`,
    `and(status.eq.CANCELLED,cancelled_at.gt.${cutoff})`,
    `and(status.in.(PENDING,PAID),or(date.gt.${date},and(date.eq.${date},time.gt.${time})))`,
  ].join(',');
}
