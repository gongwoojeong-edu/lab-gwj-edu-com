/** A saved staff decision is independent of mutable skeleton-attempt evidence. */
export function approvedSkipOutcome(reviewedAt: string | null | undefined, mode: string, requestKind = "skip") {
  if (!["skip", "review"].includes(requestKind) || !reviewedAt || mode === "regenerate") return null;
  return {
    ok: true, gate: true, skippedByTeacher: true, passed: true, passedAt: reviewedAt,
    requiredTotal: 0, wrongCount: 0, answers: null, unmet: null,
    unmetCount: 0, wrongOwnerIds: [],
  };
}