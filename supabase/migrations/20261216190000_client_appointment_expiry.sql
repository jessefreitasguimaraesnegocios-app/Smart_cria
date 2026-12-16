-- Cancelamentos anteriores sem horário conhecido ficam fora da lista do cliente.
alter table public.appointments add column cancelled_at timestamptz;

create function public.stamp_appointment_cancellation()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status is distinct from 'CANCELLED' then
    new.cancelled_at := null;
  elsif tg_op = 'UPDATE' and old.status = 'CANCELLED' then
    new.cancelled_at := old.cancelled_at;
  else
    new.cancelled_at := statement_timestamp();
  end if;
  return new;
end;
$$;

create trigger stamp_appointment_cancellation
before insert or update on public.appointments
for each row execute function public.stamp_appointment_cancellation();

-- O cliente só pode cancelar o próprio horário futuro. Não concede UPDATE geral.
create function public.cancel_client_appointment(p_id uuid)
returns timestamptz language sql security definer set search_path = '' as $$
  update public.appointments
  set status = 'CANCELLED'
  where id = p_id and client_id = auth.uid()
    and status in ('PAID','PENDING')
    and date + time > (statement_timestamp() at time zone 'America/Sao_Paulo')
  returning cancelled_at;
$$;
revoke all on function public.cancel_client_appointment(uuid) from public, anon;
grant execute on function public.cancel_client_appointment(uuid) to authenticated;
