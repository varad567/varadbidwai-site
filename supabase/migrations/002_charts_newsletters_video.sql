-- sign (1 Aries to 12 Pisces) and house of the rising sign and every planet: {"As":{"s":12,"h":1},"Sa":{"s":12,"h":1}}
alter table public.bookings add column chart jsonb not null default '{}', add column room text;
alter table public.bookings drop column meet_url;

-- newsletters are a separate yes, never assumed from a booking
alter table public.people add column news_ok_at timestamptz, add column unsubscribe_token uuid not null default gen_random_uuid() unique;

create table public.newsletters (
  id uuid primary key default gen_random_uuid(),
  subject text not null check (length(subject) between 1 and 150),
  intro text not null default '',
  audience jsonb not null default '[]' check (jsonb_typeof(audience) = 'array'), -- [] is everyone; [{"p":"As","s":[12]},{"p":"Sa","h":[1,7]}] must all match
  blocks jsonb not null default '[]' check (jsonb_typeof(blocks) = 'array'),     -- [{"when":[...same rules],"text":"..."}]
  status text not null default 'draft' check (status in ('draft','approved','sent')),
  created_at timestamptz not null default now()
);
create table public.newsletter_sends (
  newsletter_id uuid not null references public.newsletters on delete cascade,
  person_id uuid not null references public.people on delete cascade,
  sent_at timestamptz, error text,
  primary key (newsletter_id, person_id)
);
create index on public.newsletter_sends (person_id);
alter table public.newsletters enable row level security;
alter table public.newsletter_sends enable row level security;
revoke all on public.newsletters, public.newsletter_sends from anon, authenticated;
grant select, insert, update, delete on public.newsletters to authenticated;
grant select on public.newsletter_sends to authenticated;
create policy admin_all on public.newsletters for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy admin_read on public.newsletter_sends for select to authenticated using ((select private.is_admin()));

create function public.chart_matches(chart jsonb, rules jsonb) returns boolean language sql immutable set search_path = '' as $$
  select not exists (select 1 from jsonb_array_elements(rules) r where not coalesce(
    (not r ? 's' or r->'s' @> (chart->(r->>'p')->'s')) and (not r ? 'h' or r->'h' @> (chart->(r->>'p')->'h')), false)) $$;

-- runs as whoever calls it, so only the admin or the server gets anyone back
create function public.newsletter_audience(p_rules jsonb) returns table (person_id uuid, name text, email text, chart jsonb) language sql stable set search_path = '' as $$
  select p.id, p.name, p.email, b.chart from public.people p
  join lateral (select chart from public.bookings where person_id = p.id order by created_at desc limit 1) b on true
  where p.news_ok_at is not null and public.chart_matches(b.chart, p_rules) $$;

create function public.unsubscribe(p_token uuid) returns boolean language sql set search_path = '' as $$
  with u as (update public.people set news_ok_at = null, offers_ok = false where unsubscribe_token = p_token returning 1) select exists (select 1 from u) $$;

revoke all on function public.chart_matches(jsonb,jsonb), public.newsletter_audience(jsonb), public.unsubscribe(uuid) from public, anon, authenticated;
grant execute on function public.chart_matches(jsonb,jsonb), public.newsletter_audience(jsonb) to authenticated, service_role;
grant execute on function public.unsubscribe(uuid) to service_role;
