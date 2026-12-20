-- Separate append-only journal: old catalog clients cannot overwrite votes or history.
create table public.ricettario_activity_events (
 sequence bigint generated always as identity unique,
 event_id uuid primary key,
 recipe_id text not null references public.ricettario_recipe_ids(id) on delete cascade,
 kind text not null check (kind in ('tried','boccia','letizia','cook','photo_add','photo_remove')),
 value boolean,
 photo_id uuid,
 caption text check(length(caption)<=180),
 recorded_at timestamptz not null default now(),
 check ((kind in ('tried','boccia','letizia') and value is not null and photo_id is null and caption is null)
 or (kind='cook' and value is null and photo_id is null and caption is null)
 or (kind in ('photo_add','photo_remove') and photo_id is not null and value is null))
);
create index ricettario_activity_recipe on public.ricettario_activity_events(recipe_id);
alter table public.ricettario_activity_events enable row level security;
revoke all on public.ricettario_activity_events from public,anon,authenticated;
grant select on public.ricettario_activity_events to anon;
grant insert(event_id,recipe_id,kind,value) on public.ricettario_activity_events to anon;
grant usage on sequence public.ricettario_activity_events_sequence_seq to anon;
create policy ricettario_activity_read on public.ricettario_activity_events for select to anon using (true);
create policy ricettario_activity_write on public.ricettario_activity_events for insert to anon
 with check (kind in ('tried','boccia','letizia','cook'));
insert into public.ricettario_activity_events(event_id,recipe_id,kind,value)
 select gen_random_uuid(), f.recipe_id, 'tried', true
 from public.ricettario_favorites f join public.ricettario_recipe_ids i on i.id=f.recipe_id
 where not i.removed;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('ricettario-photos','ricettario-photos',true,700000,array['image/jpeg']);
grant select,insert on public.ricettario_activity_events to service_role;
grant usage on sequence public.ricettario_activity_events_sequence_seq to service_role;
