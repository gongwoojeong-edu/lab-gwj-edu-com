# Library rules

- Approval referent review skips answer/master/AI reads when original-text candidates are absent, checking only designated indices for possible staff referent words; empty or failed scope reads must not pass. Punctuation summaries skip reads when scanPunctuation has no targets. Share these guards between individual and bulk approvals.

- Represent the whole previous-sentence situation as an outside referent using PREVIOUS_SENTENCE_SITUATION in pronounReferents.ts; share its Korean display label across student choices and teacher review so existing storage and AI prechecks remain compatible.

- Keep order-independent character-multiset copy similarity and its threshold in `translationCopySuspicion.ts`; automatic suspicion uses `isFirstLearningCopySuspect` (first attempt, one lifetime submission, no feedback), while badges, filters and counts share `isCopySuspect` to include teacher manual flags on any attempt. Persist manual flags per approval through `manualCopySuspicion.ts`; clearing a manual flag must not suppress automatic suspicion or change AI/approval status.
- Map saved owner progress to original words through `translationAnalysis.ts` and render it with `AnalysisLabeledText`; approval lists load only visible rows so analysis display does not restore a full-queue read.
- Keep bulk good approvals in `bulkGoodApprovals.ts`, reusing `approveSentenceRequest` per item after fresh referent review; submit only currently reviewed items, remove successes immediately, and retain unreviewed items and failures so partial batches never bypass review.

- Classify approval referent items through `referentReviewStatus` in pronounReferents.ts: correct items are hidden and pass without a teacher check, only wrong/unresolved ones gate approval; individual and bulk approvals share it via PronounReferentReview.
- Compute workbook bold marks for wrong referents/punctuation in `workbookEmphasisMeta.ts` (pure, reuses `referentReviewStatus`; admin punctuation rows win and only unkeyed AI-wrong marks qualify) and load them through `workbookEmphasis.ts`; every syntax workbook template renders originals via `emphasizeEnglishHtml` so print and approval never disagree on what is wrong.
- Auto-register unit print and material-view requests through unitCompletionRequests.ts on a first-learning final submission; it only creates pending requests and never approves, so teacher handling in the requests inbox stays the single approval path.
