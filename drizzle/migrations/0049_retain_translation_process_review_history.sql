ALTER TABLE public.translation_process_checks ADD COLUMN student_name text NOT NULL DEFAULT '학생';
ALTER POLICY translation_process_checks_read ON public.translation_process_checks USING (
 user_id=(select auth.uid()) OR (select public.has_role((select auth.uid()),'admin')) OR
 ((select public.has_role((select auth.uid()),'teacher')) AND (
 teacher_id=(select auth.uid()) OR public.can_read_learning_student(user_id) OR EXISTS(SELECT 1 FROM public.sentence_approvals a WHERE a.id=approval_id AND a.status='held' AND a.held_teacher_id=(select auth.uid()))
 ))
);
CREATE OR REPLACE FUNCTION public.send_translation_process_check(p_approval_id uuid,p_message text,p_choices text[]) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE a public.sentence_approvals; result uuid; source_text text; student_label text;
BEGIN
 IF auth.uid() IS NULL OR NOT (public.has_role(auth.uid(),'teacher') OR public.has_role(auth.uid(),'admin')) THEN RAISE EXCEPTION '선생님만 요청할 수 있습니다'; END IF;
 SELECT * INTO a FROM public.sentence_approvals WHERE id=p_approval_id;
 IF NOT FOUND THEN RAISE EXCEPTION '승인 문항을 찾을 수 없습니다'; END IF;
 IF NOT public.can_read_learning_student(a.user_id) AND NOT (a.status='held' AND a.held_teacher_id IS NOT DISTINCT FROM auth.uid()) THEN RAISE EXCEPTION '이 학생에게 요청할 권한이 없습니다'; END IF;
 IF p_message IS NULL OR length(trim(p_message)) NOT BETWEEN 1 AND 2000 OR p_choices IS NULL OR cardinality(p_choices) NOT BETWEEN 2 AND 8 OR EXISTS(SELECT 1 FROM unnest(p_choices) c WHERE c IS NULL OR length(trim(c)) NOT BETWEEN 1 AND 200) OR (SELECT count(DISTINCT c) FROM unnest(p_choices) c)<>cardinality(p_choices) THEN RAISE EXCEPTION '안내문과 서로 다른 선택지 2~8개를 입력해 주세요'; END IF;
 SELECT english INTO source_text FROM public.textbook_passages WHERE code=a.sentence_id LIMIT 1;
 SELECT coalesce(nullif(display_name,''),student_no,'학생') INTO student_label FROM public.student_profiles WHERE user_id=a.user_id;
 INSERT INTO public.translation_process_checks(approval_id,user_id,teacher_id,sentence_id,english,message,choices,student_name) VALUES(a.id,a.user_id,auth.uid(),a.sentence_id,coalesce(source_text,''),trim(p_message),p_choices,coalesce(student_label,'학생')) ON CONFLICT(approval_id) DO NOTHING RETURNING id INTO result;
 IF result IS NULL THEN SELECT id INTO result FROM public.translation_process_checks WHERE approval_id=a.id; END IF;
 RETURN result;
END $$;