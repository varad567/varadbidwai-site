-- which wording someone agreed to, and when; saying yes or no to letters is remembered separately
alter table public.people add column terms_at timestamptz, add column terms_version text, add column offers_ok_at timestamptz, add column stopped_at timestamptz;

create or replace function public.book_call(p jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare r jsonb; who uuid; begin
  if (p->>'birth_date')::date > ((now() at time zone 'Asia/Kolkata')::date - interval '18 years') then return jsonb_build_object('error','young'); end if;
  if coalesce(p->>'terms','') = '' then return jsonb_build_object('error','terms'); end if;
  r := public.book_free(p->>'name', p->>'email', (p->>'starts_at')::timestamptz, p->>'question', (p->>'birth_date')::date, (p->>'birth_time')::time,
    p->>'birth_place', (p->>'lat')::float8, (p->>'lng')::float8, coalesce((p->>'offers')::boolean, false));
  if r ? 'error' then return r; end if;
  update public.bookings set chart = p->'chart' where id = (r->>'id')::uuid returning person_id into who;
  update public.people set terms_at = now(), terms_version = p->>'terms',
    offers_ok_at = case when coalesce((p->>'offers')::boolean, false) then coalesce(offers_ok_at, now()) else offers_ok_at end,
    news_ok_at = case when coalesce((p->>'letters')::boolean, false) then coalesce(news_ok_at, now()) else news_ok_at end where id = who;
  return r;
end $$;

create or replace function public.unsubscribe(p_token uuid) returns boolean language sql set search_path = '' as $$
  with u as (update public.people set news_ok_at = null, offers_ok = false, stopped_at = now() where unsubscribe_token = p_token returning 1) select exists (select 1 from u) $$;

-- the privacy page promises this: two years after the last call, personal details go
create function public.forget_old() returns int language plpgsql set search_path = '' as $$
declare n int; begin
  create temp table old on commit drop as select p.id, p.news_ok_at is not null as letters, exists (select 1 from public.payments y where y.person_id = p.id) as paid
    from public.people p where p.email not like '%@deleted.invalid' and p.created_at < now() - interval '2 years' and not exists (select 1 from public.bookings b where b.person_id = p.id and b.ends_at > now() - interval '2 years');
  update public.people set job = null, relationship = null, siblings = null, about = null where id in (select id from pg_temp.old);
  update public.bookings set question = null, notes = null where person_id in (select id from pg_temp.old);
  delete from public.bookings where person_id in (select id from pg_temp.old where paid and not letters);
  update public.people set name = 'Deleted', email = id || '@deleted.invalid', user_id = null where id in (select id from pg_temp.old where paid and not letters);
  delete from public.people where id in (select id from pg_temp.old where not paid and not letters);
  select count(*) into n from pg_temp.old where not letters; drop table pg_temp.old; return n;
end $$;
revoke all on function public.forget_old() from public, anon, authenticated;
grant execute on function public.forget_old() to service_role;
