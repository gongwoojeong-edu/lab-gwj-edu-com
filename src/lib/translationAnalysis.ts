import { getCurrentUserId } from "@/lib/authState";
import { buildWordUnitsFromTokens } from "@/lib/analysisCompare";
import { analysisElementLabel, isVerbalGrammarId, grammarSelectedElement, inferGrammarId, type FlatGrammarProgress } from "@/lib/grammarTable";
import { supabase } from "@/integrations/supabase/client";
import type { SentenceToken } from "@/data/sentences";

interface NestedAnalysisProgress extends FlatGrammarProgress {
  etc?: { kind?: string; role?: string };
  kind?: string;
  subjectPattern?: string | null;
  noun?: FlatGrammarProgress;
  adj?: FlatGrammarProgress;
  adv?: FlatGrammarProgress;
}

export type TranslationAnalysisAnswers = Record<string, NestedAnalysisProgress>;

/** 한글해석 원문에는 로그인한 학생이 완료한 분석만 표시한다. */
export const fetchOwnCompletedAnalysis = async (sentenceId: string): Promise<TranslationAnalysisAnswers> => {
  const userId = await getCurrentUserId();
  if (!userId) return {};
  const { data, error } = await supabase
    .from("owner_progress")
    .select("owner_id, progress")
    .eq("sentence_id", sentenceId)
    .eq("user_id", userId)
    .eq("completed", true);
  if (error) throw error;
  const answers: TranslationAnalysisAnswers = {};
  (data ?? []).forEach((row) => {
    const progress = row.progress as NestedAnalysisProgress | null;
    if (progress && typeof progress === "object") answers[row.owner_id] = progress;
  });
  return answers;
};

const POS_BY_LEGACY_NAME: Record<string, string> = {
  noun: "명사",
  adj: "형용사",
  adv: "부사",
  verb: "동사",
  etc: "기타",
};

/** 평면·예전 중첩 저장 형식을 하나의 평면 선택으로 읽는다. */
const flattenAnalysisProgress = (progress: NestedAnalysisProgress): FlatGrammarProgress => {
  const pos = POS_BY_LEGACY_NAME[progress.pos ?? ""] ?? progress.pos;
  const nested = pos === "명사" ? progress.noun : pos === "형용사" ? progress.adj : pos === "부사" ? progress.adv : undefined;
  return {
    ...nested,
    ...progress,
    pos,
    role: progress.role ?? nested?.role,
    element: progress.element ?? nested?.element,
    form: progress.form ?? nested?.form,
  };
};

/** 저장 형식(평면·예전 중첩 형식)에서 학생이 고른 문장성분만 읽는다. */
export const translationAnalysisElement = (progress: NestedAnalysisProgress | null | undefined): string | undefined => {
  if (!progress) return undefined;
  const flat = flattenAnalysisProgress(progress);
  if (flat.pos === "동사") return "V";
  const selected = grammarSelectedElement(flat);
  return selected && selected !== "성분 없음" ? selected : undefined;
};

/** 학생이 to부정사(어법테이블 5·6·7번)로 고른 경우 그 용법(명사·형용사·부사)을 읽는다. */
export const translationAnalysisToVUsage = (progress: NestedAnalysisProgress | null | undefined): string | undefined => {
  if (!progress) return undefined;
  const flat = flattenAnalysisProgress(progress);
  return flat.form === "to V" && ["명사", "형용사", "부사"].includes(flat.pos ?? "") ? (flat.pos as string) : undefined;
};

