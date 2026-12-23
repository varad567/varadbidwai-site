-- India's data protection law (DPDP Act 2023, Rules 2025; most duties start 13 May 2027)
-- who agreed to what, in which version, and when they changed their mind. Lines are only ever added.
create table public.consents (
  id bigint generated always as identity primary key,
  person_id uuid not null references public.people on delete cascade,
  kind text not null check (kind in ('details','offers','letters')), -- details: chart and call; the other two are optional extras
  given boolean not null, version text, at timestamptz not null default now()
);
create index on public.consents (person_id);
alter table public.consents enable row level security;
revoke all on public.consents from anon, authenticated;
grant select on public.consents to authenticated;
create policy admin_read on public.consents for select to authenticated using ((select private.is_admin()));

create table private.person_links (hash text primary key, person_id uuid not null references public.people on delete cascade, expires_at timestamptz not null);
create index on private.person_links (person_id);
create table private.access_log (at timestamptz not null default now(), who text not null, what text not null, person_id uuid);
create index on private.access_log (at);
-- rule 8(3): from 13 May 2027 a copy must be kept for a year even after someone deletes their details. Nothing on the site reads this table.
create table private.held (person_id uuid primary key, details jsonb not null, until timestamptz not null);

create function public.log_access(p_who text, p_what text, p_person uuid default null) returns void language sql security definer set search_path = '' as
$$ insert into private.access_log (who, what, person_id) values (p_who, p_what, p_person) $$;

create or replace function public.book_call(p jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare r jsonb; who uuid; begin
  if (p->>'birth_date')::date > ((now() at time zone 'Asia/Kolkata')::date - interval '18 years') then return jsonb_build_object('error','young'); end if;
  if coalesce(p->>'terms','') = '' then return jsonb_build_object('error','terms'); end if;
  if coalesce(p->>'privacy','') = '' then return jsonb_build_object('error','privacy'); end if;
  r := public.book_free(p->>'name', p->>'email', (p->>'starts_at')::timestamptz, p->>'question', (p->>'birth_date')::date, (p->>'birth_time')::time,
    p->>'birth_place', (p->>'lat')::float8, (p->>'lng')::float8, coalesce((p->>'offers')::boolean, false));
  if r ? 'error' then return r; end if;
  update public.bookings set chart = p->'chart' where id = (r->>'id')::uuid returning person_id into who;
  update public.people set terms_at = now(), terms_version = p->>'terms',
    offers_ok_at = case when coalesce((p->>'offers')::boolean, false) then coalesce(offers_ok_at, now()) else offers_ok_at end,
    news_ok_at = case when coalesce((p->>'letters')::boolean, false) then coalesce(news_ok_at, now()) else news_ok_at end where id = who;
  insert into public.consents (person_id, kind, given, version) select who, k, true, p->>'privacy' from (values ('details', true), ('offers', coalesce((p->>'offers')::boolean, false)), ('letters', coalesce((p->>'letters')::boolean, false))) v(k, yes) where yes;
  return r;
end $$;

create or replace function public.unsubscribe(p_token uuid) returns boolean language plpgsql set search_path = '' as $$
declare p public.people; begin
  select * into p from public.people where unsubscribe_token = p_token for update; if p.id is null then return false; end if;
  insert into public.consents (person_id, kind, given) select p.id, k, false from (values ('offers', p.offers_ok), ('letters', p.news_ok_at is not null)) v(k, had) where had;
  update public.people set news_ok_at = null, offers_ok = false, stopped_at = now() where id = p.id; return true;
end $$;

-- a private link to someone's own details, sent only to the address we already hold
create function public.person_link_new(p_email text, p_hash text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare p public.people; begin
  delete from private.person_links where expires_at < now();
  select * into p from public.people where email = lower(trim(p_email)); if p.id is null then return null; end if;
  insert into private.person_links (hash, person_id, expires_at) values (p_hash, p.id, now() + interval '1 hour');
  return jsonb_build_object('name', p.name, 'email', p.email);
end $$;
create function public.person_by_link(p_hash text) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', p.id, 'name', p.name, 'email', p.email, 'since', p.created_at, 'job', p.job, 'relationship', p.relationship, 'siblings', p.siblings, 'letters', p.news_ok_at is not null, 'offers', p.offers_ok, 'stop', p.unsubscribe_token,
    'has_notes', p.about is not null or exists (select 1 from public.bookings n where n.person_id = p.id and n.notes is not null),
    'calls', coalesce((select jsonb_agg(jsonb_build_object('when', b.starts_at, 'status', b.status, 'question', b.question, 'birth_date', b.birth_date, 'birth_time', b.birth_time, 'birth_place', b.birth_place, 'chart', b.chart, 'token', b.manage_token, 'id', b.id) order by b.starts_at desc) from public.bookings b where b.person_id = p.id), '[]'),
    'payments', coalesce((select jsonb_agg(jsonb_build_object('when', y.created_at, 'rupees', y.amount_paise / 100.0, 'status', y.status)) from public.payments y where y.person_id = p.id), '[]'),
    'agreed', coalesce((select jsonb_agg(jsonb_build_object('what', c.kind, 'yes', c.given, 'when', c.at, 'version', c.version) order by c.id) from public.consents c where c.person_id = p.id), '[]'))
  from private.person_links l join public.people p on p.id = l.person_id where l.hash = p_hash and l.expires_at > now() $$;
create function public.person_fix(p_id uuid, p_name text) returns boolean language plpgsql set search_path = '' as $$
begin update public.people set name = trim(p_name) where id = p_id and length(trim(p_name)) between 1 and 80; return found; end $$;

create or replace function public.admin_forget(p_id uuid) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.people where id = p_id) then return false; end if;
  if now() >= '2027-05-13 00:00+05:30'::timestamptz then
    insert into private.held (person_id, details, until) select p.id, jsonb_build_object('person', to_jsonb(p), 'calls', (select jsonb_agg(to_jsonb(b)) from public.bookings b where b.person_id = p.id), 'agreed', (select jsonb_agg(to_jsonb(c)) from public.consents c where c.person_id = p.id)), now() + interval '1 year' from public.people p where p.id = p_id on conflict (person_id) do nothing;
  end if;
  if exists (select 1 from public.payments where person_id = p_id) then
    delete from public.bookings where person_id = p_id; delete from public.consents where person_id = p_id; delete from private.person_links where person_id = p_id;
    update public.people set name = 'Deleted', email = id || '@deleted.invalid', user_id = null, job = null, relationship = null, siblings = null, about = null, news_ok_at = null, offers_ok = false where id = p_id;
  else delete from public.people where id = p_id; end if;
  return true;
end $$;
create function public.tidy_privacy() returns void language sql security definer set search_path = '' as $$
  delete from private.access_log where at < now() - interval '1 year'; delete from private.held where until < now(); delete from private.person_links where expires_at < now() $$;

do $$ declare f text; begin
  foreach f in array array['log_access(text,text,uuid)','book_call(jsonb)','unsubscribe(uuid)','person_link_new(text,text)','person_by_link(text)','person_fix(uuid,text)','admin_forget(uuid)','tidy_privacy()'] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated'; execute 'grant execute on function public.' || f || ' to service_role';
  end loop; end $$;
