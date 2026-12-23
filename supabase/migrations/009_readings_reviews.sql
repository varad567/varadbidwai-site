-- the written reading: what Varad types on his desk, one per call
alter table public.readings add column content jsonb not null default '{}', add column updated_at timestamptz not null default now();
create function public.reading_get(p_booking uuid) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', b.id, 'name', p.name, 'email', p.email, 'question', b.question, 'starts_at', b.starts_at, 'birth_date', b.birth_date, 'birth_time', b.birth_time, 'birth_place', b.birth_place, 'lat', b.lat, 'lng', b.lng, 'notes', b.notes, 'content', coalesce(r.content, '{}'), 'status', r.status)
  from public.bookings b join public.people p on p.id = b.person_id left join public.readings r on r.booking_id = b.id where b.id = p_booking $$;
create function public.reading_save(p_booking uuid, p_content jsonb, p_sent boolean default false) returns boolean language plpgsql set search_path = '' as $$ begin
  if not exists (select 1 from public.bookings where id = p_booking) then return false; end if;
  insert into public.readings (booking_id, content, status) values (p_booking, p_content, case when p_sent then 'sent' else 'draft' end)
    on conflict (booking_id) do update set content = excluded.content, updated_at = now(), status = case when p_sent then 'sent' else public.readings.status end; return true;
end $$;
create function public.admin_readings() returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(x), '[]') from (select jsonb_build_object('id', b.id, 'name', p.name, 'question', b.question, 'starts_at', b.starts_at, 'status', r.status, 'updated_at', r.updated_at) x
    from public.bookings b join public.people p on p.id = b.person_id left join public.readings r on r.booking_id = b.id where b.status in ('confirmed','done') and (r.id is not null or b.starts_at <= now()) order by coalesce(r.updated_at, b.starts_at) desc limit 200) q $$;
create function public.has_reading(p_person uuid) returns boolean language sql stable set search_path = '' as $$
  select exists (select 1 from public.readings r join public.bookings b on b.id = r.booking_id where b.person_id = p_person) $$;

-- the morning after: how did it go? Once per call, only if someone came, and not if they've already said.
create function public.after_calls(p_limit int default 5) returns table (id uuid, booking jsonb) language plpgsql set search_path = '' as $$
#variable_conflict use_column
begin
  insert into public.emails (booking_id, kind, due_at) select b.id, 'after', b.ends_at + interval '6 hours' from public.bookings b
    where b.ends_at < now() - interval '6 hours' and b.ends_at > now() - interval '4 days' and (b.status = 'done' or (b.status = 'confirmed' and b.room is not null)) on conflict (booking_id, kind) do nothing;
  return query with t as (update public.emails e set taken_at = now() where e.id in (select x.id from public.emails x join public.bookings b on b.id = x.booking_id
      where x.kind = 'after' and x.sent_at is null and (x.taken_at is null or x.taken_at < now() - interval '10 minutes') and b.ends_at > now() - interval '4 days' and b.status in ('confirmed','done')
        and not exists (select 1 from public.feedback f where f.booking_id = b.id) order by x.due_at limit p_limit for update of x skip locked) returning e.id, e.booking_id)
    select t.id, public.booking_view(b.manage_token) from t join public.bookings b on b.id = t.booking_id;
end $$;
-- a review from the site: the link goes only to an address that has really had a call
create function public.last_call(p_email text) returns jsonb language sql stable set search_path = '' as $$
  select public.booking_view(b.manage_token) from public.bookings b join public.people p on p.id = b.person_id where p.email = lower(trim(p_email)) and b.status in ('confirmed','done') and b.starts_at <= now() order by b.starts_at desc limit 1 $$;
do $$ declare f text; begin
  foreach f in array array['reading_get(uuid)','reading_save(uuid,jsonb,boolean)','admin_readings()','has_reading(uuid)','after_calls(int)','last_call(text)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated'; execute 'grant execute on function public.' || f || ' to service_role';
  end loop; end $$;
