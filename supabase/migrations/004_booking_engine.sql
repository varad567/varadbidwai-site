alter table public.emails add column provider_id text;

-- a few tries per visitor, counted by a scrambled address, so one person can't fill the week
create table private.tries (who text not null, what text not null, at timestamptz not null default now());
create index on private.tries (who, what, at);
create function public.allow_try(p_who text, p_what text, p_max int, p_hours int) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  delete from private.tries where at < now() - interval '3 days';
  perform pg_advisory_xact_lock(hashtext(p_who || p_what));
  if (select count(*) from private.tries where who = p_who and what = p_what and at > now() - make_interval(hours => p_hours)) >= p_max then return false; end if;
  insert into private.tries (who, what) values (p_who, p_what); return true;
end $$;

create function public.book_call(p jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare r jsonb; begin
  r := public.book_free(p->>'name', p->>'email', (p->>'starts_at')::timestamptz, p->>'question', (p->>'birth_date')::date, (p->>'birth_time')::time,
    p->>'birth_place', (p->>'lat')::float8, (p->>'lng')::float8, coalesce((p->>'offers')::boolean, false));
  if r ? 'error' then return r; end if;
  update public.bookings set chart = p->'chart' where id = (r->>'id')::uuid;
  if coalesce((p->>'letters')::boolean, false) then
    update public.people set news_ok_at = coalesce(news_ok_at, now()) where id = (select person_id from public.bookings where id = (r->>'id')::uuid);
  end if;
  return r;
end $$;

create function public.booking_view(p_token uuid) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', b.id, 'token', b.manage_token, 'name', p.name, 'email', p.email, 'kind', b.kind, 'status', b.status, 'starts_at', b.starts_at, 'ends_at', b.ends_at, 'question', b.question,
    'birth_date', b.birth_date, 'birth_time', b.birth_time, 'birth_place', b.birth_place, 'chart', b.chart, 'room', b.room, 'unsubscribe', p.unsubscribe_token)
  from public.bookings b join public.people p on p.id = b.person_id where b.manage_token = p_token $$;

create function public.move_booking(p_token uuid, p_starts timestamptz) returns jsonb language plpgsql set search_path = '' as $$
declare b public.bookings; begin
  select * into b from public.bookings where manage_token = p_token for update;
  if b.id is null then return jsonb_build_object('error','unknown'); end if;
  if b.status <> 'confirmed' or b.starts_at <= now() then return jsonb_build_object('error','closed'); end if;
  if b.starts_at = p_starts then return jsonb_build_object('starts_at', b.starts_at, 'same', true); end if;
  if not exists (select 1 from private.open_slots() s where s.starts_at = p_starts) then return jsonb_build_object('error','taken'); end if;
  begin
    update public.bookings set starts_at = p_starts, ends_at = p_starts + (b.ends_at - b.starts_at), room = null where id = b.id;
  exception when exclusion_violation then return jsonb_build_object('error','taken'); end;
  return jsonb_build_object('starts_at', p_starts, 'id', b.id);
end $$;

-- clears the old emails and hands back any the mail service is still holding
create function public.reset_emails(p_booking uuid) returns setof text language plpgsql set search_path = '' as $$
begin
  return query select provider_id from public.emails where booking_id = p_booking and kind = 'reminder' and provider_id is not null;
  delete from public.emails where booking_id = p_booking;
  insert into public.emails (booking_id, kind, due_at) select id, 'confirmed', now() from public.bookings where id = p_booking and status = 'confirmed';
  insert into public.emails (booking_id, kind, due_at) select id, 'reminder', starts_at - interval '1 hour' from public.bookings where id = p_booking and status = 'confirmed' and starts_at > now() + interval '1 hour';
end $$;

-- hands each waiting email out once; a send that died is offered again after ten minutes
alter table public.emails add column taken_at timestamptz;
create function public.take_emails(p_booking uuid default null) returns table (id uuid, kind text, due_at timestamptz, booking jsonb) language plpgsql set search_path = '' as $$
#variable_conflict use_column
begin
  return query with t as (update public.emails e set taken_at = now() from public.bookings b where b.id = e.booking_id and e.sent_at is null
      and (e.taken_at is null or e.taken_at < now() - interval '10 minutes') and (p_booking is null or e.booking_id = p_booking) and b.status = 'confirmed' and b.starts_at > now()
      returning e.id, e.kind, e.due_at, b.manage_token)
    select t.id, t.kind, t.due_at, public.booking_view(t.manage_token) from t;
end $$;
create function public.email_done(p_id uuid, p_provider text, p_error text default null) returns void language sql set search_path = '' as $$
  update public.emails set sent_at = case when p_error is null then now() end, provider_id = p_provider, error = p_error where id = p_id $$;
create function public.gift_done(p_id uuid, p_error text default null) returns void language sql set search_path = '' as $$
  update public.birthday_gifts set sent_at = case when p_error is null then now() end, error = p_error where id = p_id $$;
create function public.gift_view(p_token uuid) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('name', p.name, 'today', g.day = (now() at time zone 'Asia/Kolkata')::date, 'used', g.claimed_at is not null) from public.birthday_gifts g join public.people p on p.id = g.person_id where g.token = p_token $$;
create function public.set_room(p_id uuid, p_room text) returns void language sql set search_path = '' as $$ update public.bookings set room = p_room where id = p_id $$;

-- cancelling also has to reach the reminder already waiting at the mail service
create or replace function public.cancel_booking(p_token uuid) returns boolean language plpgsql set search_path = '' as $$
declare b uuid; begin
  update public.bookings set status = 'cancelled' where manage_token = p_token and status in ('held','confirmed') and starts_at > now() returning id into b;
  return b is not null;
end $$;

do $$ declare f text; begin
  foreach f in array array['allow_try(text,text,int,int)','book_call(jsonb)','booking_view(uuid)','move_booking(uuid,timestamptz)','reset_emails(uuid)','take_emails(uuid)','email_done(uuid,text,text)','gift_done(uuid,text)','gift_view(uuid)','set_room(uuid,text)','cancel_booking(uuid)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated'; execute 'grant execute on function public.' || f || ' to service_role';
  end loop; end $$;
