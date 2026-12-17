import { describe, expect, it } from "vitest";
import { allowsRelearningTranslation } from "@/lib/learningStepPolicy";

describe("재학습 시작 단계", () => {
  it("재학습에서 한글해석을 선택한 경우만 분석 재검사를 건너뛴다", () => {
    expect(allowsRelearningTranslation(true, "translation")).toBe(true);
    expect(allowsRelearningTranslation(true, "analysis")).toBe(false);
    expect(allowsRelearningTranslation(false, "translation")).toBe(false);
    expect(allowsRelearningTranslation(true, null)).toBe(false);
  });
});