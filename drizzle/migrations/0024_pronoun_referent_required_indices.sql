CREATE OR REPLACE FUNCTION public.pronoun_referent_required_indices(_sentence_id text)
RETURNS SETOF integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT DISTINCT pr.word_index
  FROM public.pronoun_referents pr
  JOIN public.user_roles ur ON ur.user_id = pr.user_id AND ur.role = 'admin'::public.app_role
  WHERE pr.sentence_id = _sentence_id
    AND pr.kind <> 'non_pronoun'
    AND auth.uid() IS NOT NULL
$$;
REVOKE ALL ON FUNCTION public.pronoun_referent_required_indices(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.pronoun_referent_required_indices(text) TO authenticated, service_role;