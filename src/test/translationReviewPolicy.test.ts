import { describe, expect, it } from "vitest";
import { mergeCoachingDraft } from "@/lib/coachingDraft";
import { emptyMemo } from "@/lib/approvalMemo";
import { readFileSync } from "node:fs";
import { canReuseTranslationReview, normalizeCoachingDraft, parseTranslationCoaching, parseTranslationReviewContent, shouldCreateCoachingOnly } from "../../supabase/functions/_shared/translationReviewPolicy";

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

describe("검토 필요 코칭 초안", () => {
  const at = "2026-12-19T01:00:00Z";
  const draft = { no_skipping: "often, carefully", no_guessing: "'매우'", grammar_watch: "was built: 수동태", other: "issue: 문제" };
  it("네 항목(빠진 영단어·없는 단어·어법파괴·기타)을 코칭 입력란과 같은 칸으로 읽는다", () => {
    const content = JSON.stringify({ status: "needs_review", reason: "often 누락", coaching: draft });
    expect(parseTranslationCoaching(content, "needs_review")).toEqual(draft);
  });
  it("양호·판단 불가 제출에는 지적 문구를 붙이지 않는다", () => {
    expect(normalizeCoachingDraft(draft, "looks_good")).toEqual({ no_skipping: "", no_guessing: "", grammar_watch: "", other: "" });
    expect(normalizeCoachingDraft(draft, "uncertain").grammar_watch).toBe("");
  });
  it("초안이 없거나 깨진 응답이어도 분류는 그대로 읽는다", () => {
    const content = '{"status":"needs_review","reason":"동사 시제 오역"}';
    expect(parseTranslationReviewContent(content).status).toBe("needs_review");
    expect(parseTranslationCoaching(content, "needs_review").no_skipping).toBe("");
    expect(parseTranslationCoaching("not json", "needs_review").other).toBe("");
  });
  it("코칭 언어는 짧게 — 칸마다 120자를 넘기지 않는다", () => {
    expect(normalizeCoachingDraft({ other: "가".repeat(500) }, "needs_review").other).toHaveLength(120);
  });
  it("초안 추가 생성은 선생님 요청 + 초안 없는 같은 제출의 검토 필요 결과에만 한 번 실행한다", () => {
    const row = { source_submitted_at: at, status: "needs_review", coaching: null };
    expect(shouldCreateCoachingOnly(row, at, true)).toBe(true);
    expect(shouldCreateCoachingOnly(row, at, false)).toBe(false);
    expect(shouldCreateCoachingOnly({ ...row, coaching: {} }, at, true)).toBe(false);
    expect(shouldCreateCoachingOnly({ ...row, status: "looks_good" }, at, true)).toBe(false);
    expect(shouldCreateCoachingOnly({ ...row, source_submitted_at: "2026-12-18T01:00:00Z" }, at, true)).toBe(false);
    expect(shouldCreateCoachingOnly(null, at, true)).toBe(false);
  });
  it("초안을 넣어도 선생님이 이미 적은 코칭은 지우지 않고, 같은 문구는 중복해 넣지 않는다", () => {
    const memo = { ...emptyMemo(), grammar_watch: "시제 다시 확인" };
    const merged = mergeCoachingDraft(memo, draft);
    expect(merged.grammar_watch).toBe("시제 다시 확인\nwas built: 수동태");
    expect(merged.no_skipping).toBe("often, carefully");
    expect(mergeCoachingDraft(merged, draft)).toEqual(merged);
  });
});
