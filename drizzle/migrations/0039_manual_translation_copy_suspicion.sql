ALTER TABLE public.sentence_approvals ADD COLUMN manual_copy_suspect boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN public.sentence_approvals.manual_copy_suspect IS 'Teacher manual copy suspicion, independent of first-learning automatic similarity and approval status.';
CREATE FUNCTION public.guard_manual_copy_suspicion() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF (TG_OP = 'INSERT' AND NEW.manual_copy_suspect) OR (TG_OP = 'UPDATE' AND NEW.manual_copy_suspect IS DISTINCT FROM OLD.manual_copy_suspect) THEN
    IF coalesce(auth.role(), '') <> 'service_role' AND NOT (coalesce(public.has_role(auth.uid(), 'teacher'), false) OR coalesce(public.has_role(auth.uid(), 'admin'), false)) THEN
      RAISE EXCEPTION 'Only teachers can change manual copy suspicion' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.guard_manual_copy_suspicion() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.guard_manual_copy_suspicion() TO authenticated, service_role;
CREATE TRIGGER guard_manual_copy_suspicion BEFORE INSERT OR UPDATE OF manual_copy_suspect ON public.sentence_approvals FOR EACH ROW EXECUTE FUNCTION public.guard_manual_copy_suspicion();