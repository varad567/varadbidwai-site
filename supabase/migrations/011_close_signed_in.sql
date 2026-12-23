-- Nothing signs in through Supabase yet; only the server may run these.
revoke execute on function public.chart_matches(jsonb,jsonb), public.newsletter_audience(jsonb) from authenticated;
-- a full copy for Varad to keep (the free database plan has no backups), and letters that never went
create function public.admin_copy() returns jsonb language sql stable security definer set search_path = '' as $$ select jsonb_build_object('made_at', now(),
  'settings', (select jsonb_agg(to_jsonb(t)) from public.settings t), 'days_off', (select jsonb_agg(to_jsonb(t)) from public.days_off t),
  'people', (select jsonb_agg(to_jsonb(t)) from public.people t), 'bookings', (select jsonb_agg(to_jsonb(t)) from public.bookings t),
  'consents', (select jsonb_agg(to_jsonb(t)) from public.consents t), 'feedback', (select jsonb_agg(to_jsonb(t)) from public.feedback t),
  'readings', (select jsonb_agg(to_jsonb(t)) from public.readings t), 'payments', (select jsonb_agg(to_jsonb(t)) from public.payments t),
  'emails', (select jsonb_agg(to_jsonb(t)) from public.emails t), 'birthday_gifts', (select jsonb_agg(to_jsonb(t)) from public.birthday_gifts t),
  'newsletters', (select jsonb_agg(to_jsonb(t)) from public.newsletters t), 'newsletter_sends', (select jsonb_agg(to_jsonb(t)) from public.newsletter_sends t)) $$;
create function public.admin_stuck() returns jsonb language sql stable security definer set search_path = '' as $$ select coalesce(jsonb_agg(jsonb_build_object('name', p.name, 'email', p.email, 'kind', e.kind) order by e.due_at), '[]')
  from public.emails e join public.bookings b on b.id = e.booking_id join public.people p on p.id = b.person_id
  where e.sent_at is null and e.error is not null and b.status = 'confirmed' and e.due_at > now() - interval '3 days' $$;
do $$ declare f text; begin foreach f in array array['admin_copy()','admin_stuck()'] loop
  execute 'revoke all on function public.' || f || ' from public, anon, authenticated'; execute 'grant execute on function public.' || f || ' to service_role'; end loop; end $$;
