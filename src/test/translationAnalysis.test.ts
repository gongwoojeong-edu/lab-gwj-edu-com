import { describe, expect, it } from "vitest";
import type { SentenceToken } from "@/data/sentences";
import { buildAnalysisElementRanges, buildTranslationAnalysisLabels, translationAnalysisElement } from "@/lib/translationAnalysis";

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
  it.each([false, true])("세부 목적어는 번호 대신 구분된 짧은 이름으로 표시한다 (번호 표시: %s)", (showNumbers) => {
    expect(buildTranslationAnalysisLabels({
      "w0::0": { pos: "명사", grammarId: "1", element: "O", role: "to V의o" },
      "w2::2": { pos: "noun", noun: { form: "명사", element: "O", role: "V-ing의o" } },
      "w3::3": { pos: "명사", form: "명사", element: "O", role: "전치사의 목적어" },
    }, plainTokens, ["She", "gives", "him", "books"], showNumbers)).toEqual({ 0: ["toV o"], 2: ["V-ing o"], 3: ["전 o"] });
  });
  it("전치사구는 어법테이블 형태·용법과 전체 범위를 채점에 전달한다", () => {
    expect(buildAnalysisElementRanges({ "span::demo::2-3": { pos: "부사", form: "전N", grammarId: "15", role: "부사 전치사구" } }, plainTokens, ["She", "gives", "him", "books"]))
      .toEqual([{ ownerId: "span::demo::2-3", element: "PP", usage: "부사", start: 2, end: 3 }]);
    expect(buildAnalysisElementRanges({ "span::demo::2-3": { pos: "adv", adv: { form: "전N", role: "부사 전치사구" } } }, plainTokens, ["She", "gives", "him", "books"])[0].element).toBe("PP");
  });

  it("주어 형식은 주어에 붙이고 S.C·O.C는 구분해 표시한다", () => {
    expect(buildAnalysisElementRanges({ "w0::0": { pos: "명사", element: "S", subjectPattern: "5V" } }, plainTokens, ["She", "gives", "him", "books"]))
      .toEqual([{ ownerId: "w0::0", element: "S", start: 0, end: 0, pattern: "5V" }]);
    expect(buildTranslationAnalysisLabels({
      "w0::0": { pos: "명사", element: "S", subjectPattern: "5V" },
      "w2::2": { pos: "형용사", element: "C", role: "형용사(주격보어)" },
      "w3::3": { pos: "형용사", element: "C", role: "형용사(목적격보어)" },
    }, plainTokens, ["She", "gives", "him", "books"], true)).toEqual({ 0: ["S", "5형식"], 2: ["S.C"], 3: ["O.C"] });
  });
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


it("접속절 번호와 기타 접속 선택을 별도 채점 증거로 전달한다", () => {
  const ranges = buildAnalysisElementRanges({
    "span::demo::0-2": { pos: "부사", form: "접SV", grammarId: "13-1", role: "시간" },
    "w3::3": { pos: "기타", etc: { kind: "접속", role: "병렬" } },
  }, plainTokens.map((t, i) => ({ ...t, text: ["When", "she", "reads", "and"][i] })) as SentenceToken[], ["When", "she", "reads", "and"]);
  expect(ranges).toContainEqual({ ownerId: "span::demo::0-2", element: "conjunction", grammarId: "13-1", start: 0, end: 2 });
  expect(ranges).toContainEqual({ ownerId: "w3::3", element: "conjunction", grammarId: "병렬", start: 3, end: 3 });
  expect(buildAnalysisElementRanges({ "w0::0": { pos: "부사", form: "부사", role: "접속부사" } }, plainTokens, ["However", "she", "reads", "books"])).toEqual([]);
});

describe('관계대명사 격 표시·채점 전달', () => {
  it.each(['S.R.P', 'O.R.P'])('%s를 번호나 관계사절 O로 바꾸지 않고 표시한다', el => {
    const answers = { 'w2::2': { pos: '형용사', grammarId: '12-1', form: '접SV', element: 'M', role: `관계대명사(${el})` } };
    expect(buildTranslationAnalysisLabels(answers, plainTokens, ['She','gives','him','books'], true)).toEqual({ 2: [el] });
    expect(buildAnalysisElementRanges(answers, plainTokens, ['She','gives','him','books'])).toEqual([
      { ownerId: 'w2::2', element: el === 'S.R.P' ? 'S' : 'O', start: 2, end: 2 },
      { ownerId: 'w2::2', element: 'conjunction', grammarId: '12-1', usage: el, start: 2, end: 2 },
    ]);
  });
});

it.each([false,true])('준동사는 보어 대신 어법번호를 원문에 표시한다 (%s)', numbers => {
 const answers = { 'w2::2': { pos: '명사', grammarId: '5', form: 'to V', element: 'C', role: 'toV(보어)' },
   'w3::3': { pos: '형용사', grammarId: '9', form: 'V-ing/PP', element: 'C', role: 'p.p.' } };
 expect(buildTranslationAnalysisLabels(answers, plainTokens, ['She','gives','him','books'], numbers)).toEqual({ 2: ['5'], 3: ['9'] });
});

it('준동사 형태가 남은 안쪽 목적어 기록도 세부 목적어 이름을 보존한다', () => {
 expect(buildTranslationAnalysisLabels({ 'w2::2': { pos: '명사', grammarId: '5', form: 'to V', element: 'O', role: 'to V의o' } }, plainTokens, ['She','gives','him','books'], true)).toEqual({ 2: ['toV o'] });
});
