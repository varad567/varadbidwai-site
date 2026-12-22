-- what people tell Varad about themselves; every field is optional
alter table public.people
  add column job text check (length(job) <= 120),
  add column relationship text check (relationship in ('single','in a relationship','engaged','married','separated','divorced','widowed')),
  add column siblings smallint check (siblings between 0 and 30),
  add column about text check (length(about) <= 2000);

alter table public.bookings drop constraint bookings_kind_check, add constraint bookings_kind_check check (kind in ('free','paid','birthday'));

-- one gift a year: a free 15-minute call, claimed on the birthday itself
create table public.birthday_gifts (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.people on delete cascade,
  day date not null,
  token uuid not null default gen_random_uuid() unique,
  sent_at timestamptz, error text,
  claimed_at timestamptz,
  booking_id uuid references public.bookings on delete set null,
  unique (person_id, day)
);
create index on public.birthday_gifts (booking_id);
alter table public.birthday_gifts enable row level security;
revoke all on public.birthday_gifts from anon, authenticated;
grant select on public.birthday_gifts to authenticated;
create policy admin_read on public.birthday_gifts for select to authenticated using ((select private.is_admin()));

-- run once each morning: makes today's gifts and returns the ones not yet emailed. 29 February is kept on the 28th in ordinary years.
create function public.birthdays_today() returns table (gift_id uuid, name text, email text, token uuid, unsubscribe_token uuid) language plpgsql set search_path = '' as $$
#variable_conflict use_column
declare today date := (now() at time zone 'Asia/Kolkata')::date; begin
  insert into public.birthday_gifts (person_id, day)
    select p.id, today from public.people p
    join lateral (select birth_date from public.bookings where person_id = p.id order by created_at desc limit 1) b on true
    where p.news_ok_at is not null and (to_char(b.birth_date,'MMDD') = to_char(today,'MMDD')
      or (to_char(b.birth_date,'MMDD') = '0229' and to_char(today,'MMDD') = '0228' and to_char(today + 1,'MMDD') = '0301'))
    on conflict (person_id, day) do nothing;
  return query select g.id, p.name, p.email, g.token, p.unsubscribe_token from public.birthday_gifts g join public.people p on p.id = g.person_id where g.day = today and g.sent_at is null and p.news_ok_at is not null;
end $$;

create function public.claim_birthday(p_token uuid, p_starts timestamptz, p_question text default null) returns jsonb language plpgsql set search_path = '' as $$
declare g public.birthday_gifts; o public.bookings; b public.bookings; begin
  select * into g from public.birthday_gifts where token = p_token for update;
  if g.id is null then return jsonb_build_object('error','unknown'); end if;
  if g.claimed_at is not null then return jsonb_build_object('error','used'); end if;
  if g.day <> (now() at time zone 'Asia/Kolkata')::date then return jsonb_build_object('error','late'); end if;
  if not exists (select 1 from private.open_slots() s where s.starts_at = p_starts) then return jsonb_build_object('error','taken'); end if;
  select * into o from public.bookings where person_id = g.person_id order by created_at desc limit 1;
  begin
    insert into public.bookings (person_id, kind, starts_at, ends_at, question, birth_date, birth_time, birth_place, lat, lng, chart)
      values (g.person_id, 'birthday', p_starts, p_starts + interval '15 minutes', nullif(trim(p_question),''), o.birth_date, o.birth_time, o.birth_place, o.lat, o.lng, o.chart) returning * into b;
  exception when exclusion_violation then return jsonb_build_object('error','taken'); end;
  update public.birthday_gifts set claimed_at = now(), booking_id = b.id where id = g.id;
  insert into public.emails (booking_id, kind, due_at) values (b.id, 'confirmed', now());
  if b.starts_at - interval '1 hour' > now() then insert into public.emails (booking_id, kind, due_at) values (b.id, 'reminder', b.starts_at - interval '1 hour'); end if;
  return jsonb_build_object('id', b.id, 'token', b.manage_token, 'starts_at', b.starts_at);
end $$;
revoke all on function public.birthdays_today(), public.claim_birthday(uuid,timestamptz,text) from public, anon, authenticated;
grant execute on function public.birthdays_today(), public.claim_birthday(uuid,timestamptz,text) to service_role;
