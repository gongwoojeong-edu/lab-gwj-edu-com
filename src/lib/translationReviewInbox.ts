import type { TranslationAiReview } from "@/lib/translationAiReview";

export type TranslationReviewGroup = "needs_review" | "looks_good" | "uncertain" | "unreviewed";
export type TranslationReviewFilter = "all" | TranslationReviewGroup;

export interface TranslationReviewInboxItem {
  aiReview?: Pick<TranslationAiReview, "status" | "reason"> | null;
}

export const TRANSLATION_REVIEW_GROUPS: TranslationReviewGroup[] = [
  "needs_review",
  "looks_good",
  "uncertain",
  "unreviewed",
];

export const TRANSLATION_REVIEW_GROUP_LABELS: Record<TranslationReviewGroup, string> = {
  needs_review: "검토 필요",
  looks_good: "대체로 양호",
  uncertain: "판단 불가",
  unreviewed: "미검수",
};

/** 분류 결과가 없거나 기술 오류로 실패한 제출은 미검수함에 남긴다. */
export function getTranslationReviewGroup(item: TranslationReviewInboxItem): TranslationReviewGroup {
  const status = item.aiReview?.status;
  return status === "needs_review" || status === "looks_good" || status === "uncertain"
    ? status
    : "unreviewed";
}

export function filterTranslationReviewInbox<T extends TranslationReviewInboxItem>(
  items: T[],
  filter: TranslationReviewFilter,
): T[] {
  if (filter === "all") return items;
  return items.filter((item) => getTranslationReviewGroup(item) === filter);
}

export function countTranslationReviewGroups(
  items: TranslationReviewInboxItem[],
): Record<TranslationReviewGroup, number> {
  const counts: Record<TranslationReviewGroup, number> = {
    needs_review: 0,
    looks_good: 0,
    uncertain: 0,
    unreviewed: 0,
  };
  items.forEach((item) => { counts[getTranslationReviewGroup(item)] += 1; });
  return counts;
}
