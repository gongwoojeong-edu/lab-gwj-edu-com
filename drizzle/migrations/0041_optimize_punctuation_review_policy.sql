DROP POLICY "Staff read punctuation AI reviews" ON public.punctuation_ai_reviews;
CREATE POLICY "Staff read punctuation AI reviews"
ON public.punctuation_ai_reviews FOR SELECT TO authenticated
USING ((select public.has_role((select auth.uid()), 'admin'::public.app_role)) OR (select public.has_role((select auth.uid()), 'teacher'::public.app_role)));