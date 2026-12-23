-- Paying: a 30-minute call or a written reading, both after a first call. Razorpay is always asked what was paid; the browser is never believed.
alter table public.payments alter column razorpay_order_id drop not null, drop constraint payments_status_check, add constraint payments_status_check check (status in ('created','paid','failed','refunding','refunded')),
  add column what text check (what in ('call','reading')), add column outcome text check (outcome in ('call','reading','gone','double')), add column paid_at timestamptz, add column checked_at timestamptz,
  add column refund_id text, add column refund_why text, add column refund_error text, add column refund_tried_at timestamptz, add column refunded_at timestamptz, add column told text;
alter table public.bookings add column again boolean not null default false; -- a missed paid call that may pick another time

-- a hold nobody paid for goes back on sale. It is kept two days as cancelled, in case the money arrives late
create or replace function private.release_held() returns void language plpgsql security definer set search_path = '' as $$ begin
  update public.bookings set status = 'cancelled' where status = 'held' and kind = 'paid' and held_until < now();
  delete from public.bookings b where b.kind = 'paid' and b.status = 'cancelled' and b.held_until < now() - interval '4 days' and not exists (select 1 from public.payments y where y.booking_id = b.id and y.status <> 'created');
  delete from public.bookings where status = 'held' and kind <> 'paid' and held_until < now();
  delete from public.people p where p.created_at < now() - interval '1 hour' and p.user_id is null and not exists (select 1 from public.bookings b where b.person_id = p.id) and not exists (select 1 from public.payments y where y.person_id = p.id);
end $$;

-- open times for a call of any length; someone's own unpaid hold doesn't block them
create function private.open_for(p_mins int, p_person uuid default null) returns table (starts_at timestamptz) language sql stable security definer set search_path = '' as $$
  select s.at from public.settings c cross join generate_series(0, c.days_ahead) d cross join unnest(c.free_times) t
  cross join lateral (select (((now() at time zone 'Asia/Kolkata')::date + d) + t) at time zone 'Asia/Kolkata' as at) s
  where s.at > now() + make_interval(mins => c.notice_minutes)
    and not exists (select 1 from public.days_off o where o.day = (s.at at time zone 'Asia/Kolkata')::date)
    and not exists (select 1 from public.bookings b where (b.status in ('confirmed','done') or (b.status = 'held' and b.held_until > now() and not (b.kind = 'paid' and b.person_id is not distinct from p_person)))
      and tstzrange(b.starts_at, b.ends_at) && tstzrange(s.at, s.at + make_interval(mins => p_mins)))
  order by 1 $$;
revoke all on function private.open_for(int, uuid) from public, anon, authenticated; grant execute on function private.open_for(int, uuid) to service_role;

-- typing someone's address in the free form must never drop a time they are paying for
do $$ declare d text; begin
  d := pg_get_functiondef('public.book_call(jsonb)'::regprocedure);
  if position('where person_id = who and status = ''held'';' in d) = 0 then raise exception 'book_call changed'; end if;
  execute replace(d, 'where person_id = who and status = ''held'';', 'where person_id = who and status = ''held'' and kind = ''free'';');
end $$;

create or replace function public.booking_view(p_token uuid) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', b.id, 'token', b.manage_token, 'name', coalesce(b.name, p.name), 'email', p.email, 'kind', b.kind, 'status', b.status, 'starts_at', b.starts_at, 'ends_at', b.ends_at, 'question', b.question,
    'birth_date', b.birth_date, 'birth_time', b.birth_time, 'birth_place', b.birth_place, 'chart', b.chart, 'room', b.room, 'unsubscribe', p.unsubscribe_token, 'again', b.again,
    'paid', (select jsonb_build_object('paise', y.amount_paise, 'ref', y.razorpay_payment_id, 'at', y.paid_at, 'status', y.status) from public.payments y where y.booking_id = b.id and y.what = 'call' and y.status in ('paid','refunding','refunded') order by y.paid_at desc limit 1))
  from public.bookings b join public.people p on p.id = b.person_id where b.manage_token = p_token $$;

