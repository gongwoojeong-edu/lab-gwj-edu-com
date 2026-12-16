CREATE INDEX IF NOT EXISTS sentence_approvals_held_learning_scope_idx
  ON public.sentence_approvals (user_id, sentence_id, assignment_id, held_teacher_id)
  WHERE status = 'held';

CREATE INDEX IF NOT EXISTS sentence_approvals_approver_learning_scope_idx
  ON public.sentence_approvals (user_id, sentence_id, assignment_id, approved_by)
  WHERE approved_by IS NOT NULL;

ALTER POLICY teacher_learning_scope ON public.sentence_approvals
  USING (
    public.can_read_learning_student(user_id)
    OR (status = 'held' AND held_teacher_id = (select auth.uid()))
  );

ALTER POLICY teacher_learning_scope ON public.sentence_translations
  USING (
    public.can_read_learning_student(user_id)
    OR EXISTS (
      SELECT 1
      FROM public.sentence_approvals a
      WHERE a.user_id = sentence_translations.user_id
        AND a.sentence_id = sentence_translations.sentence_id
        AND a.status = 'held'
        AND a.held_teacher_id = (select auth.uid())
    )
  );

ALTER POLICY teacher_learning_scope ON public.sentence_progress
  USING (
    public.can_read_learning_student(user_id)
    OR EXISTS (
      SELECT 1
      FROM public.sentence_approvals a
      WHERE a.user_id = sentence_progress.user_id
        AND a.sentence_id = sentence_progress.sentence_id
        AND a.assignment_id IS NOT DISTINCT FROM sentence_progress.assignment_id
        AND (
          (a.status = 'held' AND a.held_teacher_id = (select auth.uid()))
          OR a.approved_by = (select auth.uid())
        )
    )
  );

ALTER POLICY teacher_learning_scope ON public.translation_ai_reviews
  USING (
    public.can_read_learning_student(user_id)
    OR EXISTS (
      SELECT 1
      FROM public.sentence_approvals a
      WHERE a.id = translation_ai_reviews.approval_id
        AND a.status = 'held'
        AND a.held_teacher_id = (select auth.uid())
    )
  );

ALTER POLICY "staff read scoped translation ai reviews" ON public.translation_ai_reviews
  USING (
    public.has_role((select auth.uid()), 'admin'::public.app_role)
    OR (
      public.has_role((select auth.uid()), 'teacher'::public.app_role)
      AND (
        EXISTS (
          SELECT 1
          FROM public.student_profiles sp
          WHERE sp.user_id = translation_ai_reviews.user_id
            AND (sp.teacher_id = (select auth.uid()) OR sp.teacher_id IS NULL)
        )
        OR EXISTS (
          SELECT 1
          FROM public.sentence_approvals a
          WHERE a.id = translation_ai_reviews.approval_id
            AND a.status = 'held'
            AND a.held_teacher_id = (select auth.uid())
        )
      )
    )
  );

ALTER POLICY teacher_learning_scope ON public.pronoun_referent_ai_reviews
  USING (
    public.can_read_learning_student(user_id)
    OR EXISTS (
      SELECT 1
      FROM public.sentence_approvals a
      WHERE a.id = pronoun_referent_ai_reviews.approval_id
        AND a.status = 'held'
        AND a.held_teacher_id = (select auth.uid())
    )
  );