import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { canReuseTranslationReview, parseTranslationReviewContent } from "../../supabase/functions/_shared/translationReviewPolicy";

describe("정독 검수 지침", () => {
  const source = readFileSync("supabase/functions/review-translation/index.ts", "utf8");
  it("있는 단어의 의미 누락을 양호로 허용하지 않는다", () => {
    expect(source).toContain("any omitted source-word meaning");
    expect(source).toContain("Do not excuse an omission as nonessential");
    expect(source).not.toContain("accept natural wording differences, nonessential omissions");
  });
  it("원문에 없는 의미 추측과 의역을 검토 대상으로 정한다", () => {
    expect(source).toContain("any invented meaning unsupported by the source grammar");
    expect(source).toContain("No free paraphrase (의역 금지)");
    expect(source).toContain("Korean particles, endings and words required to express that grammar are not invented meaning");
  });
});

describe("AI 해석 1차 검수 응답", () => {
  it("오역·어법 파괴 의심 결과와 이유를 읽는다", () => {
    expect(parseTranslationReviewContent('{"status":"needs_review","reason":"핵심 동사의 의미가 반대로 옮겨졌습니다."}')).toEqual({
      status: "needs_review", reason: "핵심 동사의 의미가 반대로 옮겨졌습니다.",
    });
  });
  it("양호와 판단 불가도 허용한다", () => {
    expect(parseTranslationReviewContent('{"status":"looks_good","reason":"핵심 의미가 유지됐습니다."}').status).toBe("looks_good");
    expect(parseTranslationReviewContent('```json\n{"status":"uncertain","reason":"문맥이 필요합니다."}\n```').status).toBe("uncertain");
  });
  it("임의의 승인 상태나 잘못된 응답은 저장하지 않는다", () => {
    expect(() => parseTranslationReviewContent('{"status":"approved","reason":"통과"}')).toThrow("Invalid");
    expect(() => parseTranslationReviewContent('{"status":"looks_good","reason":""}')).toThrow("required");
  });
});

describe("AI 검수 중복 과금 방지", () => {
  const at = "2026-12-04T01:00:00Z";
  it("같은 제출의 성공 결과는 재사용한다", () => {
    expect(canReuseTranslationReview({ source_submitted_at: at, status: "needs_review" }, at)).toBe(true);
    expect(canReuseTranslationReview({ source_submitted_at: at, status: "looks_good" }, at)).toBe(true);
  });
  it("새 제출이거나 이전 분류가 실패했으면 다시 실행한다", () => {
    expect(canReuseTranslationReview({ source_submitted_at: at, status: "looks_good" }, "2026-12-04T02:00:00Z")).toBe(false);
    expect(canReuseTranslationReview({ source_submitted_at: at, status: "failed" }, at)).toBe(false);
    expect(canReuseTranslationReview(null, at)).toBe(false);
  });
});
