import { describe, expect, it } from "vitest";
import { currentAdjRoleName } from "@/components/analyzer/AnalysisPanel";

describe("어법테이블 기준 형용사 항목", () => {
  it("예전 관계사 세부항목은 관계대명사·관계부사로 읽는다", () => {
    expect(currentAdjRoleName("관대 주격")).toBe("관계대명사");
    expect(currentAdjRoleName("관대 전+RP")).toBe("관계대명사");
    expect(currentAdjRoleName("관부 where")).toBe("관계부사");
  });
  it("예전 분사 세부항목은 V-ing·p.p.로 읽는다", () => {
    expect(currentAdjRoleName("ing 명사뒤수식")).toBe("V-ing");
    expect(currentAdjRoleName("pp 주격보어")).toBe("p.p.");
  });
  it("다른 항목은 그대로 둔다", () => {
    expect(currentAdjRoleName("to 명사뒤수식")).toBe("to 명사뒤수식");
    expect(currentAdjRoleName(null)).toBeNull();
  });
});