-- what this person may buy, and today's price. Early prices count from the end of the free call, or of the call the reading is about
create function public.buy_view(p_token uuid) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('name', p.name, 'email', p.email, 'status', b.status, 'over', b.ends_at <= now() and b.status in ('confirmed','done'), 'when', b.starts_at,
    'call', case when f.ends_at is not null and now() < f.ends_at + make_interval(days => c.early_days) then c.call_early else c.call_later end, 'call_later', c.call_later, 'call_until', case when now() < f.ends_at + make_interval(days => c.early_days) then f.ends_at + make_interval(days => c.early_days) end,
    'pdf', case when now() < b.ends_at + make_interval(days => c.early_days) then c.pdf_early else c.pdf_later end, 'pdf_later', c.pdf_later, 'pdf_until', case when now() < b.ends_at + make_interval(days => c.early_days) then b.ends_at + make_interval(days => c.early_days) end,
    'has_pdf', exists (select 1 from public.payments y join public.readings r on r.id = y.reading_id where r.booking_id = b.id and y.status = 'paid'),
    'slots', (select coalesce(jsonb_agg(s.starts_at order by s.starts_at), '[]') from private.open_for(30, p.id) s))
  from public.bookings b join public.people p on p.id = b.person_id cross join public.settings c
  left join lateral (select max(x.ends_at) ends_at from public.bookings x where x.person_id = p.id and x.kind = 'free' and x.status in ('confirmed','done') and x.ends_at <= now()) f on true
  where b.manage_token = p_token and b.status <> 'held' $$;

create function public.buy_start(p_token uuid, p_what text, p_starts timestamptz default null, p_question text default null) returns jsonb language plpgsql set search_path = '' as $$
declare v jsonb; b public.bookings; n public.bookings; y uuid; rupees int; begin
  select * into b from public.bookings where manage_token = p_token; if b.id is null then return jsonb_build_object('error','unknown'); end if;
  perform 1 from public.people where id = b.person_id for update; perform private.release_held();
  v := public.buy_view(p_token); if v is null or not (v->>'over')::boolean then return jsonb_build_object('error','later'); end if;
  if p_what = 'reading' then
    if (v->>'has_pdf')::boolean then return jsonb_build_object('error','have'); end if;
    rupees := (v->>'pdf')::int;
  elsif p_what = 'call' then
    rupees := (v->>'call')::int;
    if not exists (select 1 from private.open_for(30, b.person_id) s where s.starts_at = p_starts) then return jsonb_build_object('error','taken'); end if;
    update public.bookings set status = 'cancelled' where person_id = b.person_id and kind = 'paid' and status = 'held';
    begin
      insert into public.bookings (person_id, name, kind, status, held_until, starts_at, ends_at, question, birth_date, birth_time, birth_place, lat, lng, chart)
        values (b.person_id, coalesce(b.name, v->>'name'), 'paid', 'held', now() + interval '20 minutes', p_starts, p_starts + interval '30 minutes', nullif(trim(p_question), ''), b.birth_date, b.birth_time, b.birth_place, b.lat, b.lng, b.chart) returning * into n;
    exception when exclusion_violation then return jsonb_build_object('error','taken'); end;
  else return jsonb_build_object('error','check'); end if;
  insert into public.payments (person_id, booking_id, amount_paise, what) values (b.person_id, coalesce(n.id, b.id), rupees * 100, p_what) returning id into y;
  return jsonb_build_object('id', y, 'paise', rupees * 100, 'name', v->>'name', 'email', v->>'email', 'starts_at', n.starts_at);
end $$;
create function public.buy_order(p_id uuid, p_order text) returns void language sql set search_path = '' as $$ update public.payments set razorpay_order_id = p_order where id = p_id and razorpay_order_id is null $$;
-- the order never reached Razorpay, so give the time back at once
create function public.buy_drop(p_id uuid) returns void language plpgsql set search_path = '' as $$ declare k uuid; w text; begin
  delete from public.payments where id = p_id and status = 'created' and razorpay_order_id is null returning booking_id, what into k, w;
  if w = 'call' then delete from public.bookings where id = k and kind = 'paid' and status = 'held'; end if; end $$;
-- only the person who started a payment can ask about it
create function public.pay_of(p_token uuid, p_id uuid) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('order', y.razorpay_order_id, 'status', y.status, 'outcome', y.outcome) from public.payments y join public.bookings b on b.person_id = y.person_id where b.manage_token = p_token and y.id = p_id $$;

