// AI 뼈대(SVOC) 정답 게이트 — 규칙은 supabase/functions/_shared/skeletonPolicy.ts 한 곳에 둔다.
import { supabase } from "@/integrations/supabase/client";
import type { SentenceToken } from "@/data/sentences";
import { buildAnalysisElementRanges, buildUnitToDisplayWordMap, fetchOwnCompletedAnalysis } from "@/lib/translationAnalysis";
import { SKELETON_RULES_VERSION, type SkeletonItem, type StudentSkeletonRange } from "../../supabase/functions/_shared/skeletonPolicy";

export type { SkeletonItem, StudentSkeletonRange };
export { shouldCheckSkeletonOnEntry, skeletonLocksTranslationTab } from "../../supabase/functions/_shared/skeletonPolicy";

export interface SkeletonGateState {
  /** false면 이 문장은 AI 뼈대 게이트를 쓰지 않는다(원문이 없는 문장). */
  gate: boolean;
  requiredTotal: number;
  wrongCount: number;
  revealAfter: number;
  /** 뼈대를 맞힌(또는 선생님 확인으로 건너뛴) 시각 — 없으면 아직 통과 전 */
  passedAt: string | null;
  /** Saved teacher approval overrides grading and analysis-completion gates. */
  skippedByTeacher?: boolean;
  /** 3번 틀린 뒤(또는 선생님)에게만 내려오는 의무 뼈대 정답 */
  answers: SkeletonItem[] | null;
  /** 정답 공개 뒤 채점에서 아직 맞지 않은 항목 */
  unmet?: SkeletonItem[] | null;
  /** unmet와 같은 순서: 그 자리에 내가 고른 분석(없으면 null) */
  mine?: (StudentSkeletonRange | null)[] | null;
  /** 정답에 없는데 내가 덧붙인 S·V·O·C 표시 */
  extra?: StudentSkeletonRange[] | null;
  /** 문장의 교재 커리큘럼 기준 준동사 의무 여부 (학생 실제 학년 아님) */
  verbalRequired: boolean;
  curriculumLevel?: string | null;
  /** 선생님에게만: 전체 뼈대 */
  items?: SkeletonItem[];
}

export interface SkeletonCheckOutcome extends SkeletonGateState {
  passed: boolean;
  unmetCount: number;
  wrongOwnerIds: string[];
}

const invoke = async <T,>(body: Record<string, unknown>): Promise<T> => {
  const { data, error } = await supabase.functions.invoke("analysis-skeleton", { body: { ...body, rules: SKELETON_RULES_VERSION } });
  if (error) throw new Error(error.message || "뼈대 정답을 불러오지 못했어요");
  if (!data || data.ok === false) throw new Error(String(data?.error ?? "뼈대 정답을 불러오지 못했어요"));
  return data as T;
};

const normalize = (d: Partial<SkeletonGateState>): SkeletonGateState => ({
  gate: d.gate === true,
  requiredTotal: d.requiredTotal ?? 0,
  wrongCount: d.wrongCount ?? 0,
  revealAfter: d.revealAfter ?? 3,
  passedAt: d.passedAt ?? null,
  skippedByTeacher: d.skippedByTeacher === true,
  answers: d.answers ?? null,
  unmet: d.unmet ?? null,
  mine: d.mine ?? null,
  extra: d.extra ?? null,
  verbalRequired: d.verbalRequired ?? true,
  curriculumLevel: d.curriculumLevel ?? null,
  items: d.items,
});

export const ensureSkeleton = async (sentenceId: string, regenerate = false): Promise<SkeletonGateState> =>
  normalize(await invoke<Partial<SkeletonGateState>>({ mode: regenerate ? "regenerate" : "ensure", sentenceId }));

export const saveSkeleton = async (sentenceId: string, english: string, items: SkeletonItem[]): Promise<SkeletonItem[]> =>
  (await invoke<{ items: SkeletonItem[] }>({ mode: "save", sentenceId, english, items })).items;

