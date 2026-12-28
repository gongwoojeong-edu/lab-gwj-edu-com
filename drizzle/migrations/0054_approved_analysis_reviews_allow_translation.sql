CREATE OR REPLACE FUNCTION public.apply_analysis_skip_request_approval()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
BEGIN
 IF NEW.request_kind IN ('skip','review') AND NEW.status='approved' AND OLD.status='pending' THEN
  INSERT INTO public.skeleton_check_attempts(user_id,sentence_id,wrong_count,passed_at,updated_at) VALUES(NEW.user_id,NEW.sentence_id,0,now(),now())
  ON CONFLICT(user_id,sentence_id) DO UPDATE SET passed_at=EXCLUDED.passed_at,updated_at=EXCLUDED.updated_at;
 END IF;
 RETURN NEW;
END $function$;