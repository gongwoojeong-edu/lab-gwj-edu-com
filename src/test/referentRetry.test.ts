import { describe, it, expect } from "vitest";
import { shouldBlockForWrongReferents, wrongByMaster, type ReferentAnswer } from "@/lib/pronounReferents";
import { studentReferentPrecheck, type ReferentJudgment } from "../../supabase/functions/_shared/referentReviewPolicy";

describe("제출 전 지시어 다시 고르기", () => {
  it("틀린 항목이 있으면 막는다", () => expect(shouldBlockForWrongReferents([3], 0)).toBe(true));
  it("틀린 항목이 없으면 통과", () => expect(shouldBlockForWrongReferents([], 0)).toBe(false));
  it("두 번 다시 골랐으면 정답 확인 단계로 넘긴다", () => expect(shouldBlockForWrongReferents([3], 2)).toBe(false));
  const judgments: ReferentJudgment[] = [
    { word_index: 3, verdict: "wrong", correct_answer: "the scientists", reason: "앞 문장의 과학자들을 가리켜요." },
    { word_index: 5, verdict: "correct", correct_answer: "the plan", reason: "맞아요." },
    { word_index: 6, verdict: "uncertain", correct_answer: "the team", reason: "문맥이 부족해요." },
  ];
  it("처음과 한 번 재선택 때에는 정답이나 이유를 보내지 않는다", () => {
    for (const retries of [0, 1]) {
      expect(studentReferentPrecheck(judgments, retries)).toEqual({ wrong: [3], corrections: [] });
    }
  });
  it("두 번 재선택 뒤에도 틀리면 그 항목 정답만 공개한다", () => {
    expect(studentReferentPrecheck(judgments, 2)).toEqual({ wrong: [3], corrections: [{ wordIndex: 3, answer: "the scientists" }] });
  });
  it("모두 맞으면 정답을 공개하지 않으며 빈 정답도 표시하지 않는다", () => {
    expect(studentReferentPrecheck(judgments.slice(1), 2)).toEqual({ wrong: [], corrections: [] });
    expect(studentReferentPrecheck([{ ...judgments[0], correct_answer: " " }], 2).corrections).toEqual([]);
  });
});

describe("원장 정답 비교", () => {
  const a: ReferentAnswer = { wordIndex: 0, word: "It", kind: "in_sentence", targetIndex: 4 };
  it("정답이 모든 항목에 있으면 정답과 비교", () => {
    expect(wrongByMaster([a], new Map([[0, { ...a, targetIndex: 5 }]]))).toEqual([0]);
    expect(wrongByMaster([a], new Map([[0, a]]))).toEqual([]);
  });
  it("정답이 없는 항목이 있으면 AI 점검", () => expect(wrongByMaster([a], new Map())).toBeNull());
});
