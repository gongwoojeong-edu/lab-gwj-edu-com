import { describe, expect, it } from "vitest";
import {
  getTranslationCopySimilarity,
  isTranslationCopySuspect,
  normalizeTranslationForComparison,
} from "@/lib/translationCopySuspicion";

describe("한글해석 복붙 의심 판정", () => {
  it("공백과 문장부호가 달라도 같은 해석은 100%로 본다", () => {
    expect(normalizeTranslationForComparison("그는 행복했다!")).toBe("그는행복했다");
    expect(getTranslationCopySimilarity("그는 행복했다.", "그는행복했다!")).toBe(1);
  });

  it("어순이 달라도 같은 글자 구성이면 100%로 본다", () => {
    expect(getTranslationCopySimilarity("그는 학교에 갔다.", "학교에 그는 갔다!")).toBe(1);
    expect(getTranslationCopySimilarity("읽고 쓰는 능력", "쓰는 능력 읽고")).toBe(1);
  });

  it("어순 무관 글자 일치율이 95% 이상이면 복붙 의심으로 분류한다", () => {
    const answer = "가나다라마바사아자차카타파하가나다라마바";
    const student = "가나다라마바사아자차카타파하가나다라마사";
    expect(getTranslationCopySimilarity(student, answer)).toBe(0.95);
    expect(isTranslationCopySuspect(getTranslationCopySimilarity(student, answer))).toBe(true);
  });

  it("95% 미만이거나 정답·학생 해석이 없으면 의심 항목이 아니다", () => {
    expect(isTranslationCopySuspect(0.949)).toBe(false);
    expect(isTranslationCopySuspect(getTranslationCopySimilarity("가나다라마바사아자카", "가나다라마바사아자차"))).toBe(false);
    expect(isTranslationCopySuspect(getTranslationCopySimilarity("가나다라마바사아카카", "가나다라마바사아자차"))).toBe(false);
    expect(getTranslationCopySimilarity("학생 해석", "")).toBeNull();
    expect(isTranslationCopySuspect(getTranslationCopySimilarity(null, "정답 해석"))).toBe(false);
  });
});
