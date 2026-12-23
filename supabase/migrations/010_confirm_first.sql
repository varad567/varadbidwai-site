-- A typed email proves nothing. A booking is only held until the person taps the link sent to that address;
-- names, letters and permissions count from that tap, never before it.
alter table public.bookings add column name text, add column held_until timestamptz, add column confirm_token uuid default gen_random_uuid(), add column wants jsonb;
create unique index on public.bookings (confirm_token);

create function private.release_held() returns void language plpgsql security definer set search_path = '' as $$ begin
  delete from public.bookings where status = 'held' and held_until < now();
  delete from public.people p where p.created_at < now() - interval '1 hour' and p.user_id is null and not exists (select 1 from public.bookings b where b.person_id = p.id) and not exists (select 1 from public.payments y where y.person_id = p.id);
end $$;
revoke all on function private.release_held() from public, anon, authenticated; grant execute on function private.release_held() to service_role;

create or replace function private.open_slots() returns table (starts_at timestamptz) language sql stable security definer set search_path = '' as $$
  select s.at from public.settings c
  cross join generate_series(0, c.days_ahead) d
  cross join unnest(c.free_times) t
  cross join lateral (select (((now() at time zone 'Asia/Kolkata')::date + d) + t) at time zone 'Asia/Kolkata' as at) s
  where s.at > now() + make_interval(mins => c.notice_minutes)
    and not exists (select 1 from public.days_off o where o.day = (s.at at time zone 'Asia/Kolkata')::date)
    and not exists (select 1 from public.bookings b where (b.status in ('confirmed','done') or (b.status = 'held' and b.held_until > now()))
      and tstzrange(b.starts_at, b.ends_at) && tstzrange(s.at, s.at + interval '15 minutes'))
  order by 1 $$;
create or replace function public.open_slots() returns table (starts_at timestamptz) language plpgsql volatile set search_path = '' as
$$ begin perform private.release_held(); return query select * from private.open_slots(); end $$;

create or replace function public.booking_view(p_token uuid) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', b.id, 'token', b.manage_token, 'name', coalesce(b.name, p.name), 'email', p.email, 'kind', b.kind, 'status', b.status, 'starts_at', b.starts_at, 'ends_at', b.ends_at, 'question', b.question,
    'birth_date', b.birth_date, 'birth_time', b.birth_time, 'birth_place', b.birth_place, 'chart', b.chart, 'room', b.room, 'unsubscribe', p.unsubscribe_token)
  from public.bookings b join public.people p on p.id = b.person_id where b.manage_token = p_token $$;

