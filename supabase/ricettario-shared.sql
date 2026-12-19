-- Ricettario Del Boccia: shared, deliberately anonymous collection.
-- No project-wide grants or settings, and no changes to existing Quiz objects.
begin;
create schema if not exists ricettario_private;
revoke all on schema ricettario_private from public, anon, authenticated;

create table public.ricettario_shared_state (
  id smallint primary key default 1 check (id = 1),
  revision bigint not null default 0 check (revision >= 0),
  updated_at timestamptz not null default now(),
  payload jsonb not null default '{"version":1,"overrides":[],"removed":[],"favorites":[],"menus":[],"shopping":{"entries":[],"manual":[],"checked":{}}}'::jsonb,
  constraint ricettario_payload_shape check (
    jsonb_typeof(payload) = 'object'
    and payload ?& array['version','overrides','removed','favorites','menus','shopping']
    and payload->'version' = '1'::jsonb
    and jsonb_typeof(payload->'overrides') = 'array'
    and jsonb_typeof(payload->'removed') = 'array'
    and jsonb_typeof(payload->'favorites') = 'array'
    and jsonb_typeof(payload->'menus') = 'array'
    and jsonb_typeof(payload->'shopping') = 'object'
    and (payload->'shopping') ?& array['entries','manual','checked']
    and jsonb_typeof(payload->'shopping'->'entries') = 'array'
    and jsonb_typeof(payload->'shopping'->'manual') = 'array'
    and jsonb_typeof(payload->'shopping'->'checked') = 'object'
    and octet_length(payload::text) <= 2000000
  )
);
alter table public.ricettario_shared_state enable row level security;
revoke all on table public.ricettario_shared_state from public, anon, authenticated;
grant select (id, revision, updated_at, payload) on public.ricettario_shared_state to anon;
grant update (payload) on public.ricettario_shared_state to anon;
create policy ricettario_anonymous_read on public.ricettario_shared_state
  for select to anon using (id = 1);
create policy ricettario_anonymous_update on public.ricettario_shared_state
  for update to anon using (id = 1) with check (id = 1);

create function ricettario_private.on_shared_update()
returns trigger language plpgsql security invoker set search_path = ''
as $$
begin
  new.revision := old.revision + 1;
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;
revoke execute on function ricettario_private.on_shared_update() from public, anon, authenticated;
create trigger ricettario_bump_revision before update on public.ricettario_shared_state
  for each row execute function ricettario_private.on_shared_update();
insert into public.ricettario_shared_state (id) values (1);
notify pgrst, 'reload schema';
commit;