export const sentenceWords = (english: string): string[] => english.trim().split(/\s+/).filter(Boolean);

/** Only revealed, unselected conjunctions get a word-level cue; broad object shading is not a selection. */
export const missingConjunctionUnits = (state: SkeletonGateState | undefined, tokens: SentenceToken[], english: string): Set<number> => {
  if (!state?.answers || state.passedAt || state.skippedByTeacher || state.wrongCount < state.revealAfter) return new Set();
  const heads = new Set((state.unmet ?? []).filter((item, i) =>
    item.element === "conjunction" && state.mine?.[i] === null
  ).map(item => item.head));
  return new Set(buildUnitToDisplayWordMap(tokens, sentenceWords(english))
    .flatMap((word, unit) => heads.has(word) ? [unit] : []));
};

/** 저장된 내 분석을 AI 뼈대와 비교한다. 정답 내용은 3번 틀리기 전에는 내려오지 않는다. */
export const checkMySkeleton = async (
  sentenceId: string,
  english: string,
  tokens: SentenceToken[],
): Promise<SkeletonCheckOutcome> => {
  const answers = await fetchOwnCompletedAnalysis(sentenceId);
  const ranges = buildAnalysisElementRanges(answers, tokens, sentenceWords(english));
  const d = await invoke<Partial<SkeletonCheckOutcome>>({ mode: "check", sentenceId, ranges });
  return {
    ...normalize(d),
    passed: d.gate !== true || d.passed === true,
    unmetCount: d.unmetCount ?? 0,
    wrongOwnerIds: d.wrongOwnerIds ?? [],
  };
};

/** 학생이 고른 분석을 정답 표기와 같은 말로 보여 준다. */
export const studentRangeLabel = (s: StudentSkeletonRange): string =>
  s.element === "PP" ? `전치사구·${s.usage ?? "용법 없음"}`
  : s.element === "conjunction" ? `접속사·${s.grammarId ?? "번호 없음"}${s.usage ? `·${s.usage}` : ""}`
  : s.element === "toV" ? `${s.usage === "명사" ? "5번" : s.usage === "형용사" ? "6번" : s.usage === "부사" ? "7번" : "번호 없음"}·to V${s.usage ? `·${s.usage}` : ""}`
  : s.element === "gerund" ? "8번·V-ing·명사"
  : s.element === "participle" ? `${s.usage === "형용사" ? "9번" : s.usage === "부사" ? "10번" : "번호 없음"}·${s.form ?? "V-ing"}${s.usage ? `·${s.usage}` : ""}`
  : `${s.element}${s.pattern ? `·${s.pattern[0]}형식` : ""}`;

const CLAUSE_LABEL: Record<SkeletonItem["clause"], string> = { main: "주절", sub: "종속절", verbal: "준동사", fragment: "제목·구" };

export const skeletonItemLabel = (item: SkeletonItem, words: string[], items: SkeletonItem[] = []): { text: string; clause: string; element: string } => ({
  element: ["S", "O"].includes(item.element) && item.clause === "sub" && items.some(i => i.element === "conjunction" && i.grammarId === "12-1" && i.head === item.head)
    ? `${item.element === "S" ? "S.R.P (주격)" : "O.R.P (목적격)"}` : item.element === "conjunction" ? `접속사·${item.grammarId ?? ""}` : item.element === "toV" ? `${item.usage === "명사" ? "5" : item.usage === "형용사" ? "6" : "7"}번·to V·${item.usage ?? ""}`
    : item.element === "gerund" ? "8번·V-ing·명사"
    : item.element === "participle" ? `${item.usage === "형용사" ? "9" : "10"}번·${item.form === "p.p." ? "p.p." : "V-ing"}·${item.usage ?? ""}`
    : item.element === "PP" ? `전치사구·${item.usage ?? ""}` : item.pattern ? `${item.element}·${item.pattern[0]}형식` : item.element,
  text: words.slice(item.start, item.end + 1).join(" "),
  clause: CLAUSE_LABEL[item.clause],
});
