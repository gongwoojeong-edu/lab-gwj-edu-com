import { describe, it, expect } from "vitest";
import { shouldBlockForWrongReferents, wrongByMaster, type ReferentAnswer } from "@/lib/pronounReferents";

describe("제출 전 지시어 다시 고르기", () => {
  it("틀린 항목이 있으면 막는다", () => expect(shouldBlockForWrongReferents([3], 0)).toBe(true));
  it("틀린 항목이 없으면 통과", () => expect(shouldBlockForWrongReferents([], 0)).toBe(false));
  it("두 번 다시 골랐으면 선생님께 넘긴다", () => expect(shouldBlockForWrongReferents([3], 2)).toBe(false));
});

describe("원장 정답 비교", () => {
  const a: ReferentAnswer = { wordIndex: 0, word: "It", kind: "in_sentence", targetIndex: 4 };
  it("정답이 모든 항목에 있으면 정답과 비교", () => {
    expect(wrongByMaster([a], new Map([[0, { ...a, targetIndex: 5 }]]))).toEqual([0]);
    expect(wrongByMaster([a], new Map([[0, a]]))).toEqual([]);
  });
  it("정답이 없는 항목이 있으면 AI 점검", () => expect(wrongByMaster([a], new Map())).toBeNull());
});
