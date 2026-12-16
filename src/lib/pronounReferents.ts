/**
 * 대명사 지시어 규칙 (해석 단계에서 단어를 눌러 필수 선택).
 * 학생은 대명사 후보마다 셋 중 하나를 고른다:
 *  - in_sentence: 같은 문장의 단어를 가리킴
 *  - outside: 문장 밖 지시어를 영어로 직접 적음
 *  - non_pronoun: 가주어·비인칭주어 등 대명사가 아님
 */
export const PRONOUN_WORDS = new Set([
  "it", "its", "itself", "they", "them", "their", "theirs", "themselves",
  "this", "that", "these", "those", "he", "him", "his", "himself",
  "she", "her", "hers", "herself", "one", "ones",
]);

/** 정답 등록(마스터) 때 대명사 역할을 할 수 있어 선택지를 여는 단어 — 원장이 지정하면 학생에게 필수가 된다. */
export const STAFF_REFERENT_WORDS = new Set(["the", "such", "both", "each", "some", "others", "another", "all", "none"]);

export const NON_PRONOUN_TYPES = [
  "가주어", "비인칭주어", "강조구문", "접속사", "관계대명사", "지시형용사", "기타",
] as const;
export type NonPronounType = (typeof NON_PRONOUN_TYPES)[number];

export type ReferentKind = "in_sentence" | "outside" | "non_pronoun";
/** 기존 outside_text에 의미가 통하는 영어로 저장하여 기존 저장·AI 점검과 호환한다. */
export const PREVIOUS_SENTENCE_SITUATION = "the entire previous sentence (situation)";
export const PREVIOUS_SENTENCE_SITUATION_LABEL = "앞문장 전체(상황)";

export function describeOutsideReferent(text?: string | null): string {
  return text?.trim() === PREVIOUS_SENTENCE_SITUATION ? PREVIOUS_SENTENCE_SITUATION_LABEL : text ?? "";
}
export interface ReferentAnswer {
  wordIndex: number;
  word: string;
  kind: ReferentKind;
  targetIndex?: number | null;
  outsideText?: string | null;
  nonPronounType?: string | null;
}

/** 원문을 단어 단위로 나눈다 (앞뒤 문장부호 제거, 인덱스는 공백 기준 위치). */
export function splitWords(english: string): string[] {
  return english.trim().split(/\s+/).filter(Boolean)
    .map((w) => w.replace(/^[^A-Za-z0-9']+|[^A-Za-z0-9']+$/g, ""));
}

export function pronounCandidates(english: string): { index: number; word: string }[] {
  return splitWords(english)
    .map((word, index) => ({ index, word }))
    .filter((w) => PRONOUN_WORDS.has(w.word.toLowerCase().replace(/'s$/, "")));
}

const hasEnglish = (s: string) => /[A-Za-z]/.test(s) && !/[가-힣]/.test(s);

/** 하나의 답이 완성되었는지 */
export function isAnswerComplete(a: ReferentAnswer | undefined): boolean {
  if (!a) return false;
  if (a.kind === "in_sentence") return a.targetIndex != null && a.targetIndex !== a.wordIndex;
  if (a.kind === "outside") return !!a.outsideText && hasEnglish(a.outsideText.trim());
  return !!a.nonPronounType && (NON_PRONOUN_TYPES as readonly string[]).includes(a.nonPronounType);
}

/**
 * 지시어를 꼭 골라야 하는 단어: 대명사 + 원장이 정답에서 지시어를 등록한 단어(대명사 역할의 the 등).
 * `required`는 원장 정답의 단어 위치만 담는다(정답 내용 없음).
 */
export function referentCandidates(english: string, required: number[] = []): { index: number; word: string }[] {
  const words = splitWords(english);
  const out = new Map(pronounCandidates(english).map((c) => [c.index, c]));
  for (const index of required) {
    if (Number.isInteger(index) && words[index] && !out.has(index)) out.set(index, { index, word: words[index] });
  }
  return [...out.values()].sort((a, b) => a.index - b.index);
}

/** 처리하지 않은 지시어 후보 (비어 있으면 제출 가능) */
export function missingReferents(english: string, answers: ReferentAnswer[], required: number[] = []): { index: number; word: string }[] {
  const byIdx = new Map(answers.map((a) => [a.wordIndex, a]));
  return referentCandidates(english, required).filter((c) => !isAnswerComplete(byIdx.get(c.index)));
}

/** 승인 전 검토: 조회 성공 후 모든 항목을 선생님이 확인해야 한다. */
export function isReferentReviewComplete(loaded: boolean, hasError: boolean, indices: number[], reviewed: Set<number>): boolean {
  return loaded && !hasError && indices.every((index) => reviewed.has(index));
}

/** 승인창 항목 상태: 맞으면 숨기고 자동 통과, 틀림·확인 필요만 선생님에게 보인다. 원장 정답이 AI보다 우선. */
export type ReferentReviewStatus = "correct" | "wrong" | "check";
export function referentReviewStatus(answer: ReferentAnswer | undefined, master: ReferentAnswer | undefined, aiVerdict?: "correct" | "wrong" | "uncertain"): ReferentReviewStatus {
  if (!answer) return "check";
  if (master) return matchesMaster(answer, master) ? "correct" : "wrong";
  if (aiVerdict === "correct") return "correct";
  return aiVerdict === "wrong" ? "wrong" : "check";
}

/** 승인창 표시용 한 줄 */
export function describeAnswer(a: ReferentAnswer, words: string[]): string {
  if (a.kind === "in_sentence") return `${a.word} → ${words[a.targetIndex ?? -1] ?? "?"}`;
  if (a.kind === "outside") return `${a.word} → ${describeOutsideReferent(a.outsideText)} (문장 밖)`;
  return `${a.word} → ${a.nonPronounType ?? ""}`;
}

const norm = (s?: string | null) => (s ?? "").toLowerCase().replace(/^(the|a|an)\s+/, "").replace(/[^a-z0-9 ]/g, "").trim();

/** 정답(마스터)과 같은지. 정답이 없으면 null */
export function matchesMaster(a: ReferentAnswer, master?: ReferentAnswer): boolean | null {
  if (!master) return null;
  if (a.kind !== master.kind) return false;
  if (a.kind === "in_sentence") return a.targetIndex === master.targetIndex;
  if (a.kind === "outside") return norm(a.outsideText) === norm(master.outsideText);
  return a.nonPronounType === master.nonPronounType;
}

/** 제출 전 지시어 점검: 두 번까지 다시 고르게 하고, 그 뒤에도 틀리면 정답 확인 단계로 넘긴다. */
export { MAX_REFERENT_RETRIES } from "../../supabase/functions/_shared/referentReviewPolicy";
import { MAX_REFERENT_RETRIES } from "../../supabase/functions/_shared/referentReviewPolicy";
export function shouldBlockForWrongReferents(wrong: number[], retriesSoFar: number): boolean {
  return wrong.length > 0 && retriesSoFar < MAX_REFERENT_RETRIES;
}

/** 원장 정답이 모든 항목에 있으면 그 정답과 비교한 틀린 항목, 아니면 null(AI 점검 필요). */
export function wrongByMaster(answers: ReferentAnswer[], master: Map<number, ReferentAnswer>): number[] | null {
  if (!answers.length || !answers.every((a) => master.has(a.wordIndex))) return null;
  return answers.filter((a) => matchesMaster(a, master.get(a.wordIndex)) === false).map((a) => a.wordIndex);
}
