-- Gaps found in review before real money: cancelled calls always refund, refunded ones can't be rebooked, a second purchase starts fresh
create or replace function public.buy_view(p_token uuid) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('name', p.name, 'email', p.email, 'status', b.status, 'over', (b.ends_at <= now() and b.status in ('confirmed','done')) or (b.kind = 'paid' and f.ends_at is not null), 'pdf_ok', b.ends_at <= now() and b.status in ('confirmed','done'), 'when', b.starts_at,
    'call', case when f.ends_at is not null and now() < f.ends_at + make_interval(days => c.early_days) then c.call_early else c.call_later end, 'call_later', c.call_later, 'call_until', case when now() < f.ends_at + make_interval(days => c.early_days) then f.ends_at + make_interval(days => c.early_days) end,
    'pdf', case when now() < b.ends_at + make_interval(days => c.early_days) then c.pdf_early else c.pdf_later end, 'pdf_later', c.pdf_later, 'pdf_until', case when now() < b.ends_at + make_interval(days => c.early_days) then b.ends_at + make_interval(days => c.early_days) end,
    'has_pdf', exists (select 1 from public.payments y join public.readings r on r.id = y.reading_id where r.booking_id = b.id and y.status = 'paid'),
    'slots', (select coalesce(jsonb_agg(s.starts_at order by s.starts_at), '[]') from private.open_for(30, p.id) s))
  from public.bookings b join public.people p on p.id = b.person_id cross join public.settings c
  left join lateral (select max(x.ends_at) ends_at from public.bookings x where x.person_id = p.id and x.kind = 'free' and x.status in ('confirmed','done') and x.ends_at <= now()) f on true
  where b.manage_token = p_token and b.status <> 'held' $$;
create or replace function public.buy_start(p_token uuid, p_what text, p_starts timestamptz default null, p_question text default null) returns jsonb language plpgsql set search_path = '' as $$
declare v jsonb; b public.bookings; n public.bookings; y uuid; rupees int; begin
  select * into b from public.bookings where manage_token = p_token; if b.id is null then return jsonb_build_object('error','unknown'); end if;
  perform 1 from public.people where id = b.person_id for update; perform private.release_held();
  v := public.buy_view(p_token); if v is null or not (v->>'over')::boolean then return jsonb_build_object('error','later'); end if;
  if p_what = 'reading' then
    if not (v->>'pdf_ok')::boolean then return jsonb_build_object('error','later'); end if;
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
create or replace function public.pay_of(p_token uuid, p_id uuid) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('order', y.razorpay_order_id, 'status', y.status, 'outcome', y.outcome, 'token', (select manage_token from public.bookings where id = y.booking_id)) from public.payments y join public.bookings b on b.person_id = y.person_id where b.manage_token = p_token and y.id = p_id $$;
create or replace function public.pay_settle(p_order text, p_payment text, p_paise int) returns jsonb language plpgsql set search_path = '' as $$
declare y public.payments; b public.bookings; r uuid; o text := 'gone'; begin
  select * into y from public.payments where razorpay_order_id = p_order for update;
  if y.id is null then return null; end if;
  if y.status <> 'created' then return jsonb_build_object('id', y.id, 'outcome', y.outcome, 'already', true, 'token', (select manage_token from public.bookings where id = y.booking_id), 'booking', y.booking_id); end if;
  if y.amount_paise <> p_paise then return jsonb_build_object('error','amount'); end if;
  select * into b from public.bookings where id = y.booking_id for update;
  if b.id is not null and y.what = 'call' and b.starts_at > now() and (b.status = 'held' or (b.status = 'cancelled' and exists (select 1 from private.open_for(30, b.person_id) s where s.starts_at = b.starts_at))) then
    -- they pressed pay twice for one time: the first to be paid wins
    update public.bookings set status = 'cancelled' where person_id = b.person_id and id <> b.id and kind = 'paid' and status = 'held' and tstzrange(starts_at, ends_at) && tstzrange(b.starts_at, b.ends_at);
    begin
      update public.bookings set status = 'confirmed', held_until = null where id = b.id; o := 'call';
      insert into public.emails (booking_id, kind, due_at) values (b.id, 'confirmed', now()) on conflict do nothing;
      if b.starts_at - interval '1 hour' > now() then insert into public.emails (booking_id, kind, due_at) values (b.id, 'reminder', b.starts_at - interval '1 hour') on conflict do nothing; end if;
    exception when exclusion_violation then o := 'gone'; end;
  elsif b.id is not null and y.what = 'reading' then
    if exists (select 1 from public.payments q join public.readings z on z.id = q.reading_id where z.booking_id = b.id and q.status = 'paid') then o := 'double';
    else insert into public.readings (booking_id, paid_at) values (b.id, now()) on conflict (booking_id) do update set paid_at = now(), status = 'draft' returning id into r; o := 'reading'; end if;
  end if;
  update public.payments set status = case when o in ('gone','double') then 'refunding' else 'paid' end, refund_why = case when o in ('gone','double') then o end, outcome = o, reading_id = r, razorpay_payment_id = p_payment, paid_at = now() where id = y.id;
  return jsonb_build_object('id', y.id, 'outcome', o, 'token', b.manage_token, 'booking', b.id);
end $$;
create or replace function public.refund_done(p_id uuid, p_refund text, p_error text default null) returns void language plpgsql set search_path = '' as $$ declare k uuid; begin
  update public.payments set status = case when p_error is null then 'refunded' else 'refunding' end, refund_id = coalesce(p_refund, refund_id), refund_error = p_error, refunded_at = case when p_error is null then now() end where id = p_id returning case when p_error is null then reading_id end into k;
  if k is not null then update public.readings set paid_at = null where id = k and not exists (select 1 from public.payments q where q.reading_id = k and q.status = 'paid'); end if; end $$;
create or replace function public.refund_owed(p_person uuid, p_booking uuid default null) returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(y.id), '[]') from public.payments y join public.bookings b on b.id = y.booking_id left join public.readings r on r.id = y.reading_id
  where y.status = 'paid' and (case when p_booking is null then y.person_id = p_person else y.booking_id = p_booking and y.what = 'call' end)
    and ((y.what = 'call' and (b.starts_at > now() or b.status = 'cancelled')) or (y.what = 'reading' and r.status <> 'sent')) $$;
create or replace function public.pay_sweep() returns jsonb language plpgsql set search_path = '' as $$ declare o jsonb; begin
  -- a cancelled call whose refund never started
  update public.payments y set status = 'refunding', refund_why = coalesce(refund_why, 'cancelled') from public.bookings b where b.id = y.booking_id and y.what = 'call' and y.status = 'paid' and b.status = 'cancelled';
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
  if not (b.again and b.status = 'no_show' and exists (select 1 from public.payments y where y.booking_id = b.id and y.status = 'paid')) and (b.status <> 'confirmed' or b.starts_at <= now()) then return jsonb_build_object('error','closed'); end if;
  if b.starts_at = p_starts then return jsonb_build_object('starts_at', b.starts_at, 'same', true); end if;
  perform private.release_held();
  if not exists (select 1 from private.open_for((extract(epoch from b.ends_at - b.starts_at) / 60)::int, b.person_id) s where s.starts_at = p_starts) then return jsonb_build_object('error','taken'); end if;
  begin
    update public.bookings set starts_at = p_starts, ends_at = p_starts + (b.ends_at - b.starts_at), room = null, status = 'confirmed', again = false where id = b.id;
  exception when exclusion_violation then return jsonb_build_object('error','taken'); end;
  return jsonb_build_object('starts_at', p_starts, 'id', b.id);
end $$;
