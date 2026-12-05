import { describe, expect, it } from "vitest";
import {
  countTranslationReviewGroups,
  filterTranslationReviewInbox,
  getTranslationReviewGroup,
} from "@/lib/translationReviewInbox";

const rows = [
  { id: "review", aiReview: { status: "needs_review" as const, reason: "오역" } },
  { id: "good", aiReview: { status: "looks_good" as const, reason: null } },
  { id: "uncertain", aiReview: { status: "uncertain" as const, reason: null } },
  { id: "failed", aiReview: { status: "failed" as const, reason: "일시 오류" } },
  { id: "missing", aiReview: null },
];

describe("AI 검수 승인대기함 분류", () => {
  it("검토 필요·대체로 양호·판단 불가를 각각의 함으로 분리한다", () => {
    expect(filterTranslationReviewInbox(rows, "needs_review").map((row) => row.id)).toEqual(["review"]);
    expect(filterTranslationReviewInbox(rows, "looks_good").map((row) => row.id)).toEqual(["good"]);
    expect(filterTranslationReviewInbox(rows, "uncertain").map((row) => row.id)).toEqual(["uncertain"]);
  });

  it("분류 실패와 결과 없음은 미검수함에 남긴다", () => {
    expect(getTranslationReviewGroup(rows[3])).toBe("unreviewed");
    expect(filterTranslationReviewInbox(rows, "unreviewed").map((row) => row.id)).toEqual(["failed", "missing"]);
  });

  it("전체 보기는 모든 제출을 유지한다", () => {
    expect(filterTranslationReviewInbox(rows, "all")).toHaveLength(5);
  });

  it("각 함의 개수를 정확히 센다", () => {
    expect(countTranslationReviewGroups(rows)).toEqual({
      needs_review: 1,
      looks_good: 1,
      uncertain: 1,
      unreviewed: 2,
    });
  });
});
