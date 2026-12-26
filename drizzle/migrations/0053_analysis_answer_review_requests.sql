ALTER TABLE public.analysis_skip_requests ADD COLUMN request_kind text NOT NULL DEFAULT 'skip', ADD COLUMN student_note text;
CREATE OR REPLACE FUNCTION public.validate_analysis_request_details() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF NEW.request_kind NOT IN ('skip','review') THEN RAISE EXCEPTION '잘못된 요청 종류입니다.'; END IF;
 IF NEW.request_kind='review' AND (length(btrim(coalesce(NEW.student_note,'')))=0 OR length(NEW.student_note)>1000) THEN RAISE EXCEPTION '검토 이유를 1~1000자로 입력해 주세요.'; END IF;
 IF TG_OP='UPDATE' THEN
  IF NEW.user_id IS DISTINCT FROM OLD.user_id OR NEW.sentence_id IS DISTINCT FROM OLD.sentence_id OR NEW.request_kind IS DISTINCT FROM OLD.request_kind OR NEW.student_note IS DISTINCT FROM OLD.student_note THEN RAISE EXCEPTION '등록된 요청 내용은 변경할 수 없습니다.'; END IF;
  IF NEW.request_kind='review' AND NEW.status IN ('approved','rejected') AND (length(btrim(coalesce(NEW.review_note,'')))=0 OR length(NEW.review_note)>1000) THEN RAISE EXCEPTION '검토 답변을 1~1000자로 입력해 주세요.'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER validate_analysis_request_details BEFORE INSERT OR UPDATE ON public.analysis_skip_requests FOR EACH ROW EXECUTE FUNCTION public.validate_analysis_request_details();
CREATE OR REPLACE FUNCTION public.apply_analysis_skip_request_approval() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NEW.request_kind='skip' AND NEW.status='approved' AND OLD.status='pending' THEN
  INSERT INTO public.skeleton_check_attempts(user_id,sentence_id,wrong_count,passed_at,updated_at) VALUES(NEW.user_id,NEW.sentence_id,0,now(),now())
  ON CONFLICT(user_id,sentence_id) DO UPDATE SET passed_at=EXCLUDED.passed_at,updated_at=EXCLUDED.updated_at;
 END IF;
 RETURN NEW;
END $$;
COMMENT ON COLUMN public.analysis_skip_requests.request_kind IS 'skip grants teacher-approved bypass; review records an answer-key dispute without bypass';
COMMENT ON COLUMN public.analysis_skip_requests.student_note IS 'Student explanation for an analysis answer-key review';