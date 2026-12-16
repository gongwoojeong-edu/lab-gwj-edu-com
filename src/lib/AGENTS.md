# Library rules

- Keep copy similarity and its threshold in `translationCopySuspicion.ts`; badges, filters and counts share `isFirstLearningCopySuspect` in `translationReviewInbox.ts`, requiring first attempt, one lifetime submission and no feedback, so coaching improvements are not flagged. AI review and approval remain independent.
