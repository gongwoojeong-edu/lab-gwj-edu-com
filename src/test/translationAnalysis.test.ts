import { describe, expect, it } from "vitest";
import type { SentenceToken } from "@/data/sentences";
import { buildTranslationAnalysisLabels, translationAnalysisElement } from "@/lib/translationAnalysis";

const punctuatedTokens = [
  { type: "analyzable", id: "w0", text: "When" },
  { type: "analyzable", id: "w1", text: "he" },
  { type: "analyzable", id: "w2", text: "lies" },
  { type: "static", text: ",", role: "punct" },
  { type: "analyzable", id: "w3", text: "his" },
  { type: "analyzable", id: "w4", text: "nose" },
  { type: "analyzable", id: "w5", text: "gets" },
  { type: "analyzable", id: "w6", text: "longer" },
  { type: "static", text: ".", role: "punct" },
] as SentenceToken[];

const plainTokens = [
  { type: "analyzable", id: "w0", text: "She" },
  { type: "analyzable", id: "w1", text: "gives" },
  { type: "analyzable", id: "w2", text: "him" },
  { type: "analyzable", id: "w3", text: "books" },
] as SentenceToken[];

describe("한글해석 분석 라벨", () => {
  it("승인 화면은 뼈대 외 분석을 첫 단어 위의 어법테이블 번호로 표시한다", () => {
    const labels = buildTranslationAnalysisLabels(
      {
        "span::demo::0-2": { pos: "부사", grammarId: "13-1", form: "접SV", role: "시간" },
        "w1::1": { pos: "명사", form: "명사", element: "S", role: "주어" },
        "w2::2": { pos: "동사" },
        "w3::4": { pos: "형용사", grammarId: "2", form: "형용사", element: "M", role: "a명사수식" },
        "w6::7": { pos: "형용사", form: "형용사", element: "C", role: "형용사" },
      },
      punctuatedTokens,
      "When he lies, his nose gets longer.".split(" "),
      true,
    );
    expect(labels).toEqual({ 0: ["13-1"], 1: ["S"], 2: ["V"], 3: ["2"], 6: ["C"] });
  });

  it("승인 화면은 예전 부사·수식어 답안의 번호도 읽고 알 수 없는 번호는 만들지 않는다", () => {
    const labels = buildTranslationAnalysisLabels(
      {
        "w0::0": { pos: "adv", adv: { form: "부사", role: "부사" } },
        "w1::1": { pos: "adj", adj: { form: "전N", element: "M", role: "형용사 전치사구" } },
        "w2::2": { pos: "부사", grammarId: "7", form: "to V", role: "목적" },
        "w3::3": { pos: "기타" },
      }, plainTokens, ["She", "gives", "him", "books"], true,
    );
    expect(labels).toEqual({ 0: ["4"], 1: ["14"], 2: ["7"] });
  });

  it("문장부호가 분리 저장돼도 S·V·C가 올바른 화면 단어에 붙는다", () => {
    const labels = buildTranslationAnalysisLabels(
      {
        "span::demo::0-0": { pos: "부사", form: "접SV", role: "시간" },
        "w1::1": { pos: "명사", form: "명사", element: "S", role: "주어" },
        "w2::2": { pos: "동사" },
        "span::demo::4-5": { pos: "명사", form: "명사", element: "S", role: "주어" },
        "w5::6": { pos: "동사" },
        "w6::7": { pos: "형용사", form: "형용사", element: "C", role: "형용사" },
      },
      punctuatedTokens,
      "When he lies, his nose gets longer.".split(" "),
    );

    expect(labels).toEqual({ 1: ["S"], 2: ["V"], 3: ["S"], 5: ["V"], 6: ["C"] });
  });

  it("예전 중첩 저장 형식과 세부 목적어 선택도 읽는다", () => {
    const labels = buildTranslationAnalysisLabels(
      {
        "w0::0": { pos: "noun", noun: { form: "명사", element: "S", role: "주어" } },
        "w1::1": { pos: "verb" },
        "w2::2": { pos: "명사", form: "명사", element: "O", role: "간접목적어" },
        "w3::3": { pos: "명사", form: "명사", element: "O", role: "직접목적어" },
      },
      plainTokens,
      ["She", "gives", "him", "books"],
    );

    expect(labels).toEqual({ 0: ["S"], 1: ["V"], 2: ["I.O"], 3: ["D.O"] });
  });

  it("성분 없음·수식어는 표시하지 않고 같은 위치의 같은 라벨은 한 번만 보인다", () => {
    expect(translationAnalysisElement({ pos: "명사", role: "명사 · 성분 없음" })).toBeUndefined();
    expect(translationAnalysisElement({ pos: "부사", form: "부사", role: "부사" })).toBeUndefined();
    const labels = buildTranslationAnalysisLabels(
      {
        "w1::1": { pos: "동사" },
        "span::demo::1-1": { pos: "동사" },
        "missing::9": { pos: "명사", element: "S" },
      },
      plainTokens,
      ["She", "gives", "him", "books"],
    );
    expect(labels).toEqual({ 1: ["V"] });
  });
});
