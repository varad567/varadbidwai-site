create extension if not exists btree_gist with schema extensions;
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated, service_role;

create table public.settings (
  id boolean primary key default true check (id),
  free_times time[] not null default '{18:00,18:30,19:00}',
  days_ahead int not null default 7 check (days_ahead between 1 and 60),
  notice_minutes int not null default 30 check (notice_minutes >= 0),
  pdf_early int not null default 199, pdf_later int not null default 299,
  call_early int not null default 799, call_later int not null default 999,
  early_days int not null default 7
);
insert into public.settings default values;

create table public.days_off (day date primary key, note text);
insert into public.days_off values ('2026-12-25', 'Christmas');

create table public.admins (user_id uuid primary key references auth.users on delete cascade);

create table public.people (
  id uuid primary key default gen_random_uuid(),
  email text not null check (email = lower(email) and email ~ '^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$'),
  name text not null check (length(name) between 1 and 80),
  user_id uuid references auth.users on delete set null,
  offers_ok boolean not null default false,
  created_at timestamptz not null default now(),
  unique (email)
);
create index on public.people (user_id);

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.people on delete cascade,
  kind text not null default 'free' check (kind in ('free','paid')),
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  status text not null default 'confirmed' check (status in ('held','confirmed','done','no_show','cancelled')),
  question text check (length(question) <= 200),
  birth_date date not null check (birth_date >= '1946-01-01'),
  birth_time time not null,
  birth_place text not null check (length(birth_place) <= 120),
  lat double precision not null check (lat between 5 and 38),
  lng double precision not null check (lng between 67 and 98),
  meet_url text,
  notes text,
  manage_token uuid not null default gen_random_uuid() unique,
  created_at timestamptz not null default now(),
  -- two calls can never overlap, whatever the page or server does
  constraint no_overlap exclude using gist (tstzrange(starts_at, ends_at) with &&) where (status in ('held','confirmed','done'))
);
create unique index one_free_call on public.bookings (person_id) where kind = 'free' and status in ('held','confirmed','done');
create index on public.bookings (person_id);

create table public.readings (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.bookings on delete cascade,
  status text not null default 'draft' check (status in ('draft','ready','sent')),
  months jsonb not null default '[]',
  file_path text,
  paid_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.people on delete restrict,
  booking_id uuid references public.bookings on delete set null,
  reading_id uuid references public.readings on delete set null,
  amount_paise int not null check (amount_paise > 0),
  razorpay_order_id text not null unique,
  razorpay_payment_id text unique,
  status text not null default 'created' check (status in ('created','paid','failed','refunded')),
  created_at timestamptz not null default now()
);
create index on public.payments (person_id);
create index on public.payments (booking_id);
create index on public.payments (reading_id);

-- every email is queued here once, so nobody gets the same one twice
create table public.emails (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings on delete cascade,
  kind text not null,
  due_at timestamptz not null,
  sent_at timestamptz,
  error text,
  unique (booking_id, kind)
);
create index on public.emails (due_at) where sent_at is null;

create function private.is_admin() returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.admins where user_id = (select auth.uid())) $$;
grant execute on function private.is_admin() to authenticated;

do $$ declare t text; begin
  foreach t in array array['settings','days_off','admins','people','bookings','readings','payments','emails'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
  -- the admin panel signs in as Varad; everyone else goes through the server
  foreach t in array array['settings','days_off','people','bookings','readings'] loop
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy admin_all on public.%I for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()))', t);
  end loop;
  foreach t in array array['admins','payments','emails'] loop
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy admin_read on public.%I for select to authenticated using ((select private.is_admin()))', t);
  end loop;
end $$;

-- free times for the coming days, in real time zones
create function private.open_slots() returns table (starts_at timestamptz) language sql stable security definer set search_path = '' as $$
  select s.at from public.settings c
  cross join generate_series(0, c.days_ahead) d
  cross join unnest(c.free_times) t
  cross join lateral (select (((now() at time zone 'Asia/Kolkata')::date + d) + t) at time zone 'Asia/Kolkata' as at) s
  where s.at > now() + make_interval(mins => c.notice_minutes)
    and not exists (select 1 from public.days_off o where o.day = (s.at at time zone 'Asia/Kolkata')::date)
    and not exists (select 1 from public.bookings b where b.status in ('held','confirmed','done')
      and tstzrange(b.starts_at, b.ends_at) && tstzrange(s.at, s.at + interval '15 minutes'))
  order by 1 $$;

create function public.open_slots() returns table (starts_at timestamptz) language sql stable set search_path = '' as
$$ select * from private.open_slots() $$;
revoke all on function public.open_slots(), private.open_slots() from public, anon, authenticated;
grant execute on function public.open_slots(), private.open_slots() to service_role;

create function public.book_free(p_name text, p_email text, p_starts timestamptz, p_question text, p_date date, p_time time,
  p_place text, p_lat float8, p_lng float8, p_offers boolean default false)
returns jsonb language plpgsql set search_path = '' as $$
declare who uuid; b public.bookings; begin
  if ((p_date + p_time) at time zone 'Asia/Kolkata') > now() then return jsonb_build_object('error','birth'); end if;
  if not exists (select 1 from private.open_slots() s where s.starts_at = p_starts) then return jsonb_build_object('error','taken'); end if;
  insert into public.people (email, name, offers_ok) values (lower(trim(p_email)), trim(p_name), p_offers)
    on conflict (email) do update set offers_ok = public.people.offers_ok or excluded.offers_ok returning id into who;
  begin
    insert into public.bookings (person_id, starts_at, ends_at, question, birth_date, birth_time, birth_place, lat, lng)
      values (who, p_starts, p_starts + interval '15 minutes', nullif(trim(p_question),''), p_date, p_time, p_place, p_lat, p_lng) returning * into b;
  exception when exclusion_violation then return jsonb_build_object('error','taken');
    when unique_violation then return jsonb_build_object('error','used'); end;
  insert into public.emails (booking_id, kind, due_at) values (b.id, 'confirmed', now());
  if b.starts_at - interval '1 hour' > now() then insert into public.emails (booking_id, kind, due_at) values (b.id, 'reminder', b.starts_at - interval '1 hour'); end if;
  return jsonb_build_object('id', b.id, 'token', b.manage_token, 'starts_at', b.starts_at);
end $$;

create function public.cancel_booking(p_token uuid) returns boolean language plpgsql set search_path = '' as $$
declare b uuid; begin
  update public.bookings set status = 'cancelled' where manage_token = p_token and status in ('held','confirmed') and starts_at > now() returning id into b;
  if b is null then return false; end if;
  delete from public.emails where booking_id = b and sent_at is null;
  return true;
end $$;

-- the lower price runs from the end of the call, not from the day of booking
create function public.reading_price(p_booking uuid) returns int language sql stable set search_path = '' as $$
  select case when now() < (((b.ends_at at time zone 'Asia/Kolkata')::date + c.early_days + 1)::timestamp at time zone 'Asia/Kolkata') then c.pdf_early else c.pdf_later end
  from public.bookings b cross join public.settings c where b.id = p_booking $$;

revoke all on function public.book_free(text,text,timestamptz,text,date,time,text,float8,float8,boolean), public.cancel_booking(uuid), public.reading_price(uuid) from public, anon, authenticated;
grant execute on function public.book_free(text,text,timestamptz,text,date,time,text,float8,float8,boolean), public.cancel_booking(uuid), public.reading_price(uuid) to service_role;
