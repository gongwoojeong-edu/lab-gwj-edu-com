import { describe, expect, it } from "vitest";
import { normalizePunctuationJudgments, punctuationKindMatchesKey, punctuationReviewPromptLine, scanPunctuation } from "../../supabase/functions/_shared/punctuationReviewPolicy";

describe("문장부호 AI 판정 응답 규칙", () => {
  it("AI 질문의 항목 번호는 실제 문장부호 번호와 같다", () => {
    const target = scanPunctuation("However, birds sing.")[0];
    const line = punctuationReviewPromptLine(target, { markIndex: 0, mark: ",", kind: "부사구 콤마" });
    expect(line).toContain("#0 ,");
    expect(line).not.toContain("undefined");
  });
  it("예전 부사 콤마 원장 정답은 새 부사구·부사절 답안을 인정한다", () => {
    expect(punctuationKindMatchesKey("부사구 콤마", "부사 콤마")).toBe(true);
    expect(punctuationKindMatchesKey("부사절 콤마", "부사 콤마")).toBe(true);
    expect(punctuationKindMatchesKey("동격", "부사 콤마")).toBe(false);
    expect(punctuationKindMatchesKey("부사 콤마", "부사구 콤마")).toBe(false);
  });
  it("부사구·부사절을 서로 다른 유효한 정답으로 구분한다", () => {
    const targets = scanPunctuation("When lunch ended, we left.");
    const answers = [{ markIndex: 0, mark: ",", kind: "부사구 콤마" }];
    expect(normalizePunctuationJudgments([{ mark_index: 0, verdict: "wrong", correct_kind: "부사절 콤마", reason: "주어와 동사가 있는 부사절입니다." }], targets, answers)[0]).toMatchObject({ verdict: "wrong", correct_kind: "부사절 콤마" });
    expect(normalizePunctuationJudgments([{ mark_index: 0, verdict: "correct", correct_kind: "부사구 콤마", reason: "부사구입니다." }], targets, answers)[0].verdict).toBe("correct");
  });
  const english = "However, birds sing.";
  const targets = scanPunctuation(english);
  const answers = [{ markIndex: 0, mark: ",", kind: "동격" }];

  it("허용된 다른 정답이 있는 틀림 판정만 유지한다", () => {
    expect(normalizePunctuationJudgments([{ mark_index: 0, verdict: "wrong", correct_kind: "부사 콤마", reason: "부사를 꾸밉니다." }], targets, answers)).toEqual([
      { mark_index: 0, verdict: "wrong", correct_kind: "부사 콤마", reason: "부사를 꾸밉니다." },
    ]);
  });

  it("학생 답과 같은 정답을 틀림으로 주거나 허용되지 않은 정답을 주면 판단 불가로 바꾼다", () => {
    expect(normalizePunctuationJudgments([{ mark_index: 0, verdict: "wrong", correct_kind: "동격", reason: "모순" }], targets, answers)[0].verdict).toBe("uncertain");
    expect(normalizePunctuationJudgments([{ mark_index: 0, verdict: "wrong", correct_kind: "없는 선택지", reason: "잘못된 라벨" }], targets, answers)[0].verdict).toBe("uncertain");
  });

  it("실제 원문에 없는 위치와 하이픈 직접 입력은 판정하지 않는다", () => {
    const hyphenTargets = scanPunctuation("well-known");
    const hyphenAnswers = [{ markIndex: 0, mark: "-", kind: "잘 알려진" }];
    expect(normalizePunctuationJudgments([{ mark_index: 0, verdict: "wrong", correct_kind: "부연(삽입)", reason: "대상 아님" }], hyphenTargets, hyphenAnswers)).toEqual([]);
    expect(normalizePunctuationJudgments([{ mark_index: 9, verdict: "wrong", correct_kind: "부사 콤마", reason: "없는 위치" }], targets, answers)).toEqual([]);
  });
});
