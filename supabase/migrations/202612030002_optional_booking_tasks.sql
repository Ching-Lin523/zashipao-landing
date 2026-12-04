-- Remove only the nonempty-task guard; preserve deployed booking and task logic.
begin;
do $migration$
declare signature text; definition text;
begin
  foreach signature in array array['public.book_session(uuid,bigint[])','public.update_booking_tasks(uuid,bigint[])'] loop
    definition := pg_get_functiondef(signature::regprocedure);
    definition := replace(definition, 'if coalesce(cardinality(v_ids), 0) = 0 and v_session.creator_id is distinct from v_user then raise exception ''TASKS_REQUIRED''; end if;', '');
    definition := replace(definition, 'if coalesce(cardinality(v_ids), 0) = 0 then raise exception ''TASKS_REQUIRED''; end if;', '');
    if position('TASKS_REQUIRED' in definition) > 0 then raise exception 'Unexpected task validation in %, review before updating', signature; end if;
    execute definition;
  end loop;
end;
$migration$;
commit;
