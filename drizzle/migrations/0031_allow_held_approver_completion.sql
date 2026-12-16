ALTER POLICY teacher_learning_scope ON public.sentence_approvals
  USING (
    public.can_read_learning_student(user_id)
    OR (status = 'held' AND held_teacher_id = (select auth.uid()))
    OR approved_by = (select auth.uid())
  );