create function public.pay_settle(p_order text, p_payment text, p_paise int) returns jsonb language plpgsql set search_path = '' as $$
declare y public.payments; b public.bookings; r uuid; o text := 'gone'; begin
  select * into y from public.payments where razorpay_order_id = p_order for update;
  if y.id is null then return null; end if;
  if y.status <> 'created' then return jsonb_build_object('id', y.id, 'outcome', y.outcome, 'already', true, 'token', (select manage_token from public.bookings where id = y.booking_id), 'booking', y.booking_id); end if;
  if y.amount_paise <> p_paise then return jsonb_build_object('error','amount'); end if;
  select * into b from public.bookings where id = y.booking_id for update;
  if b.id is not null and y.what = 'call' and b.starts_at > now() and (b.status = 'held' or (b.status = 'cancelled' and exists (select 1 from private.open_for(30, b.person_id) s where s.starts_at = b.starts_at))) then
    begin
      update public.bookings set status = 'confirmed', held_until = null where id = b.id; o := 'call';
      insert into public.emails (booking_id, kind, due_at) values (b.id, 'confirmed', now()) on conflict do nothing;
      if b.starts_at - interval '1 hour' > now() then insert into public.emails (booking_id, kind, due_at) values (b.id, 'reminder', b.starts_at - interval '1 hour') on conflict do nothing; end if;
    exception when exclusion_violation then o := 'gone'; end;
  elsif b.id is not null and y.what = 'reading' then
    if exists (select 1 from public.payments q join public.readings z on z.id = q.reading_id where z.booking_id = b.id and q.status = 'paid') then o := 'double';
    else insert into public.readings (booking_id, paid_at) values (b.id, now()) on conflict (booking_id) do update set paid_at = now() returning id into r; o := 'reading'; end if;
  end if;
  update public.payments set status = case when o in ('gone','double') then 'refunding' else 'paid' end, refund_why = case when o in ('gone','double') then o end, outcome = o, reading_id = r, razorpay_payment_id = p_payment, paid_at = now() where id = y.id;
  return jsonb_build_object('id', y.id, 'outcome', o, 'token', b.manage_token, 'booking', b.id);
end $$;

-- a refund is marked first and sent second, so a crash in between is picked up again and never paid twice
create function public.refund_start(p_id uuid, p_why text) returns jsonb language sql set search_path = '' as $$
  update public.payments set status = 'refunding', refund_why = coalesce(refund_why, p_why), refund_tried_at = now() where id = p_id and razorpay_payment_id is not null and (status = 'paid' or (status = 'refunding' and (refund_tried_at is null or refund_tried_at < now() - interval '4 minutes')))
  returning jsonb_build_object('id', id, 'payment', razorpay_payment_id, 'paise', amount_paise) $$;
create function public.refund_done(p_id uuid, p_refund text, p_error text default null) returns void language plpgsql set search_path = '' as $$ declare k uuid; begin
  update public.payments set status = case when p_error is null then 'refunded' else 'refunding' end, refund_id = coalesce(p_refund, refund_id), refund_error = p_error, refunded_at = case when p_error is null then now() end where id = p_id returning case when p_error is null then reading_id end into k;
  if k is not null then update public.readings set paid_at = null where id = k; end if; end $$;
-- what a person is owed when they cancel a call, or delete everything before it was delivered
create function public.refund_owed(p_person uuid, p_booking uuid default null) returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(y.id), '[]') from public.payments y join public.bookings b on b.id = y.booking_id left join public.readings r on r.id = y.reading_id
  where y.status = 'paid' and (case when p_booking is null then y.person_id = p_person else y.booking_id = p_booking and y.what = 'call' end)
    and ((y.what = 'call' and b.starts_at > now()) or (y.what = 'reading' and r.status <> 'sent')) $$;

create function private.pay_tell(y public.payments) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', y.id, 'say', case when y.status = 'refunded' then 'refunded' else 'bought' end, 'why', y.refund_why, 'what', y.what, 'paise', y.amount_paise, 'ref', y.razorpay_payment_id, 'at', y.paid_at, 'name', p.name, 'email', p.email, 'token', b.manage_token, 'booking', b.id)
  from public.people p left join public.bookings b on b.id = y.booking_id where p.id = y.person_id and p.email not like '%@deleted.invalid' $$;
create function public.pay_letter(p_id uuid) returns jsonb language sql stable set search_path = '' as $$ select private.pay_tell(y) from public.payments y where y.id = p_id and ((y.status = 'refunded' and y.told is distinct from 'refunded') or (y.status = 'paid' and y.outcome = 'reading' and y.told is null)) $$;
create function public.pay_told(p_id uuid, p_say text) returns void language sql set search_path = '' as $$ update public.payments set told = p_say where id = p_id $$;
-- every five minutes: payments still open, refunds that didn't go, letters that didn't go
create function public.pay_sweep() returns jsonb language plpgsql set search_path = '' as $$ declare o jsonb; begin
  with t as (update public.payments set checked_at = now() where id in (select id from public.payments where status = 'created' and razorpay_order_id is not null and created_at between now() - interval '4 days' and now() - interval '2 minutes'
    and (checked_at is null or checked_at < now() - greatest(interval '4 minutes', (now() - created_at) / 8)) order by checked_at nulls first limit 5) returning razorpay_order_id) select coalesce(jsonb_agg(razorpay_order_id), '[]') into o from t;
  return jsonb_build_object('check', o,
    'refund', (select coalesce(jsonb_agg(id), '[]') from (select id from public.payments where status = 'refunding' and (refund_tried_at is null or refund_tried_at < now() - interval '30 minutes') order by refund_tried_at nulls first limit 3) q),
    'tell', (select coalesce(jsonb_agg(id), '[]') from (select id from public.payments y where coalesce(refunded_at, paid_at) between now() - interval '3 days' and now() - interval '3 minutes' and ((status = 'refunded' and told is distinct from 'refunded') or (status = 'paid' and outcome = 'reading' and told is null)) limit 3) q),
    'mail', exists (select 1 from public.emails e join public.bookings b on b.id = e.booking_id where b.kind = 'paid' and b.status = 'confirmed' and b.starts_at > now() and e.sent_at is null and (e.taken_at is null or e.taken_at < now() - interval '10 minutes'))); end $$;

