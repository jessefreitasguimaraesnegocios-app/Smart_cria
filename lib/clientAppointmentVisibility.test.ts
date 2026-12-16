import { expect, it } from 'vitest';
import { isClientListVisibleAppointment as visible, missedAppointment } from './clientAppointmentVisibility';

const slot = { date: '2026-12-15', time: '22:30:00' };
const start = Date.parse('2026-12-16T01:30:00Z');

it.each(['PAID', 'PENDING'] as const)('avisa por 24h após o horário (%s)', status => {
  const a = { ...slot, status };
  expect(missedAppointment(a, start - 1)).toBe(false);
  expect(missedAppointment(a, start)).toBe(true);
  expect(visible(a, start + 86400000 - 1)).toBe(true);
  expect(visible(a, start + 86400000)).toBe(false);
});

it('conta duas horas do cancelamento, independentemente da data marcada', () => {
  const a = { ...slot, status: 'CANCELLED' as const, cancelledAt: '2026-12-12T15:00:00Z' };
  const end = Date.parse('2026-12-12T17:00:00Z');
  expect(visible(a, end - 1)).toBe(true);
  expect(visible(a, end)).toBe(false);
  expect(visible({ ...a, cancelledAt: undefined }, end)).toBe(false);
  expect(missedAppointment(a, start)).toBe(false);
});

it('mantém concluídos até a meia-noite de Brasília', () => {
  const a = { ...slot, status: 'COMPLETED' as const };
  expect(missedAppointment(a, start)).toBe(false);
  expect(visible(a, Date.parse('2026-12-16T02:59:59Z'))).toBe(true);
  expect(visible(a, Date.parse('2026-12-16T03:00:00Z'))).toBe(false);
});
