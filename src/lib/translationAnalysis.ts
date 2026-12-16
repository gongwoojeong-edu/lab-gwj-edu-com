import { getCurrentUserId } from "@/lib/authState";
import { buildWordUnitsFromTokens } from "@/lib/analysisCompare";
import { grammarSelectedElement, type FlatGrammarProgress } from "@/lib/grammarTable";
import { supabase } from "@/integrations/supabase/client";
import type { SentenceToken } from "@/data/sentences";

interface NestedAnalysisProgress extends FlatGrammarProgress {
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

/** 저장 형식(평면·예전 중첩 형식)에서 학생이 고른 문장성분만 읽는다. */
export const translationAnalysisElement = (progress: NestedAnalysisProgress | null | undefined): string | undefined => {
  if (!progress) return undefined;
  const pos = POS_BY_LEGACY_NAME[progress.pos ?? ""] ?? progress.pos;
  if (pos === "동사") return "V";
  const nested = pos === "명사" ? progress.noun : pos === "형용사" ? progress.adj : pos === "부사" ? progress.adv : undefined;
  const selected = grammarSelectedElement({
    ...nested,
    ...progress,
    pos,
    role: progress.role ?? nested?.role,
    element: progress.element ?? nested?.element,
    form: progress.form ?? nested?.form,
  });
  return selected && selected !== "성분 없음" ? selected : undefined;
};

/** 분석 화면의 unit 번호를 문장부호를 붙여 보여 주는 해석 화면의 단어 번호로 변환한다. */
const buildUnitToDisplayWordMap = (tokens: SentenceToken[], displayWords: string[]): number[] => {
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
): Record<number, string[]> => {
  const labels: Record<number, string[]> = {};
  const unitToDisplayWord = buildUnitToDisplayWordMap(tokens, displayWords);
  Object.entries(answers).forEach(([ownerId, progress]) => {
    const element = translationAnalysisElement(progress);
    if (!element) return;
    const unitIndex = ownerAnchorUnit(ownerId, tokens);
    const displayIndex = unitToDisplayWord[unitIndex] ?? -1;
    if (displayIndex < 0 || displayIndex >= displayWords.length) return;
    labels[displayIndex] = [...new Set([...(labels[displayIndex] ?? []), element])];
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
  ownerId: string;
  element: string;
  /** 공백으로 나눈 원문 단어 번호, 양 끝 포함 */
  start: number;
  end: number;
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
    const unitRange = ownerUnitRange(ownerId, tokens);
    if (!element || !unitRange) return;
    const idx: number[] = [];
    for (let u = unitRange[0]; u <= unitRange[1]; u += 1) {
      const d = unitToDisplayWord[u] ?? -1;
      if (d >= 0 && d < displayWords.length) idx.push(d);
    }
    if (idx.length === 0) return;
    ranges.push({ ownerId, element, start: Math.min(...idx), end: Math.max(...idx) });
  });
  return ranges;
};
