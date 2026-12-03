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
