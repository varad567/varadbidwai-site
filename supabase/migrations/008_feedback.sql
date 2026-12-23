-- what people say after a call. Nothing is public unless they said yes and Varad chose to show it.
create table public.feedback (
  booking_id uuid primary key references public.bookings on delete cascade, person_id uuid not null references public.people on delete cascade,
  answered text not null check (answered in ('yes','partly','no')), words text check (length(words) <= 600),
  quote_ok boolean not null default false, quote_name text, shown boolean not null default false, at timestamptz not null default now(),
  check (quote_ok or not shown), check (not quote_ok or (words is not null and quote_name is not null)));
create index on public.feedback (person_id);
alter table public.feedback enable row level security;
revoke all on public.feedback from anon, authenticated;
grant select on public.feedback to authenticated;
create policy admin_read on public.feedback for select to authenticated using ((select private.is_admin()));
alter table public.consents drop constraint consents_kind_check, add constraint consents_kind_check check (kind in ('details','offers','letters','quote'));

create function public.feedback_save(p_token uuid, p_answered text, p_words text, p_quote boolean, p_version text) returns text language plpgsql set search_path = '' as $$
declare b public.bookings; who text; had boolean; w text := nullif(trim(p_words), ''); begin
  select * into b from public.bookings where manage_token = p_token; if b.id is null then return 'unknown'; end if;
  if b.status not in ('confirmed','done') or b.starts_at > now() then return 'early'; end if;
  select initcap(split_part(trim(name), ' ', 1)) into who from public.people where id = b.person_id;
  select quote_ok into had from public.feedback where booking_id = b.id;
  p_quote := p_quote and w is not null;
  insert into public.feedback (booking_id, person_id, answered, words, quote_ok, quote_name) values (b.id, b.person_id, p_answered, w, p_quote, case when p_quote then who end)
    on conflict (booking_id) do update set answered = excluded.answered, words = excluded.words, quote_ok = excluded.quote_ok, quote_name = excluded.quote_name, shown = false, at = now();
  if p_quote is distinct from coalesce(had, false) then insert into public.consents (person_id, kind, given, version) values (b.person_id, 'quote', p_quote, p_version); end if;
  return 'ok';
end $$;
create function public.feedback_hide(p_person uuid) returns void language plpgsql set search_path = '' as $$ begin
  update public.feedback set quote_ok = false, shown = false, quote_name = null where person_id = p_person and quote_ok;
  if found then insert into public.consents (person_id, kind, given) values (p_person, 'quote', false); end if; end $$;
create function public.feedback_of(p_person uuid) returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('answered', answered, 'words', words, 'quote', quote_ok, 'shown', shown, 'when', at) order by at desc), '[]') from public.feedback where person_id = p_person $$;
create function public.feedback_public() returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(x), '[]') from (select jsonb_build_object('name', quote_name, 'words', words, 'when', at) x from public.feedback where shown and quote_ok order by at desc limit 60) q $$;
create function public.admin_feedback() returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(x), '[]') from (select jsonb_build_object('id', f.booking_id, 'person_id', f.person_id, 'name', p.name, 'answered', f.answered, 'words', f.words, 'quote', f.quote_ok, 'shown', f.shown, 'when', f.at, 'question', b.question) x
    from public.feedback f join public.people p on p.id = f.person_id join public.bookings b on b.id = f.booking_id order by f.at desc limit 500) q $$;
create function public.admin_show(p_booking uuid, p_show boolean) returns boolean language plpgsql set search_path = '' as $$
begin update public.feedback set shown = p_show where booking_id = p_booking and (quote_ok or not p_show); return found; end $$;
do $$ declare f text; begin
  foreach f in array array['feedback_save(uuid,text,text,boolean,text)','feedback_hide(uuid)','feedback_of(uuid)','feedback_public()','admin_feedback()','admin_show(uuid,boolean)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated'; execute 'grant execute on function public.' || f || ' to service_role';
  end loop; end $$;
