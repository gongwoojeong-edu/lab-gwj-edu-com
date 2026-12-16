import { describe, expect, it } from "vitest";
import { translationAnalysisToVUsage } from "@/lib/translationAnalysis";

describe("to부정사 용법 읽기", () => {
  it("어법테이블 5·6·7번 선택을 명사·형용사·부사 용법으로 읽고, 다른 형태는 to부정사로 보지 않는다", () => {
    expect(translationAnalysisToVUsage({ pos: "명사", form: "to V", element: "O", role: "toV(목적어)" })).toBe("명사");
    expect(translationAnalysisToVUsage({ pos: "형용사", form: "to V", role: "to 명사뒤수식" })).toBe("형용사");
    expect(translationAnalysisToVUsage({ pos: "부사", form: "to V", role: "목적" })).toBe("부사");
    expect(translationAnalysisToVUsage({ pos: "adv", adv: { form: "to V", role: "목적" } })).toBe("부사");
    expect(translationAnalysisToVUsage({ pos: "명사", form: "V-ing", element: "O" })).toBeUndefined();
    expect(translationAnalysisToVUsage({ pos: "부사", form: "전N" })).toBeUndefined();
  });
});