/** 어법테이블 5~10번의 준동사 형태와 용법을 읽는다. */
export const translationAnalysisVerbal = (progress: NestedAnalysisProgress | null | undefined):
  { element: "toV" | "gerund" | "participle"; usage: string; form?: "V-ing" | "p.p." } | undefined => {
  if (!progress) return undefined;
  const flat = flattenAnalysisProgress(progress);
  const usage = translationAnalysisToVUsage(progress);
  if (usage) return { element: "toV", usage };
  if (flat.pos === "명사" && flat.form === "V-ing") return { element: "gerund", usage: "명사" };
  if (!["형용사", "부사"].includes(flat.pos ?? "")) return undefined;
  if (!["V-ing/PP", "ing/pp", "V-ing", "p.p.", "PP"].includes(flat.form ?? "")) return undefined;
  const role = flat.role ?? "";
  const form = role.includes("p.p.") || flat.form === "p.p." || flat.form === "PP" ? "p.p."
    : role.includes("V-ing") || flat.form === "V-ing" ? "V-ing" : undefined;
  return form ? { element: "participle", usage: flat.pos as string, form } : undefined;
};

/** 분석 화면의 unit 번호를 문장부호를 붙여 보여 주는 해석 화면의 단어 번호로 변환한다. */
export const buildUnitToDisplayWordMap = (tokens: SentenceToken[], displayWords: string[]): number[] => {
  const units = buildWordUnitsFromTokens(tokens);
  const map: number[] = [];
  let displayIndex = 0;
  let consumed = 0;

  units.forEach((unit, unitIndex) => {
    if (displayIndex >= displayWords.length) {
      map[unitIndex] = -1;
      return;
    }
    map[unitIndex] = displayIndex;
    const display = displayWords[displayIndex];
    const unitWord = unit.word.replace(/\s+/g, "");
    const at = display.indexOf(unitWord, consumed);
    if (unitWord && at >= 0) consumed = at + unitWord.length;
    if (!unitWord || consumed >= display.length) {
      displayIndex += 1;
      consumed = 0;
    }
  });
  return map;
};

const ownerAnchorUnit = (ownerId: string, tokens: SentenceToken[]): number => {
  const units = buildWordUnitsFromTokens(tokens);
  const parts = ownerId.split("::");
  if (parts[0] === "span" || parts[0] === "__span__") {
    const [start, end] = (parts[2] ?? "").split("-").map(Number);
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end < start) return -1;
    for (let i = start; i <= end && i < units.length; i += 1) {
      if (units[i]?.tokenId) return i;
    }
    return start < units.length ? start : -1;
  }

  const unitIndex = Number(parts[parts.length - 1]);
  if (!Number.isInteger(unitIndex)) return -1;
  const tokenId = parts.slice(0, -1).join("::");
  if (units[unitIndex]?.tokenId === tokenId) return unitIndex;
  return units.findIndex((unit) => unit.tokenId === tokenId);
};

/** 여러 단어로 이루어진 성분은 분석 화면과 같이 첫 단어 위에 한 번만 표시한다. */
export const buildTranslationAnalysisLabels = (
  answers: TranslationAnalysisAnswers,
  tokens: SentenceToken[],
  displayWords: string[],
  showGrammarNumbers = false,
): Record<number, string[]> => {
  const labels: Record<number, string[]> = {};
  const unitToDisplayWord = buildUnitToDisplayWordMap(tokens, displayWords);
  Object.entries(answers).forEach(([ownerId, progress]) => {
    const element = translationAnalysisElement(progress);
    const skeletonElements = ["S.R.P", "O.R.P", "S", "V", "O", "C", "I.O", "D.O", "S.C", "O.C", "to V의 o", "V-ing의 o", "전치사의 o"];
    const grammarId = inferGrammarId(flattenAnalysisProgress(progress));
    const label = ["to V의 o", "V-ing의 o", "전치사의 o"].includes(element ?? "") ? analysisElementLabel(element!) : isVerbalGrammarId(grammarId) ? grammarId : showGrammarNumbers && !skeletonElements.includes(element ?? "")
      ? inferGrammarId(flattenAnalysisProgress(progress))
      : element ? analysisElementLabel(element) : undefined;
    if (!label) return;
    const unitIndex = ownerAnchorUnit(ownerId, tokens);
    const displayIndex = unitToDisplayWord[unitIndex] ?? -1;
    if (displayIndex < 0 || displayIndex >= displayWords.length) return;
    labels[displayIndex] = [...new Set([...(labels[displayIndex] ?? []), label])];
    if (element === "S" && /^[1-5]V$/.test(progress.subjectPattern ?? "")) {
      labels[displayIndex].push(`${progress.subjectPattern![0]}형식`);
    }
  });
  return labels;
};

