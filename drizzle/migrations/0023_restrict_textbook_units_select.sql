DROP POLICY IF EXISTS textbook_units_select_authenticated ON public.textbook_units;
CREATE POLICY textbook_units_select_roles ON public.textbook_units FOR SELECT TO authenticated
USING (public.has_role(auth.uid(),'student'::app_role) OR public.has_role(auth.uid(),'teacher'::app_role) OR public.has_role(auth.uid(),'admin'::app_role));