ALTER TABLE public.word_learning_skip_requests
  ADD COLUMN activity_id text,
  ADD COLUMN word_set text[],
  ADD CONSTRAINT word_learning_skip_requests_word_set_check
    CHECK (word_set IS NULL OR (cardinality(word_set) > 0 AND word_set[1] = word)),
  ADD CONSTRAINT word_learning_skip_requests_single_word_check
    CHECK (word_set IS NULL OR scope <> 'single' OR cardinality(word_set) = 1);

DROP INDEX public.word_learning_skip_requests_one_pending;
DROP INDEX public.word_learning_skip_requests_student_latest;

CREATE UNIQUE INDEX word_learning_skip_requests_one_pending
  ON public.word_learning_skip_requests (user_id, sentence_id, activity_id, word, stage, scope, word_set)
  WHERE status = 'pending';
CREATE INDEX word_learning_skip_requests_student_latest
  ON public.word_learning_skip_requests (user_id, sentence_id, activity_id, requested_at DESC, id DESC);