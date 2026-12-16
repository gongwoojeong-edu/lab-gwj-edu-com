# Library rules

- Keep order-independent character-multiset copy similarity and its threshold in `translationCopySuspicion.ts`; badges, filters and counts share `isFirstLearningCopySuspect` in `translationReviewInbox.ts`, requiring first attempt, one lifetime submission and no feedback, so coaching improvements are not flagged. AI review and approval remain independent.
- Map saved owner progress to original words through `translationAnalysis.ts` and render it with `AnalysisLabeledText`; approval lists load only visible rows so analysis display does not restore a full-queue read.
- Keep bulk good approvals in `bulkGoodApprovals.ts`, reusing `approveSentenceRequest` per item after fresh referent review; remove successes immediately and retain failures for retry.