-- answers {confirm} for a new hold, or {existing} when this address already has its free call; the site says the same thing for both
create or replace function public.book_call(p jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare who uuid; b public.bookings; at timestamptz := (p->>'starts_at')::timestamptz; mail text := lower(trim(p->>'email')); begin
  if (p->>'birth_date')::date > ((now() at time zone 'Asia/Kolkata')::date - interval '18 years') then return jsonb_build_object('error','young'); end if;
  if coalesce(p->>'terms','') = '' then return jsonb_build_object('error','terms'); end if;
  if coalesce(p->>'privacy','') = '' then return jsonb_build_object('error','privacy'); end if;
  if (((p->>'birth_date')::date + (p->>'birth_time')::time) at time zone 'Asia/Kolkata') > now() then return jsonb_build_object('error','birth'); end if;
  perform private.release_held();
  insert into public.people (email, name) values (mail, trim(p->>'name')) on conflict (email) do update set email = excluded.email returning id into who;
  delete from public.bookings where person_id = who and status = 'held'; -- changing their mind before confirming
  if not exists (select 1 from private.open_slots() s where s.starts_at = at) then return jsonb_build_object('error','taken'); end if;
  select * into b from public.bookings where person_id = who and kind = 'free' and status in ('confirmed','done') limit 1;
  if b.id is not null then return jsonb_build_object('existing', b.manage_token, 'starts_at', at); end if;
  begin
    insert into public.bookings (person_id, name, status, held_until, starts_at, ends_at, question, birth_date, birth_time, birth_place, lat, lng, chart, wants)
      values (who, trim(p->>'name'), 'held', now() + interval '30 minutes', at, at + interval '15 minutes', nullif(trim(p->>'question'),''), (p->>'birth_date')::date, (p->>'birth_time')::time, p->>'birth_place', (p->>'lat')::float8, (p->>'lng')::float8, p->'chart',
        jsonb_build_object('terms', p->>'terms', 'privacy', p->>'privacy', 'offers', coalesce((p->>'offers')::boolean, false), 'letters', coalesce((p->>'letters')::boolean, false))) returning * into b;
  exception when exclusion_violation or unique_violation then return jsonb_build_object('error','taken'); end;
  return jsonb_build_object('id', b.id, 'confirm', b.confirm_token, 'starts_at', b.starts_at);
end $$;

create function public.confirm_booking(p_confirm uuid) returns jsonb language plpgsql set search_path = '' as $$
declare b public.bookings; begin
  select * into b from public.bookings where confirm_token = p_confirm for update;
  if b.id is null or (b.status = 'held' and b.held_until < now()) then return jsonb_build_object('error','late'); end if;
  if b.status <> 'held' then return jsonb_build_object('id', b.id, 'token', b.manage_token, 'starts_at', b.starts_at, 'already', true); end if;
  update public.bookings set status = 'confirmed', held_until = null, wants = null where id = b.id;
  update public.people set name = b.name, terms_at = now(), terms_version = b.wants->>'terms',
    offers_ok = offers_ok or (b.wants->>'offers')::boolean, offers_ok_at = case when (b.wants->>'offers')::boolean then coalesce(offers_ok_at, now()) else offers_ok_at end,
    news_ok_at = case when (b.wants->>'letters')::boolean then coalesce(news_ok_at, now()) else news_ok_at end where id = b.person_id;
  insert into public.consents (person_id, kind, given, version) select b.person_id, k, true, b.wants->>'privacy' from (values ('details', true), ('offers', (b.wants->>'offers')::boolean), ('letters', (b.wants->>'letters')::boolean)) v(k, yes) where yes;
  insert into public.emails (booking_id, kind, due_at) values (b.id, 'confirmed', now());
  if b.starts_at - interval '1 hour' > now() then insert into public.emails (booking_id, kind, due_at) values (b.id, 'reminder', b.starts_at - interval '1 hour'); end if;
  return jsonb_build_object('id', b.id, 'token', b.manage_token, 'starts_at', b.starts_at);
end $$;
drop function public.book_free(text,text,timestamptz,text,date,time,text,float8,float8,boolean);

-- signing out ends every session, even a copied one
create table private.admin_sessions (hash text primary key, expires_at timestamptz not null);
create function public.admin_session_new(p_hash text, p_days int) returns void language sql security definer set search_path = '' as $$
  delete from private.admin_sessions where expires_at < now(); insert into private.admin_sessions values (p_hash, now() + make_interval(days => p_days)) $$;
create function public.admin_session_ok(p_hash text) returns boolean language sql stable security definer set search_path = '' as $$ select exists (select 1 from private.admin_sessions where hash = p_hash and expires_at > now()) $$;
create function public.admin_sessions_end() returns void language sql security definer set search_path = '' as $$ delete from private.admin_sessions $$;

create or replace function public.admin_forget(p_id uuid) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.people where id = p_id) then return false; end if;
  if now() >= '2027-05-13 00:00+05:30'::timestamptz then
    insert into private.held (person_id, details, until) select p.id, jsonb_build_object('person', to_jsonb(p), 'calls', (select jsonb_agg(to_jsonb(b)) from public.bookings b where b.person_id = p.id), 'agreed', (select jsonb_agg(to_jsonb(c)) from public.consents c where c.person_id = p.id),
      'feedback', (select jsonb_agg(to_jsonb(f)) from public.feedback f where f.person_id = p.id), 'readings', (select jsonb_agg(to_jsonb(r)) from public.readings r join public.bookings b on b.id = r.booking_id where b.person_id = p.id)), now() + interval '1 year' from public.people p where p.id = p_id
      on conflict (person_id) do update set details = jsonb_build_object('earlier', private.held.details, 'later', excluded.details), until = excluded.until;
  end if;
  if exists (select 1 from public.payments where person_id = p_id) then
    delete from public.bookings where person_id = p_id; delete from public.consents where person_id = p_id; delete from private.person_links where person_id = p_id; delete from public.birthday_gifts where person_id = p_id; delete from public.newsletter_sends where person_id = p_id;
    update public.people set name = 'Deleted', email = id || '@deleted.invalid', user_id = null, job = null, relationship = null, siblings = null, about = null, news_ok_at = null, offers_ok = false where id = p_id;
  else delete from public.people where id = p_id; end if;
  return true;
end $$;
-- forgetting after two years leaves no birthday behind either; and nobody unconfirmed lingers
create or replace function public.tidy_privacy() returns void language plpgsql security definer set search_path = '' as $$ begin
  delete from private.access_log where at < now() - interval '1 year'; delete from private.held where until < now(); delete from private.person_links where expires_at < now();
  delete from public.birthday_gifts g using public.people p where p.id = g.person_id and p.email like '%@deleted.invalid'; delete from public.newsletter_sends g using public.people p where p.id = g.person_id and p.email like '%@deleted.invalid';
  perform private.release_held();
end $$;
do $$ declare f text; begin
  foreach f in array array['open_slots()','booking_view(uuid)','book_call(jsonb)','confirm_booking(uuid)','admin_session_new(text,int)','admin_session_ok(text)','admin_sessions_end()','admin_forget(uuid)','tidy_privacy()'] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated'; execute 'grant execute on function public.' || f || ' to service_role';
  end loop; end $$;
