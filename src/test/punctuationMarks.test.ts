import { describe, it, expect } from "vitest";
import { PUNCTUATION_KINDS, describePunctuation, mapPunctuationToUnits, missingPunctuation, scanPunctuation } from "@/lib/punctuationMarks";

describe("문장부호 성격", () => {
  it.each(["부사구 콤마", "부사절 콤마"])("%s 선택을 저장 가능한 완료 답안으로 인정한다", kind => {
    const targets = scanPunctuation("After lunch, we left.");
    const answers = [{ markIndex: 0, mark: ",", kind }];
    expect(missingPunctuation(targets, answers)).toEqual([]);
    expect(describePunctuation(targets[0], answers)).toContain(kind);
  });
  it("대시는 부연 삽입과 계속적용법을 고른다", () => {
    expect(PUNCTUATION_KINDS['—']).toEqual(['부연(삽입)', '계속적용법']);
    const targets = scanPunctuation('They stayed—happy at last.');
    expect(missingPunctuation(targets, [{ markIndex: 0, mark: '—', kind: '계속적용법' }])).toEqual([]);
  });
  it("콜론은 부연 삽입과 계속적용법을 고른다", () => {
    expect(PUNCTUATION_KINDS[':']).toEqual(['부연(삽입)', '계속적용법']);
    const targets = scanPunctuation('One fact: they stayed.');
    expect(missingPunctuation(targets, [{ markIndex: 0, mark: ':', kind: '부연(삽입)' }])).toEqual([]);
  });
  it("하이픈은 비어 있지 않은 직접 입력 해석이 필요하다", () => {
    const targets = scanPunctuation('a well-known artist');
    expect(missingPunctuation(targets, [{ markIndex: 0, mark: '-', kind: '   ' }])).toHaveLength(1);
    const answers = [{ markIndex: 0, mark: '-', kind: '잘 알려진' }];
    expect(missingPunctuation(targets, answers)).toEqual([]);
    expect(describePunctuation(targets[0], answers)).toContain('잘 알려진');
    expect(mapPunctuationToUnits('well-known', [{ text: 'well-known', clickable: true }]).targets).toHaveLength(1);
  });
  it("추가 부호가 기존 콤마·따옴표 저장 키를 바꾸지 않는다", () => {
    const targets = scanPunctuation('Well-known: “Yes,” she said—quietly.');
    expect(targets.filter(t => t.mark === '"' || t.mark === ',').map(t => t.markIndex)).toEqual([0, 1]);
    expect(targets.map(t => t.mark)).toEqual(['-', ':', '"', ',', '—']);
    expect(scanPunctuation('a–b‐c‑d').map(t => t.mark)).toEqual(['—', '-', '-']);
  });
  it("콤마·세미콜론·큰따옴표 선택지는 원장이 정한 그대로다", () => {
    expect(PUNCTUATION_KINDS[","]).toEqual(["부사구 콤마", "부사절 콤마", "부연(삽입)", "동격", "병렬(나열)", "계속적용법", "부사 콤마"]);
    expect(PUNCTUATION_KINDS[";"]).toEqual(["순접", "역접"]);
    expect(PUNCTUATION_KINDS['"']).toEqual(["인용", "강조", "비유"]);
  });
  it("콤마의 계속적용법 선택은 필수 성격 선택을 완료한다", () => {
    const targets = scanPunctuation("They visited the museum, where they learned.");
    const answers = [{ markIndex: 0, mark: ",", kind: "계속적용법" }];
    expect(missingPunctuation(targets, answers)).toEqual([]);
    expect(describePunctuation(targets[0], answers)).toBe("콤마 (museum 뒤) → 계속적용법");
  });
  it("콤마·세미콜론·큰따옴표만 대상이고 따옴표 한 쌍은 한 번, 숫자 사이 콤마는 제외한다", () => {
    const t = scanPunctuation('He paid 1,000 won; however, she said, “No.” Why?');
    expect(t.map((x) => x.mark)).toEqual([";", ",", ",", '"']);
    expect(t.map((x) => x.after)).toEqual(["won", "however", "said", "said"]);
    expect(t[3].closeCharIndex).toBeGreaterThan(t[3].charIndex);
  });
  it("모두 골라야 넘어갈 수 있고, 다른 부호의 성격은 인정하지 않는다", () => {
    const t = scanPunctuation("The plan failed; however, they stayed.");
    expect(missingPunctuation(t, []).length).toBe(2);
    expect(missingPunctuation(t, [{ markIndex: 0, mark: ";", kind: "역접" }]).map((x) => x.mark)).toEqual([","]);
    expect(missingPunctuation(t, [{ markIndex: 0, mark: ";", kind: "역접" }, { markIndex: 1, mark: ",", kind: "순접" }]).length).toBe(1);
    expect(missingPunctuation(t, [{ markIndex: 0, mark: ";", kind: "역접" }, { markIndex: 1, mark: ",", kind: "부사 콤마" }])).toEqual([]);
    expect(describePunctuation(t[1], [{ markIndex: 1, mark: ",", kind: "부사 콤마" }])).toBe("콤마 (however 뒤) → 부사 콤마");
  });
  it("분석 화면 조각에 부호를 붙이고, 원문과 어긋나면 기능을 끈다", () => {
    const text = 'She said, "Go."';
    const units = ["She", "said", ",", '"', "Go", ".", '"'].map((x) => ({ text: x, clickable: !/[A-Za-z]/.test(x) }));
    const m = mapPunctuationToUnits(text, units);
    expect(m.targets.map((x) => x.mark)).toEqual([",", '"']);
    expect([...m.byUnit.keys()]).toEqual([2, 3, 6]);
    expect(m.byUnit.get(6)?.[0].markIndex).toBe(m.byUnit.get(3)?.[0].markIndex);
    expect(mapPunctuationToUnits(text, [{ text: "They", clickable: false }]).targets).toEqual([]);
  });
});