/** 한 owner가 차지하는 unit 범위(양 끝 포함). */
const ownerUnitRange = (ownerId: string, tokens: SentenceToken[]): [number, number] | null => {
  const parts = ownerId.split("::");
  if (parts[0] === "span" || parts[0] === "__span__") {
    const [start, end] = (parts[2] ?? "").split("-").map(Number);
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end < start) return null;
    return [start, end];
  }
  const unit = ownerAnchorUnit(ownerId, tokens);
  return unit < 0 ? null : [unit, unit];
};

export interface AnalysisElementRange {
  pattern?: string;
  ownerId: string;
  grammarId?: string;
  element: string;
  /** 공백으로 나눈 원문 단어 번호, 양 끝 포함 */
  start: number;
  end: number;
  /** 준동사에 대해 학생이 고른 용법 */
  usage?: string;
  form?: string;
}

/** AI 뼈대 정답과 비교할 수 있도록 학생 분석을 "성분 + 원문 단어 범위"로 바꾼다. */
export const buildAnalysisElementRanges = (
  answers: TranslationAnalysisAnswers,
  tokens: SentenceToken[],
  displayWords: string[],
): AnalysisElementRange[] => {
  const unitToDisplayWord = buildUnitToDisplayWordMap(tokens, displayWords);
  const ranges: AnalysisElementRange[] = [];
  Object.entries(answers).forEach(([ownerId, progress]) => {
    const element = translationAnalysisElement(progress);
    const verbal = translationAnalysisVerbal(progress);
    const flat = flattenAnalysisProgress(progress);
    const grammarId = flat.form === "접SV" ? inferGrammarId(flat) : undefined;
    const conjunctionId = grammarId && /^(11|12|13)-/.test(grammarId) ? grammarId
      : flat.pos === "기타" && (progress.etc?.kind ?? progress.kind) === "접속"
        && ["병렬", "상관", "유사관대"].includes(progress.etc?.role ?? flat.role ?? "") ? (progress.etc?.role ?? flat.role) : undefined;
    const prepositional = flat.form === "전N" && ["형용사", "부사"].includes(flat.pos ?? "");
    const unitRange = ownerUnitRange(ownerId, tokens);
    if ((!element && !verbal && !prepositional && !conjunctionId) || !unitRange) return;
    const idx: number[] = [];
    for (let u = unitRange[0]; u <= unitRange[1]; u += 1) {
      const d = unitToDisplayWord[u] ?? -1;
      if (d >= 0 && d < displayWords.length) idx.push(d);
    }
    if (idx.length === 0) return;
    const start = Math.min(...idx), end = Math.max(...idx);
    if (element) ranges.push({ ownerId, element: element === "S.R.P" ? "S" : element === "O.R.P" ? "O" : element, start, end, ...(element === "S" && /^[1-5]V$/.test(progress.subjectPattern ?? "") ? { pattern: progress.subjectPattern! } : {}) });
    // 준동사는 문장성분과 별개로 형태·용법도 함께 보낸다.
    if (verbal) ranges.push({
      ownerId, ...verbal, start, end,
      ...(!element && /^[1-5]V$/.test(progress.subjectPattern ?? "") ? { pattern: progress.subjectPattern! } : {}),
    });
    if (conjunctionId) ranges.push({ ownerId, element: "conjunction", grammarId: conjunctionId, start, end, ...(conjunctionId === "12-1" && ["S.R.P", "O.R.P"].includes(element ?? "") ? { usage: element } : {}) });
    if (prepositional) ranges.push({ ownerId, element: "PP", usage: flat.pos!, start, end });
  });
  return ranges;
};
