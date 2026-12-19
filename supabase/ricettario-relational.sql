-- Ricettario v22: relational catalog, anonymous by explicit design.
-- Run before ricettario-cutover.sql; only prefixed objects are touched.
begin;
create table public.ricettario_catalog_meta (
 id smallint primary key check(id=1), revision bigint not null default 0,
 touch boolean not null default false, updated_at timestamptz not null default now()
);
insert into public.ricettario_catalog_meta(id) values(1);
create table public.ricettario_recipe_ids (
 id text primary key check(id ~ '^[a-zA-Z0-9_-]+$'), removed boolean not null default false
);
create table public.ricettario_recipes (
 id text primary key references public.ricettario_recipe_ids(id) on delete cascade,
 title text not null check(length(btrim(title))>0), description text not null,
 diet text not null check(diet in ('Vegana','Vegetariana','Onnivora','Altro')),
 difficulty text not null check(difficulty in ('Facile','Media','Difficile')),
 servings integer not null check(servings between 1 and 100),
 prep integer not null check(prep between 0 and 9999),
 cook integer not null check(cook between 0 and 9999),
 rest integer not null check(rest between 0 and 9999),
 image text not null, ingredients jsonb not null check(jsonb_typeof(ingredients)='array' and jsonb_array_length(ingredients)>0),
 steps jsonb not null check(jsonb_typeof(steps)='array' and jsonb_array_length(steps)>0),
 tips jsonb not null check(jsonb_typeof(tips)='array'),
 ahead text not null, "createdAt" text not null, "glutenFree" boolean,
 "servingsMax" integer check("servingsMax" between servings and 100),
 "servingLabel" text, "cookMax" integer check("cookMax" between cook and 9999),
 "restMax" integer check("restMax" between rest and 9999)
);
create table public.ricettario_categories (name text primary key);
insert into public.ricettario_categories(name) values ('Antipasto'),('Primo'),('Secondo'),('Contorno'),('Piatto unico'),('Dessert'),('Colazione'),('Snack'),('Bevanda'),('Preparazione di base'),('Altro');
create table public.ricettario_recipe_categories (
 recipe_id text references public.ricettario_recipes(id) on delete cascade,
 category text references public.ricettario_categories(name), position integer not null check(position>=1),
 primary key(recipe_id,category), unique(recipe_id,position)
);
create index ricettario_category_lookup on public.ricettario_recipe_categories(category);
create table public.ricettario_favorites (recipe_id text primary key references public.ricettario_recipe_ids(id));
create table public.ricettario_menus (id text primary key check(id ~ '^[a-zA-Z0-9_-]+$'), name text not null check(length(btrim(name)) between 1 and 100), serve text not null check(serve='' or serve ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'));
create table public.ricettario_menu_recipes (
 menu_id text references public.ricettario_menus(id) on delete cascade,
 recipe_id text references public.ricettario_recipe_ids(id), portions integer not null check(portions between 1 and 100),
 position integer not null check(position>=1), primary key(menu_id,recipe_id), unique(menu_id,position)
);
create index ricettario_menu_recipe_lookup on public.ricettario_menu_recipes(recipe_id);
create table public.ricettario_shopping_entries (recipe_id text primary key references public.ricettario_recipe_ids(id), portions integer not null check(portions between 1 and 100));
create table public.ricettario_shopping_manual (id text primary key check(id ~ '^[a-zA-Z0-9_-]+$'), name text not null check(length(btrim(name)) between 1 and 200), quantity text not null check(length(quantity)<=100));
create table public.ricettario_shopping_checks (key text primary key, signature text not null);
-- Frozen migration input, never used for ordinary catalog reads.
create table public.ricettario_legacy_seed (id smallint primary key check(id=1), recipes jsonb not null check(jsonb_typeof(recipes)='array'));
do $$
declare t text;
begin
 foreach t in array array['ricettario_recipe_ids','ricettario_recipes','ricettario_recipe_categories','ricettario_favorites','ricettario_menus','ricettario_menu_recipes','ricettario_shopping_entries','ricettario_shopping_manual','ricettario_shopping_checks'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public, anon, authenticated',t);
  execute format('grant select,insert,update,delete on public.%I to anon',t);
  execute format('create policy ricettario_shared_access on public.%I for all to anon using (true) with check (true)',t);
 end loop;
 foreach t in array array['ricettario_categories','ricettario_legacy_seed','ricettario_catalog_meta'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public, anon, authenticated',t);
  execute format('grant select on public.%I to anon',t);
  execute format('create policy ricettario_shared_read on public.%I for select to anon using (true)',t);
 end loop;
end $$;
grant update(touch) on public.ricettario_catalog_meta to anon;
create policy ricettario_meta_touch on public.ricettario_catalog_meta for update to anon using(id=1) with check(id=1);
create function ricettario_private.on_catalog_meta_update() returns trigger language plpgsql security invoker set search_path='' as $$
begin new.revision:=old.revision+1; new.updated_at:=pg_catalog.now(); return new; end $$;
revoke all on function ricettario_private.on_catalog_meta_update() from public,anon,authenticated;
create trigger ricettario_meta_revision before update on public.ricettario_catalog_meta for each row execute function ricettario_private.on_catalog_meta_update();
create function ricettario_private.touch_catalog() returns trigger language plpgsql security invoker set search_path='' as $$
begin update public.ricettario_catalog_meta set touch=not touch where id=1; return null; end $$;
revoke all on function ricettario_private.touch_catalog() from public,anon,authenticated;
do $$ declare t text; begin
 foreach t in array array['ricettario_recipe_ids','ricettario_recipes','ricettario_categories','ricettario_recipe_categories','ricettario_favorites','ricettario_menus','ricettario_menu_recipes','ricettario_shopping_entries','ricettario_shopping_manual','ricettario_shopping_checks'] loop
  execute format('create trigger ricettario_catalog_touch before insert or update or delete on public.%I for each statement execute function ricettario_private.touch_catalog()',t);
 end loop;
end $$;

-- Snapshot is an API representation only; the rows above are authoritative.
create function public.ricettario_get_catalog() returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('revision',m.revision,'payload',jsonb_build_object(
 'version',1,
 'overrides',coalesce((select jsonb_agg(
    (to_jsonb(r)-array['glutenFree','servingsMax','servingLabel','cookMax','restMax']) ||
    jsonb_strip_nulls(jsonb_build_object('glutenFree',r."glutenFree",'servingsMax',r."servingsMax",'servingLabel',r."servingLabel",'cookMax',r."cookMax",'restMax',r."restMax")) ||
    jsonb_build_object('category',c.names->>0,'categories',c.names) order by r.id)
  from public.ricettario_recipes r join public.ricettario_recipe_ids i using(id)
  cross join lateral (select coalesce(jsonb_agg(rc.category order by rc.position),'["Altro"]'::jsonb) names from public.ricettario_recipe_categories rc where rc.recipe_id=r.id)c
  where not i.removed),'[]'::jsonb),
 'removed',coalesce((select jsonb_agg(id order by id) from public.ricettario_recipe_ids where removed),'[]'::jsonb),
 'favorites',coalesce((select jsonb_agg(f.recipe_id order by f.recipe_id) from public.ricettario_favorites f join public.ricettario_recipe_ids i on i.id=f.recipe_id where not i.removed),'[]'::jsonb),
 'menus',coalesce((select jsonb_agg(jsonb_build_object('id',n.id,'name',n.name,'serve',n.serve,'entries',coalesce((select jsonb_agg(jsonb_build_object('recipeId',e.recipe_id,'portions',e.portions) order by e.position) from public.ricettario_menu_recipes e where e.menu_id=n.id),'[]'::jsonb)) order by n.id) from public.ricettario_menus n),'[]'::jsonb),
 'shopping',jsonb_build_object(
 'entries',coalesce((select jsonb_agg(jsonb_build_object('recipeId',recipe_id,'portions',portions) order by recipe_id) from public.ricettario_shopping_entries),'[]'::jsonb),
 'manual',coalesce((select jsonb_agg(to_jsonb(s) order by id) from public.ricettario_shopping_manual s),'[]'::jsonb),
 'checked',coalesce((select jsonb_object_agg(key,signature) from public.ricettario_shopping_checks),'{}'::jsonb)
 ))) from public.ricettario_catalog_meta m where m.id=1
$$;

create function public.ricettario_apply_catalog(expected_revision bigint,payload jsonb) returns jsonb language plpgsql volatile security invoker set search_path='' as $$
declare rev bigint; r jsonb; m jsonb;
begin
 select revision into rev from public.ricettario_catalog_meta where id=1 for update;
 if rev is distinct from expected_revision then return null; end if;
 if payload->'version' is distinct from '1'::jsonb or octet_length(payload::text)>2000000
 or jsonb_typeof(payload->'overrides') is distinct from 'array' or jsonb_typeof(payload->'removed') is distinct from 'array'
 or jsonb_typeof(payload->'favorites') is distinct from 'array' or jsonb_typeof(payload->'menus') is distinct from 'array'
 or jsonb_typeof(payload->'shopping'->'entries') is distinct from 'array'
 or jsonb_typeof(payload->'shopping'->'manual') is distinct from 'array'
 or jsonb_typeof(payload->'shopping'->'checked') is distinct from 'object' then raise exception 'Invalid catalog'; end if;
 -- Stable IDs retain menu/shopping references even when a recipe was deleted.
 insert into public.ricettario_recipe_ids(id)
 select id from (
 select x->>'id' id from jsonb_array_elements(payload->'overrides') x
 union select jsonb_array_elements_text(payload->'removed')
 union select jsonb_array_elements_text(payload->'favorites')
 union select e->>'recipeId' from jsonb_array_elements(payload->'menus') n cross join lateral jsonb_array_elements(n->'entries') e
 union select e->>'recipeId' from jsonb_array_elements(payload->'shopping'->'entries') e
 ) ids on conflict do nothing;
 update public.ricettario_recipe_ids i set removed=(i.id in (select jsonb_array_elements_text(payload->'removed'))) where i.removed is distinct from (i.id in (select jsonb_array_elements_text(payload->'removed')));
 -- Delete no longer active recipes only under the revision lock; preserve tombstones/IDs.
 delete from public.ricettario_recipes where id not in (select x->>'id' from jsonb_array_elements(payload->'overrides') x);
 insert into public.ricettario_recipes
 select x.* from jsonb_populate_recordset(null::public.ricettario_recipes,payload->'overrides') x
 on conflict(id) do update set title=excluded.title,description=excluded.description,diet=excluded.diet,difficulty=excluded.difficulty,
 servings=excluded.servings,prep=excluded.prep,cook=excluded.cook,rest=excluded.rest,image=excluded.image,
 ingredients=excluded.ingredients,steps=excluded.steps,tips=excluded.tips,ahead=excluded.ahead,"createdAt"=excluded."createdAt",
 "glutenFree"=excluded."glutenFree","servingsMax"=excluded."servingsMax","servingLabel"=excluded."servingLabel","cookMax"=excluded."cookMax","restMax"=excluded."restMax"
 where ricettario_recipes.* is distinct from excluded.*;
 -- Ordered relationships; only replace a recipe's categories when changed.
 for r in select * from jsonb_array_elements(payload->'overrides') loop
  if coalesce(r->'categories',jsonb_build_array(r->'category')) is distinct from
    (select jsonb_agg(category order by position) from public.ricettario_recipe_categories where recipe_id=r->>'id') then
   delete from public.ricettario_recipe_categories where recipe_id=r->>'id';
   insert into public.ricettario_recipe_categories(recipe_id,category,position)
   select r->>'id',c.value,c.ordinality::integer from jsonb_array_elements_text(coalesce(r->'categories',jsonb_build_array(r->'category'))) with ordinality c;
  end if;
 end loop;
 delete from public.ricettario_favorites where recipe_id not in (select jsonb_array_elements_text(payload->'favorites'));
 insert into public.ricettario_favorites select jsonb_array_elements_text(payload->'favorites') on conflict do nothing;
 delete from public.ricettario_menus where id not in (select x->>'id' from jsonb_array_elements(payload->'menus') x);
 for m in select * from jsonb_array_elements(payload->'menus') loop
  insert into public.ricettario_menus values(m->>'id',m->>'name',m->>'serve') on conflict(id) do update set name=excluded.name,serve=excluded.serve where ricettario_menus.* is distinct from excluded.*;
  if m->'entries' is distinct from (select coalesce(jsonb_agg(jsonb_build_object('recipeId',recipe_id,'portions',portions) order by position),'[]'::jsonb) from public.ricettario_menu_recipes where menu_id=m->>'id') then
   delete from public.ricettario_menu_recipes where menu_id=m->>'id';
   insert into public.ricettario_menu_recipes select m->>'id',e.value->>'recipeId',(e.value->>'portions')::integer,e.ordinality::integer from jsonb_array_elements(m->'entries') with ordinality e;
  end if;
 end loop;
 delete from public.ricettario_shopping_entries where recipe_id not in (select x->>'recipeId' from jsonb_array_elements(payload->'shopping'->'entries') x);
 insert into public.ricettario_shopping_entries select x->>'recipeId',(x->>'portions')::integer from jsonb_array_elements(payload->'shopping'->'entries') x on conflict(recipe_id) do update set portions=excluded.portions where ricettario_shopping_entries.portions is distinct from excluded.portions;
 delete from public.ricettario_shopping_manual where id not in (select x->>'id' from jsonb_array_elements(payload->'shopping'->'manual') x);
 insert into public.ricettario_shopping_manual select x.* from jsonb_populate_recordset(null::public.ricettario_shopping_manual,payload->'shopping'->'manual') x on conflict(id) do update set name=excluded.name,quantity=excluded.quantity where ricettario_shopping_manual.* is distinct from excluded.*;
 delete from public.ricettario_shopping_checks where key not in (select jsonb_object_keys(payload->'shopping'->'checked'));
 insert into public.ricettario_shopping_checks select key,value from jsonb_each_text(payload->'shopping'->'checked') on conflict(key) do update set signature=excluded.signature where ricettario_shopping_checks.signature is distinct from excluded.signature;
 return public.ricettario_get_catalog();
end $$;
revoke all on function public.ricettario_get_catalog() from public,anon,authenticated;
revoke all on function public.ricettario_apply_catalog(bigint,jsonb) from public,anon,authenticated;
grant execute on function public.ricettario_get_catalog(),public.ricettario_apply_catalog(bigint,jsonb) to anon;
notify pgrst,'reload schema';
commit;
