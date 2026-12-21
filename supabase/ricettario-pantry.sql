-- Shared, append-only pantry journal. Same intentionally anonymous workspace as the recipe book.
-- Only this table is exposed; no Club42 permissions or data are changed.
begin;
create table if not exists public.ricettario_pantry_events (
  sequence bigint generated always as identity primary key,
  event_id uuid not null unique,
  item_key text not null check (char_length(item_key) between 1 and 200),
  kind text not null check (kind in ('set','remove')),
  name text check (name is null or char_length(btrim(name)) between 1 and 200),
  quantity text check (quantity is null or char_length(quantity)<=80),
  expires date,
  recorded_at timestamptz not null default now(),
  constraint ricettario_pantry_event_payload check (
    (kind='set' and name is not null) or
    (kind='remove' and name is null and quantity is null and expires is null)
  )
);
alter table public.ricettario_pantry_events enable row level security;
revoke all on public.ricettario_pantry_events from public, anon, authenticated;
grant select on public.ricettario_pantry_events to anon, authenticated;
grant insert (event_id,item_key,kind,name,quantity,expires) on public.ricettario_pantry_events to anon, authenticated;
create policy ricettario_pantry_read on public.ricettario_pantry_events for select to anon,authenticated using (true);
create policy ricettario_pantry_append on public.ricettario_pantry_events for insert to anon,authenticated with check (true);
commit;
