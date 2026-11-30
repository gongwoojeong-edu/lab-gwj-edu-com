DO $migration$
DECLARE definition text; old_statement text := ' DELETE FROM public.class_review_items WHERE id=ANY(p_ids) AND NOT(user_id=ANY(p_student_ids));';
BEGIN
 SELECT pg_get_functiondef('public.complete_class_review_attendance(uuid[],uuid[])'::regprocedure) INTO definition;
 IF strpos(definition, old_statement) = 0 THEN RAISE EXCEPTION 'Expected attendance cleanup statement not found'; END IF;
 definition := replace(definition, old_statement, ' -- Unselected students stay open in the class box, with their existing memo and approval link.');
 EXECUTE definition;
END;
$migration$;