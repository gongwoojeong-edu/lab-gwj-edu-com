// ============================================================
// workbookEmphasisMeta — 워크북 원문에서 굵게 찍을 "틀린 지시어·문장부호" (DB 없는 순수 함수)
// ============================================================
import { referentReviewStatus, splitWords, type ReferentAnswer } from "./pronounReferents";
import { PUNCTUATION_KINDS, punctuationKindMatchesKey, scanPunctuation, type PunctuationAnswer } from "./punctuationMarks";

export interface WorkbookEmphasis {
  /** 틀린 지시어 단어 위치 (splitWords 기준) */
  wordIndices: number[];
  /** 틀린 문장부호 글자 위치 */
  charIndices: number[];
}
export type ReferentVerdict = "correct" | "wrong" | "uncertain";

/** 승인창과 같은 기준(원장 정답 우선, 없으면 AI 판정)으로 틀린 지시어 단어 위치. 원문과 단어가 어긋난 기록은 제외. */
export function wrongReferentWordIndices(
  english: string, answers: ReferentAnswer[], master: Map<number, ReferentAnswer>, verdicts: Map<number, ReferentVerdict>,
): number[] {
  const words = splitWords(english);
  return answers
    .filter((a) => words[a.wordIndex]?.toLowerCase() === a.word.toLowerCase()
      && referentReviewStatus(a, master.get(a.wordIndex), verdicts.get(a.wordIndex)) === "wrong")
    .map((a) => a.wordIndex);
}

/** 원장 정답 우선, 정답이 없는 항목만 AI 틀림 판정을 사용한다. 판단 불가·미판정·미선택·하이픈은 굵게 하지 않는다. */
export function wrongPunctuationCharIndices(
  english: string,
  answers: PunctuationAnswer[],
  key: PunctuationAnswer[],
  ai: { mark_index: number; verdict: "correct" | "wrong" | "uncertain" }[] = [],
): number[] {
  const out: number[] = [];
  for (const t of scanPunctuation(english)) {
    if (t.mark === "-") continue;
    const same = (x: PunctuationAnswer) => x.markIndex === t.markIndex && x.mark === t.mark;
    const k = key.find(same);
    const a = answers.find(same);
    if (!a || !PUNCTUATION_KINDS[t.mark].includes(a.kind)) continue;
    const hasMaster = !!k && PUNCTUATION_KINDS[t.mark].includes(k.kind);
    const wrong = hasMaster ? !punctuationKindMatchesKey(a.kind, k!.kind) : !hasMaster && ai.find(x => x.mark_index === t.markIndex)?.verdict === "wrong";
    if (!wrong) continue;
    out.push(t.charIndex);
    if (t.closeCharIndex != null) out.push(t.closeCharIndex);
  }
  return out;
}

const esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** 원문 HTML: 틀린 지시어 단어와 문장부호만 굵게. 표시할 것이 없으면 평문 그대로. */
export function emphasizeEnglishHtml(english: string, e?: WorkbookEmphasis | null): string {
  if (!e || (!e.wordIndices.length && !e.charIndices.length)) return esc(english);
  const kind: number[] = new Array(english.length).fill(0);
  const want = new Set(e.wordIndices);
  let wordIndex = 0;
  for (const m of english.matchAll(/\S+/g)) {
    if (want.has(wordIndex)) {
      const lead = m[0].match(/^[^A-Za-z0-9']+/)?.[0].length ?? 0;
      const trail = m[0].match(/[^A-Za-z0-9']+$/)?.[0].length ?? 0;
      for (let i = m.index! + lead; i < m.index! + m[0].length - trail; i++) kind[i] = 1;
    }
    wordIndex++;
  }
  for (const c of e.charIndices) if (c >= 0 && c < english.length) kind[c] = 2;
  let html = "";
  for (let i = 0; i < english.length;) {
    let j = i;
    while (j < english.length && kind[j] === kind[i]) j++;
    const text = esc(english.slice(i, j));
    // 문장부호는 굵게만 하면 인쇄에서 잘 안 보여 조금 키운다.
    html += kind[i] === 0 ? text
      : kind[i] === 1 ? `<b class="wb-miss" style="font-weight:900">${text}</b>`
      : `<b class="wb-miss wb-miss-p" style="font-weight:900;font-size:1.35em;line-height:1">${text}</b>`;
    i = j;
  }
  return html;
}
