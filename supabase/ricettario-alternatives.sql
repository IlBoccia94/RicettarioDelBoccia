-- Extend the append-only Ricettario journal, without changing catalog rows.
alter table public.ricettario_activity_events
 add column ingredient_key text,
 add column alternative_id uuid,
 add column alternative_name text,
 add column alternative_quantity text,
 add column alternative_note text;

alter table public.ricettario_activity_events
 drop constraint ricettario_activity_events_kind_check,
 drop constraint ricettario_activity_events_check,
 add constraint ricettario_activity_events_kind_check check (kind in ('tried','boccia','letizia','cook','photo_add','photo_remove','alternative_set','alternative_remove')),
 add constraint ricettario_activity_events_check check (
   ((kind in ('tried','boccia','letizia') and value is not null and photo_id is null and caption is null)
     or (kind='cook' and value is null and photo_id is null and caption is null)
     or (kind in ('photo_add','photo_remove') and photo_id is not null and value is null))
    and ingredient_key is null and alternative_id is null and alternative_name is null and alternative_quantity is null and alternative_note is null
   or (
     kind in ('alternative_set','alternative_remove')
     and value is null and photo_id is null and caption is null
     and ingredient_key is not null and length(btrim(ingredient_key)) between 1 and 500
     and alternative_id is not null
     and (
       (kind='alternative_set' and alternative_name is not null and length(btrim(alternative_name)) between 1 and 200
        and alternative_quantity is not null and length(alternative_quantity)<=100
        and alternative_note is not null and length(alternative_note)<=500)
       or (kind='alternative_remove' and alternative_name is null and alternative_quantity is null and alternative_note is null)
     )
   )
 );
grant insert(ingredient_key,alternative_id,alternative_name,alternative_quantity,alternative_note) on public.ricettario_activity_events to anon;
alter policy ricettario_activity_write on public.ricettario_activity_events
 with check (kind in ('tried','boccia','letizia','cook','alternative_set','alternative_remove'));
