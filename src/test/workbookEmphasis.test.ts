import { describe, expect, it } from "vitest";
import { emphasizeEnglishHtml, wrongPunctuationCharIndices, wrongReferentWordIndices } from "@/lib/workbookEmphasisMeta";
import type { ReferentAnswer } from "@/lib/pronounReferents";

const out = (wordIndex: number, word: string, outsideText: string): ReferentAnswer => ({ wordIndex, word, kind: "outside", outsideText });

describe("워크북: 틀린 지시어·문장부호만 굵게", () => {
  it("원장 정답과 다른 지시어만 틀림으로 잡고, 같은 것은 잡지 않는다", () => {
    const english = "They read it.";
    const answers = [out(0, "They", "the students"), out(2, "it", "the book")];
    const master = new Map([[0, out(0, "They", "the students")], [2, out(2, "it", "the letter")]]);
    expect(wrongReferentWordIndices(english, answers, master, new Map())).toEqual([2]);
  });

  it("원장 정답이 없으면 AI 틀림 판정만 잡고, 판단 불가·판정 없음은 굵게 하지 않는다", () => {
    const english = "They gave it to them.";
    const answers = [out(0, "They", "x"), out(2, "it", "y"), out(4, "them", "z")];
    expect(wrongReferentWordIndices(english, answers, new Map(), new Map([[0, "wrong"], [2, "uncertain"]]))).toEqual([0]);
  });

  it("원장 정답이 AI 판정보다 우선하고, 원문과 단어가 어긋난 기록은 제외한다", () => {
    const answers = [out(0, "They", "the students"), out(1, "it", "y")];
    const master = new Map([[0, out(0, "They", "the students")]]);
    expect(wrongReferentWordIndices("They study hard.", answers, master, new Map([[0, "wrong"], [1, "wrong"]]))).toEqual([]);
  });

  it("문장부호는 원장 선택과 다를 때만 틀림이며, 정답이 없거나 학생이 고르지 않았으면 잡지 않는다", () => {
    const english = "However, birds sing, and fly.";
    const key = [{ markIndex: 0, mark: ",", kind: "부사 콤마" }, { markIndex: 1, mark: ",", kind: "병렬(나열)" }];
    expect(wrongPunctuationCharIndices(english, [{ markIndex: 0, mark: ",", kind: "동격" }, { markIndex: 1, mark: ",", kind: "병렬(나열)" }], key)).toEqual([7]);
    expect(wrongPunctuationCharIndices(english, [{ markIndex: 0, mark: ",", kind: "동격" }], [])).toEqual([]);
    expect(wrongPunctuationCharIndices(english, [], key)).toEqual([]);
  });

  it("원장 정답이 없으면 AI가 명확히 틀렸다고 한 문장부호만 굵게 하고 판단 불가는 제외한다", () => {
    const english = "However, birds sing, and fly.";
    const answers = [{ markIndex: 0, mark: ",", kind: "동격" }, { markIndex: 1, mark: ",", kind: "병렬(나열)" }];
    expect(wrongPunctuationCharIndices(english, answers, [], [{ mark_index: 0, verdict: "wrong" }, { mark_index: 1, verdict: "uncertain" }])).toEqual([7]);
  });

  it("예전 부사 콤마 원장 정답과 새 부사구·부사절 답안은 굵게 표시하지 않는다", () => {
    const english = "However, birds sing.";
    const key = [{ markIndex: 0, mark: ",", kind: "부사 콤마" }];
    for (const kind of ["부사구 콤마", "부사절 콤마"]) {
      expect(wrongPunctuationCharIndices(english, [{ markIndex: 0, mark: ",", kind }], key)).toEqual([]);
    }
  });

  it("원장 정답은 AI 판정보다 우선하며 AI가 틀렸다고 해도 원장 정답과 같으면 굵게 하지 않는다", () => {
    const english = "However, birds sing.";
    const answers = [{ markIndex: 0, mark: ",", kind: "부사 콤마" }];
    const key = [{ markIndex: 0, mark: ",", kind: "부사 콤마" }];
    expect(wrongPunctuationCharIndices(english, answers, key, [{ mark_index: 0, verdict: "wrong" }])).toEqual([]);
  });

  it("틀린 큰따옴표는 여는·닫는 따옴표를 함께 잡는다", () => {
    const english = 'He said "no" again.';
    expect(wrongPunctuationCharIndices(english, [{ markIndex: 0, mark: '"', kind: "강조" }], [{ markIndex: 0, mark: '"', kind: "인용" }])).toEqual([8, 11]);
  });

  it("원문에서 틀린 단어와 문장부호만 굵게 찍고 나머지는 그대로 둔다", () => {
    const html = emphasizeEnglishHtml("However, they read it.", { wordIndices: [3], charIndices: [7] });
    expect(html).toBe('However<b class="wb-miss wb-miss-p" style="font-weight:900;font-size:1.35em;line-height:1">,</b> they read <b class="wb-miss" style="font-weight:900">it</b>.');
    expect(emphasizeEnglishHtml("A < B & they", null)).toBe("A &lt; B &amp; they");
    expect(emphasizeEnglishHtml("They study.", { wordIndices: [], charIndices: [] })).toBe("They study.");
  });
});

import { buildHandoutPrintHtml } from "@/lib/printTemplates";
describe("워크북 인쇄 틀", () => {
  const base = { passageCode: "1-1", english: "They read it.", segments: null, structureHint: null, studentName: "학생", studentNo: "gwj0001", studentTranslation: "" };
  it("틀린 지시어가 있으면 원문의 그 단어만 굵게 인쇄하고, 없으면 굵은 표시가 없다", () => {
    expect(buildHandoutPrintHtml({ ...base, emphasis: { wordIndices: [2], charIndices: [] } })).toContain('They read <b class="wb-miss" style="font-weight:900">it</b>.');
    expect(buildHandoutPrintHtml(base)).not.toContain("wb-miss");
  });
});
