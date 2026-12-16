-- NULL mantém o plano compartilhado. 'checkout' cobra por ciclo. URL aponta para um plano próprio.
alter table public.shops add column monthly_checkout text,
  add constraint monthly_checkout_valid check (monthly_checkout is null or
    (subscription_amount is not null and subscription_amount >= 1 and
     (monthly_checkout = 'checkout' or monthly_checkout ~ '^https://invoice[.]infinitepay[.]io/plans/[A-Za-z0-9_-]+/[A-Za-z0-9_-]+/?$')));

create function public.protect_monthly_checkout() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated','anon') and
    (new.monthly_checkout is distinct from old.monthly_checkout or
     (tg_op = 'UPDATE' and new.subscription_amount is distinct from old.subscription_amount)) then
    raise exception 'Somente o administrador pode alterar a mensalidade.' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger protect_monthly_checkout before insert or update on public.shops
  for each row execute function public.protect_monthly_checkout();
revoke all on function public.protect_monthly_checkout() from public, anon, authenticated;

create table public.monthly_checkout_links (
  shop_id uuid primary key references public.shops(id) on delete cascade,
  amount_cents integer not null check (amount_cents >= 100),
  paid_through date,
  url text not null,
  expires_at timestamptz not null
);
alter table public.monthly_checkout_links enable row level security;
revoke all on public.monthly_checkout_links from public, anon, authenticated;
grant select, insert, update, delete on public.monthly_checkout_links to service_role;
