CREATE TABLE public.translation_process_checks (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 approval_id uuid NOT NULL UNIQUE REFERENCES public.sentence_approvals(id) ON DELETE CASCADE,
 user_id uuid NOT NULL,
 teacher_id uuid NOT NULL,
 sentence_id text NOT NULL,
 english text NOT NULL DEFAULT '',
 message text NOT NULL CHECK (length(message) BETWEEN 1 AND 2000),
 choices text[] NOT NULL CHECK (cardinality(choices) BETWEEN 2 AND 8),
 answers text[],
 student_note text,
 answered_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK ((answers IS NULL AND answered_at IS NULL) OR (cardinality(answers)>0 AND answered_at IS NOT NULL))
);
CREATE INDEX translation_process_checks_student_idx ON public.translation_process_checks(user_id, created_at, id);
CREATE INDEX translation_process_checks_teacher_idx ON public.translation_process_checks(teacher_id);
GRANT SELECT ON public.translation_process_checks TO authenticated;
GRANT ALL ON public.translation_process_checks TO service_role;
ALTER TABLE public.translation_process_checks ENABLE ROW LEVEL SECURITY;
CREATE POLICY translation_process_checks_read ON public.translation_process_checks FOR SELECT TO authenticated USING (
 user_id=auth.uid() OR public.has_role(auth.uid(),'admin') OR
 (public.has_role(auth.uid(),'teacher') AND (
 public.can_read_learning_student(user_id) OR EXISTS(SELECT 1 FROM public.sentence_approvals a WHERE a.id=approval_id AND a.held_teacher_id=auth.uid())
 ))
);
CREATE FUNCTION public.send_translation_process_check(p_approval_id uuid,p_message text,p_choices text[]) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE a public.sentence_approvals; result uuid; source_text text;
BEGIN
 IF auth.uid() IS NULL OR NOT (public.has_role(auth.uid(),'teacher') OR public.has_role(auth.uid(),'admin')) THEN RAISE EXCEPTION '선생님만 요청할 수 있습니다'; END IF;
 SELECT * INTO a FROM public.sentence_approvals WHERE id=p_approval_id;
 IF NOT FOUND OR NOT (public.can_read_learning_student(a.user_id) OR a.held_teacher_id=auth.uid()) THEN RAISE EXCEPTION '이 학생에게 요청할 권한이 없습니다'; END IF;
 IF p_message IS NULL OR length(trim(p_message)) NOT BETWEEN 1 AND 2000 OR p_choices IS NULL OR cardinality(p_choices) NOT BETWEEN 2 AND 8 OR EXISTS(SELECT 1 FROM unnest(p_choices) c WHERE c IS NULL OR length(trim(c)) NOT BETWEEN 1 AND 200) OR (SELECT count(DISTINCT c) FROM unnest(p_choices) c)<>cardinality(p_choices) THEN RAISE EXCEPTION '안내문과 서로 다른 선택지 2~8개를 입력해 주세요'; END IF;
 SELECT english INTO source_text FROM public.textbook_passages WHERE code=a.sentence_id LIMIT 1;
 INSERT INTO public.translation_process_checks(approval_id,user_id,teacher_id,sentence_id,english,message,choices)
 VALUES(a.id,a.user_id,auth.uid(),a.sentence_id,coalesce(source_text,''),trim(p_message),p_choices)
 ON CONFLICT(approval_id) DO NOTHING RETURNING id INTO result;
 IF result IS NULL THEN SELECT id INTO result FROM public.translation_process_checks WHERE approval_id=a.id; END IF;
 RETURN result;
END $$;
CREATE FUNCTION public.answer_translation_process_check(p_id uuid,p_answers text[],p_note text DEFAULT '') RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r public.translation_process_checks;
BEGIN
 SELECT * INTO r FROM public.translation_process_checks WHERE id=p_id FOR UPDATE;
 IF auth.uid() IS NULL OR NOT FOUND OR r.user_id<>auth.uid() THEN RAISE EXCEPTION '본인의 요청에만 답변할 수 있습니다'; END IF;
 IF r.answered_at IS NOT NULL THEN RAISE EXCEPTION '이미 답변을 제출했습니다'; END IF;
 IF p_answers IS NULL OR cardinality(p_answers)=0 OR NOT p_answers <@ r.choices OR EXISTS(SELECT 1 FROM unnest(p_answers) c WHERE c IS NULL) OR (SELECT count(DISTINCT c) FROM unnest(p_answers) c)<>cardinality(p_answers) OR length(coalesce(p_note,''))>1000 THEN RAISE EXCEPTION '선택지를 한 개 이상 골라 주세요'; END IF;
 UPDATE public.translation_process_checks SET answers=p_answers,student_note=trim(coalesce(p_note,'')),answered_at=now() WHERE id=p_id;
END $$;
REVOKE ALL ON FUNCTION public.send_translation_process_check(uuid,text,text[]), public.answer_translation_process_check(uuid,text[],text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.send_translation_process_check(uuid,text,text[]),public.answer_translation_process_check(uuid,text[],text) TO authenticated;
ALTER PUBLICATION supabase_realtime ADD TABLE public.translation_process_checks;