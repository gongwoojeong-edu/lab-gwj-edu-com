import type { TranslationAiReview } from "@/lib/translationAiReview";
import { isTranslationCopySuspect } from "@/lib/translationCopySuspicion";

export type TranslationReviewGroup = "needs_review" | "looks_good" | "uncertain" | "unreviewed";
export type TranslationReviewFilter = "all" | TranslationReviewGroup | "copy_suspect";

export interface TranslationReviewInboxItem {
  aiReview?: Pick<TranslationAiReview, "status" | "reason"> | null;
  /** 정답 해석과의 글자 일치율(0~1). 정답·학생 해석이 없으면 null */
  copySimilarity?: number | null;
  attempt_no?: number;
  submit_count?: number;
  feedback_count?: number;
  manual_copy_suspect?: boolean;
  /** 해석 과정 확인 질문 상태. 질문을 보내지 않았으면 비어 있다. */
  process_check?: "waiting" | "answered" | null;
}

/** 수동 지정은 재학습도 허용하며, 자동 판정의 첫 학습 제한은 유지한다. */
export function isCopySuspect(item: TranslationReviewInboxItem): boolean {
  return item.manual_copy_suspect === true || isFirstLearningCopySuspect(item);
}

/** 학생이 해석 과정 질문에 아직 답하지 않은 복붙 의심 제출. 복붙 의심함과 개수는 이 기준을 쓴다. */
export function isOpenCopySuspect(item: TranslationReviewInboxItem): boolean {
  return isCopySuspect(item) && item.process_check !== "answered";
}

/** 학생이 답한 복붙 의심 제출은 복붙 의심함을 떠나 양호함(승인가능 판단 대상)으로 옮긴다. 승인은 선생님이 한다. */
export function isAnsweredCopySuspect(item: TranslationReviewInboxItem): boolean {
  return isCopySuspect(item) && item.process_check === "answered";
}

/** 첫 학습 제출만 참고 표시. 회독별 번호가 1로 돌아가도 전체 이력으로 재학습을 제외한다. */
export function isFirstLearningCopySuspect(item: TranslationReviewInboxItem): boolean {
  return item.attempt_no === 1
    && item.submit_count === 1
    && item.feedback_count === 0
    && isTranslationCopySuspect(item.copySimilarity);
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

export const TRANSLATION_REVIEW_FILTER_LABELS: Record<Exclude<TranslationReviewFilter, "all">, string> = {
  ...TRANSLATION_REVIEW_GROUP_LABELS,
  copy_suspect: "복붙 의심",
};

/** 분류 결과가 없거나 기술 오류로 실패한 제출은 미검수함에 남긴다. */
export function getTranslationReviewGroup(item: TranslationReviewInboxItem): TranslationReviewGroup {
  if (isAnsweredCopySuspect(item)) return "looks_good";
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
  if (filter === "copy_suspect") {
    return items.filter(isOpenCopySuspect);
  }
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

export function countTranslationCopySuspects(items: TranslationReviewInboxItem[]): number {
  return items.filter(isOpenCopySuspect).length;
}
