-- Varad's own panel. Every function here is for the server only; the server checks who is signed in.
create table private.admin_links (hash text primary key, expires_at timestamptz not null, used_at timestamptz);

create function public.admin_link_new(p_hash text) returns void language sql security definer set search_path = '' as $$
  delete from private.admin_links where expires_at < now() - interval '1 day';
  insert into private.admin_links (hash, expires_at) values (p_hash, now() + interval '15 minutes') $$;
create function public.admin_link_use(p_hash text) returns boolean language plpgsql security definer set search_path = '' as $$
begin update private.admin_links set used_at = now() where hash = p_hash and used_at is null and expires_at > now(); return found; end $$;

create function public.admin_call(b public.bookings, p public.people) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', b.id, 'person_id', p.id, 'token', b.manage_token, 'name', p.name, 'email', p.email, 'kind', b.kind, 'status', b.status, 'starts_at', b.starts_at, 'ends_at', b.ends_at,
    'question', b.question, 'notes', b.notes, 'birth_date', b.birth_date, 'birth_time', b.birth_time, 'birth_place', b.birth_place, 'chart', b.chart,
    'mail_error', (select max(e.error) from public.emails e where e.booking_id = b.id and e.sent_at is null)) $$;

create function public.admin_home() returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'calls', coalesce((select jsonb_agg(public.admin_call(b, p) order by b.starts_at) from public.bookings b join public.people p on p.id = b.person_id where b.status = 'confirmed' and b.ends_at > now() - interval '7 days'), '[]'),
    'days_off', coalesce((select jsonb_agg(jsonb_build_object('day', day, 'note', note) order by day) from public.days_off where day >= (now() at time zone 'Asia/Kolkata')::date), '[]'),
    'times', (select to_jsonb(free_times) from public.settings), 'days_ahead', (select days_ahead from public.settings),
    'totals', (select jsonb_build_object('people', (select count(*) from public.people where email not like '%@deleted.invalid'), 'letters', (select count(*) from public.people where news_ok_at is not null),
      'done', count(*) filter (where status = 'done'), 'no_show', count(*) filter (where status = 'no_show'), 'cancelled', count(*) filter (where status = 'cancelled')) from public.bookings)) $$;

create function public.admin_people() returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(x order by x->>'last' desc), '[]') from (
    select jsonb_build_object('id', p.id, 'name', p.name, 'email', p.email, 'letters', p.news_ok_at is not null, 'offers', p.offers_ok, 'chart', l.chart, 'birth_date', l.birth_date, 'last', l.starts_at, 'question', l.question, 'job', p.job, 'relationship', p.relationship,
      'calls', (select count(*) from public.bookings c where c.person_id = p.id and c.status <> 'cancelled')) x
    from public.people p left join lateral (select * from public.bookings b where b.person_id = p.id order by b.created_at desc limit 1) l on true
    where p.email not like '%@deleted.invalid' order by p.created_at desc limit 2000) q $$;

create function public.admin_person(p_id uuid) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', p.id, 'name', p.name, 'email', p.email, 'job', p.job, 'relationship', p.relationship, 'siblings', p.siblings, 'about', p.about, 'letters', p.news_ok_at is not null, 'offers', p.offers_ok, 'since', p.created_at,
    'calls', coalesce((select jsonb_agg(public.admin_call(b, p) order by b.starts_at desc) from public.bookings b where b.person_id = p.id), '[]')) from public.people p where p.id = p_id $$;

create function public.admin_save_person(p_id uuid, p jsonb) returns boolean language plpgsql set search_path = '' as $$
begin
  update public.people set job = nullif(trim(p->>'job'), ''), relationship = nullif(p->>'relationship', ''), siblings = nullif(p->>'siblings', '')::smallint, about = nullif(trim(p->>'about'), '') where id = p_id;
  return found;
end $$;
create function public.admin_save_note(p_booking uuid, p_notes text) returns boolean language plpgsql set search_path = '' as $$
begin update public.bookings set notes = nullif(trim(p_notes), '') where id = p_booking; return found; end $$;
-- only once the call has begun; a no-show may book again
create function public.admin_set_status(p_booking uuid, p_status text) returns boolean language plpgsql set search_path = '' as $$
begin
  if p_status not in ('done', 'no_show') then return false; end if;
  update public.bookings set status = p_status where id = p_booking and status in ('confirmed', 'done', 'no_show') and starts_at <= now(); return found;
end $$;

create function public.admin_day(p_day date, p_off boolean, p_note text default null) returns jsonb language plpgsql set search_path = '' as $$
begin
  if p_off then insert into public.days_off (day, note) values (p_day, nullif(trim(p_note), '')) on conflict (day) do update set note = excluded.note;
  else delete from public.days_off where day = p_day; end if;
  return jsonb_build_object('booked', (select count(*) from public.bookings where status = 'confirmed' and starts_at > now() and (starts_at at time zone 'Asia/Kolkata')::date = p_day));
end $$;
create function public.admin_times(p_times text[]) returns boolean language plpgsql set search_path = '' as $$
declare t time[]; begin
  select array_agg(distinct x::time order by x::time) into t from unnest(p_times) x;
  if t is null or cardinality(t) > 20 then return false; end if;
  if exists (select 1 from (select a - lag(a) over (order by a) gap from unnest(t) a) g where gap < interval '15 minutes') then return false; end if;
  update public.settings set free_times = t where id; return true;
end $$;

-- someone asks to be forgotten. A payment record must be kept, so then only the name and address go.
create function public.admin_forget(p_id uuid) returns boolean language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from public.payments where person_id = p_id) then
    delete from public.bookings where person_id = p_id;
    update public.people set name = 'Deleted', email = id || '@deleted.invalid', user_id = null, job = null, relationship = null, siblings = null, about = null, news_ok_at = null, offers_ok = false where id = p_id;
  else delete from public.people where id = p_id; end if;
  return found;
end $$;

do $$ declare f text; begin
  foreach f in array array['admin_link_new(text)','admin_link_use(text)','admin_call(public.bookings,public.people)','admin_home()','admin_people()','admin_person(uuid)','admin_save_person(uuid,jsonb)','admin_save_note(uuid,text)','admin_set_status(uuid,text)','admin_day(date,boolean,text)','admin_times(text[])','admin_forget(uuid)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated'; execute 'grant execute on function public.' || f || ' to service_role';
  end loop; end $$;
