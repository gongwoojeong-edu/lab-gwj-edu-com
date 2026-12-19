export const TRANSLATION_REVIEW_STATUSES = ["needs_review", "looks_good", "uncertain"] as const;
export type TranslationReviewStatus = typeof TRANSLATION_REVIEW_STATUSES[number];

export interface TranslationReviewResult {
  status: TranslationReviewStatus;
  reason: string;
}

/** 모델 응답은 세 가지 분류와 짧은 한국어 이유만 허용한다. */
export function parseTranslationReviewContent(content: string): TranslationReviewResult {
  const cleaned = content.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  const parsed = JSON.parse(cleaned) as { status?: unknown; reason?: unknown };
  if (typeof parsed.status !== "string" || !TRANSLATION_REVIEW_STATUSES.includes(parsed.status as TranslationReviewStatus)) {
    throw new Error("Invalid translation review status");
  }
  if (typeof parsed.reason !== "string" || !parsed.reason.trim()) {
    throw new Error("Translation review reason is required");
  }
  return { status: parsed.status as TranslationReviewStatus, reason: parsed.reason.trim().slice(0, 300) };
}

/** 같은 제출의 성공 결과는 재사용해 중복 과금을 막고, 실패하거나 새 제출이면 다시 분류한다. */
export function canReuseTranslationReview(
  review: { source_submitted_at: string; status: string } | null,
  sourceSubmittedAt: string,
): boolean {
  return !!review && review.source_submitted_at === sourceSubmittedAt && review.status !== "failed";
}

/** 코칭 초안 4칸 — 승인창 코칭 입력란(approvalMemo)과 같은 항목. */
export const COACHING_DRAFT_KEYS = ["no_skipping", "no_guessing", "grammar_watch", "other"] as const;
export type CoachingDraftKey = typeof COACHING_DRAFT_KEYS[number];
export type CoachingDraft = Record<CoachingDraftKey, string>;
export const COACHING_DRAFT_MAX = 120;

export const emptyCoachingDraft = (): CoachingDraft => ({ no_skipping: "", no_guessing: "", grammar_watch: "", other: "" });

/**
 * 모델이 준 초안을 4칸으로 정리한다. 검토 필요가 아닌 제출에는 코칭을 붙이지 않는다
 * (양호·판단 불가 문장에 지적 문구가 들어가면 안 된다). 형식이 어긋난 값은 버린다.
 */
export function normalizeCoachingDraft(raw: unknown, status: string): CoachingDraft {
  const out = emptyCoachingDraft();
  if (status !== "needs_review" || !raw || typeof raw !== "object") return out;
  for (const key of COACHING_DRAFT_KEYS) {
    const value = (raw as Record<string, unknown>)[key];
    if (typeof value === "string") out[key] = value.replace(/\s+/g, " ").trim().slice(0, COACHING_DRAFT_MAX);
  }
  return out;
}

export function hasCoachingDraft(draft: Partial<CoachingDraft> | null | undefined): boolean {
  return !!draft && COACHING_DRAFT_KEYS.some((key) => typeof draft[key] === "string" && draft[key]!.trim() !== "");
}

/** 응답에서 분류와 코칭 초안을 함께 읽는다. 초안이 없거나 깨져도 분류는 유지한다. */
export function parseTranslationCoaching(content: string, status: string): CoachingDraft {
  try {
    const cleaned = content.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
    return normalizeCoachingDraft((JSON.parse(cleaned) as { coaching?: unknown }).coaching, status);
  } catch {
    return emptyCoachingDraft();
  }
}

/**
 * 초안이 아직 없는 기존 ‘검토 필요’ 결과에 한해, 선생님 요청으로 초안만 추가로 만든다.
 * 같은 제출에 이미 초안(빈 초안 포함)이 있으면 다시 만들지 않아 중복 과금을 막는다.
 */
export function shouldCreateCoachingOnly(
  review: { source_submitted_at: string; status: string; coaching?: unknown } | null,
  sourceSubmittedAt: string,
  requestedByStaff: boolean,
): boolean {
  return requestedByStaff
    && !!review
    && review.source_submitted_at === sourceSubmittedAt
    && review.status === "needs_review"
    && review.coaching == null;
}
