import { describe, expect, it } from "vitest";
import { translationAnalysisToVUsage, translationAnalysisVerbal, buildAnalysisElementRanges } from "@/lib/translationAnalysis";
import { makeGrammarChoice } from "@/lib/grammarTable";
import { buildTokensFromEnglish } from "@/lib/sentenceSource";

describe("to부정사 용법 읽기", () => {
  it("어법테이블 8·9·10번을 동명사·분사 형태와 용법으로 읽는다", () => {
    expect(translationAnalysisVerbal(makeGrammarChoice("8", "S"))).toEqual({ element: "gerund", usage: "명사" });
    expect(translationAnalysisVerbal(makeGrammarChoice("9", undefined, "V-ing"))).toEqual({ element: "participle", usage: "형용사", form: "V-ing" });
    expect(translationAnalysisVerbal(makeGrammarChoice("9", undefined, "p.p."))).toEqual({ element: "participle", usage: "형용사", form: "p.p." });
    expect(translationAnalysisVerbal(makeGrammarChoice("10", undefined, "p.p."))).toEqual({ element: "participle", usage: "부사", form: "p.p." });
    expect(translationAnalysisVerbal({ pos: "adv", adv: { form: "ing/pp", role: "분사구문 V-ing" } })).toEqual({ element: "participle", usage: "부사", form: "V-ing" });
    expect(translationAnalysisVerbal({ pos: "동사", form: "V-ing" })).toBeUndefined();
    expect(translationAnalysisVerbal({ pos: "형용사", form: "V-ing/PP" })).toBeUndefined();
  });

  it("동명사 분석은 주어 성분과 준동사 선택 기록을 함께 전송한다", () => {
    const english = "Reading books helps.";
    const tokens = buildTokensFromEnglish(english);
    const choice = makeGrammarChoice("8", "S")!;
    const ranges = buildAnalysisElementRanges({ "span::test::0-1": choice }, tokens, english.split(" "));
    expect(ranges).toEqual([
      { ownerId: "span::test::0-1", element: "S", start: 0, end: 1 },
      { ownerId: "span::test::0-1", element: "gerund", usage: "명사", start: 0, end: 1 },
    ]);
  });
  it("동명사 번호만 고른 주어에도 동사에서 고른 문장 형식을 전달한다", () => {
    const english = "Reading books helps.";
    const tokens = buildTokensFromEnglish(english);
    const choice = { ...makeGrammarChoice("8")!, subjectPattern: "2V" };
    expect(buildAnalysisElementRanges({ "span::test::0-1": choice }, tokens, english.split(" "))).toEqual([
      { ownerId: "span::test::0-1", element: "gerund", usage: "명사", start: 0, end: 1, pattern: "2V" },
    ]);
  });
  it("어법테이블 5·6·7번 선택을 명사·형용사·부사 용법으로 읽고, 다른 형태는 to부정사로 보지 않는다", () => {
    expect(translationAnalysisToVUsage({ pos: "명사", form: "to V", element: "O", role: "toV(목적어)" })).toBe("명사");
    expect(translationAnalysisToVUsage({ pos: "형용사", form: "to V", role: "to 명사뒤수식" })).toBe("형용사");
    expect(translationAnalysisToVUsage({ pos: "부사", form: "to V", role: "목적" })).toBe("부사");
    expect(translationAnalysisToVUsage({ pos: "adv", adv: { form: "to V", role: "목적" } })).toBe("부사");
    expect(translationAnalysisToVUsage({ pos: "명사", form: "V-ing", element: "O" })).toBeUndefined();
    expect(translationAnalysisToVUsage({ pos: "부사", form: "전N" })).toBeUndefined();
  });
});
