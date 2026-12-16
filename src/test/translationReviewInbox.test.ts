import { describe, expect, it } from "vitest";
import {
  countTranslationCopySuspects,
  countTranslationReviewGroups,
  filterTranslationReviewInbox,
  getTranslationReviewGroup,
  isFirstLearningCopySuspect,
  isCopySuspect,
} from "@/lib/translationReviewInbox";

const rows = [
  { id: "review", aiReview: { status: "needs_review" as const, reason: "오역" } },
  { id: "good", aiReview: { status: "looks_good" as const, reason: null } },
  { id: "uncertain", aiReview: { status: "uncertain" as const, reason: null } },
  { id: "failed", aiReview: { status: "failed" as const, reason: "일시 오류" } },
  { id: "missing", aiReview: null },
  { id: "copy", aiReview: { status: "looks_good" as const, reason: null }, copySimilarity: 0.95, attempt_no: 1, submit_count: 1, feedback_count: 0 },
];

describe("AI 검수 승인대기함 분류", () => {
  it("수동 지정은 정답·일치율 없는 재학습도 필터와 개수에 포함하고 AI 분류는 유지한다", () => {
    const manual = { attempt_no: 3, submit_count: 3, feedback_count: 2, copySimilarity: null, manual_copy_suspect: true, aiReview: { status: "looks_good" as const, reason: null } };
    expect(isFirstLearningCopySuspect(manual)).toBe(false);
    expect(isCopySuspect(manual)).toBe(true);
    expect(filterTranslationReviewInbox([manual], "copy_suspect")).toEqual([manual]);
    expect(countTranslationCopySuspects([manual])).toBe(1);
    expect(getTranslationReviewGroup(manual)).toBe("looks_good");
    expect(isCopySuspect({ ...manual, manual_copy_suspect: false })).toBe(false);
  });

  it("수동 해제는 자동 판정을 없애지 않으며 두 기준에 해당해도 한 번만 센다", () => {
    const auto = { attempt_no: 1, submit_count: 1, feedback_count: 0, copySimilarity: 0.95, manual_copy_suspect: true };
    expect(countTranslationCopySuspects([auto])).toBe(1);
    expect(isCopySuspect({ ...auto, manual_copy_suspect: false })).toBe(true);
  });
  it("검토 필요·대체로 양호·판단 불가를 각각의 함으로 분리한다", () => {
    expect(filterTranslationReviewInbox(rows, "needs_review").map((row) => row.id)).toEqual(["review"]);
    expect(filterTranslationReviewInbox(rows, "looks_good").map((row) => row.id)).toEqual(["good", "copy"]);
    expect(filterTranslationReviewInbox(rows, "uncertain").map((row) => row.id)).toEqual(["uncertain"]);
  });

  it("분류 실패와 결과 없음은 미검수함에 남긴다", () => {
    expect(getTranslationReviewGroup(rows[3])).toBe("unreviewed");
    expect(filterTranslationReviewInbox(rows, "unreviewed").map((row) => row.id)).toEqual(["failed", "missing"]);
  });

  it("전체 보기는 모든 제출을 유지한다", () => {
    expect(filterTranslationReviewInbox(rows, "all")).toHaveLength(6);
  });

  it("복붙 의심은 AI 분류와 별도로 걸러내고 개수를 센다", () => {
    expect(filterTranslationReviewInbox(rows, "copy_suspect").map((row) => row.id)).toEqual(["copy"]);
    expect(countTranslationCopySuspects(rows)).toBe(1);
    expect(filterTranslationReviewInbox(rows, "looks_good").map((row) => row.id)).toEqual(["good", "copy"]);
  });

  it("각 함의 개수를 정확히 센다", () => {
    expect(countTranslationReviewGroups(rows)).toEqual({
      needs_review: 1,
      looks_good: 2,
      uncertain: 1,
      unreviewed: 2,
    });
  });

  it("첫 학습의 95% 이상 일치만 표시하고 필터와 개수에 반영한다", () => {
    const first = { attempt_no: 1, submit_count: 1, feedback_count: 0 };
    const candidates = [0.9, 0.94, 0.95, 1].map(copySimilarity => ({ ...first, copySimilarity }));
    expect(candidates.map(isFirstLearningCopySuspect)).toEqual([false, false, true, true]);
    expect(filterTranslationReviewInbox(candidates, "copy_suspect").map(row => row.copySimilarity)).toEqual([0.95, 1]);
    expect(countTranslationCopySuspects(candidates)).toBe(2);
  });

  it("2·3차 코칭 후 완성된 재학습은 배지·필터·개수에서 제외하고 AI 분류는 유지한다", () => {
    const relearning = [2, 3].map((attempt) => ({
      id: `redo-${attempt}`, attempt_no: attempt, submit_count: attempt,
      feedback_count: attempt - 1, copySimilarity: 1,
      aiReview: { status: "looks_good" as const, reason: null },
    }));
    expect(relearning.map(isFirstLearningCopySuspect)).toEqual([false, false]);
    expect(filterTranslationReviewInbox(relearning, "copy_suspect")).toEqual([]);
    expect(countTranslationCopySuspects(relearning)).toBe(0);
    expect(filterTranslationReviewInbox(relearning, "looks_good")).toHaveLength(2);
  });

  it("회독 번호가 1이어도 과거 제출이나 첨삭이 있으면 제외한다", () => {
    expect(isFirstLearningCopySuspect({ attempt_no: 1, submit_count: 2, feedback_count: 0, copySimilarity: 1 })).toBe(false);
    expect(isFirstLearningCopySuspect({ attempt_no: 1, submit_count: 1, feedback_count: 1, copySimilarity: 1 })).toBe(false);
  });

  it("첫 학습 이력이 확인되지 않으면 의심 표시를 하지 않는다", () => {
    expect(isFirstLearningCopySuspect({ copySimilarity: 1 })).toBe(false);
  });
});