create or replace function public.move_booking(p_token uuid, p_starts timestamptz) returns jsonb language plpgsql set search_path = '' as $$
declare b public.bookings; begin
  select * into b from public.bookings where manage_token = p_token for update;
  if b.id is null then return jsonb_build_object('error','unknown'); end if;
  if not (b.again and b.status = 'no_show') and (b.status <> 'confirmed' or b.starts_at <= now()) then return jsonb_build_object('error','closed'); end if;
  if b.starts_at = p_starts then return jsonb_build_object('starts_at', b.starts_at, 'same', true); end if;
  perform private.release_held();
  if not exists (select 1 from private.open_for((extract(epoch from b.ends_at - b.starts_at) / 60)::int, b.person_id) s where s.starts_at = p_starts) then return jsonb_build_object('error','taken'); end if;
  begin
    update public.bookings set starts_at = p_starts, ends_at = p_starts + (b.ends_at - b.starts_at), room = null, status = 'confirmed', again = false where id = b.id;
  exception when exclusion_violation then return jsonb_build_object('error','taken'); end;
  return jsonb_build_object('starts_at', p_starts, 'id', b.id);
end $$;
create function public.admin_again(p_booking uuid) returns uuid language sql set search_path = '' as $$
  update public.bookings b set status = 'no_show', again = true where id = p_booking and kind = 'paid' and starts_at <= now() and status in ('confirmed','no_show') and exists (select 1 from public.payments y where y.booking_id = b.id and y.status = 'paid') returning manage_token $$;
create function public.admin_payments() returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(x), '[]') from (select jsonb_build_object('id', y.id, 'person_id', p.id, 'name', p.name, 'email', p.email, 'what', y.what, 'paise', y.amount_paise, 'status', y.status, 'why', y.refund_why, 'error', y.refund_error, 'ref', y.razorpay_payment_id, 'paid_at', y.paid_at, 'refunded_at', y.refunded_at, 'starts_at', b.starts_at, 'booking', b.id, 'sent', r.status = 'sent') x
    from public.payments y join public.people p on p.id = y.person_id left join public.bookings b on b.id = y.booking_id left join public.readings r on r.id = y.reading_id where y.paid_at is not null order by y.paid_at desc limit 300) q $$;
create or replace function public.admin_readings() returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(x), '[]') from (select jsonb_build_object('id', b.id, 'name', p.name, 'question', b.question, 'starts_at', b.starts_at, 'status', r.status, 'updated_at', r.updated_at, 'paid_at', r.paid_at) x
    from public.bookings b join public.people p on p.id = b.person_id left join public.readings r on r.booking_id = b.id where b.status in ('confirmed','done') and (r.id is not null or b.starts_at <= now()) order by (r.paid_at is not null and r.status <> 'sent') desc nulls last, coalesce(r.updated_at, b.starts_at) desc limit 200) q $$;

do $$ declare f text; begin
  foreach f in array array['booking_view(uuid)','buy_view(uuid)','buy_start(uuid,text,timestamptz,text)','buy_order(uuid,text)','buy_drop(uuid)','pay_of(uuid,uuid)','pay_settle(text,text,int)','refund_start(uuid,text)','refund_done(uuid,text,text)','refund_owed(uuid,uuid)','pay_letter(uuid)','pay_told(uuid,text)','pay_sweep()','move_booking(uuid,timestamptz)','admin_again(uuid)','admin_payments()','admin_readings()','book_call(jsonb)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated'; execute 'grant execute on function public.' || f || ' to service_role';
  end loop;
  revoke all on function private.pay_tell(public.payments) from public, anon, authenticated; grant execute on function private.pay_tell(public.payments) to service_role;
end $$;
