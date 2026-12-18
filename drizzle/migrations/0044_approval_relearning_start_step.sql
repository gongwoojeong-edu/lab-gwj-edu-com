ALTER TABLE public.sentence_approvals ADD COLUMN redo_start_step text;
ALTER TABLE public.sentence_approvals ADD CONSTRAINT sentence_approvals_redo_start_step_check CHECK (redo_start_step IS NULL OR redo_start_step IN ('pre','analysis','translation'));
COMMENT ON COLUMN public.sentence_approvals.redo_start_step IS 'Teacher-selected relearning start step; null preserves legacy learner choice.';