export type RelearningStep = "pre" | "analysis" | "translation";

export const RELEARNING_STEP_LABELS: Record<RelearningStep, string> = {
  pre: "단어부터",
  analysis: "구문분석부터",
  translation: "한글해석만",
};

export function teacherRelearningStep(active: boolean, grade: string | null | undefined, step: unknown): RelearningStep | null {
  return active && grade === "redo" && (step === "pre" || step === "analysis" || step === "translation") ? step : null;
}

/** Reset only the on-screen work, never historical submissions or pass records. */
export function relearningEntryState(step: RelearningStep) {
  return { translationDone: false, analysisDone: step === "translation", preDone: step !== "pre", wordtestDone: step !== "pre" };
}

export function resolveRelearningChoice(assigned: RelearningStep | null, selected: RelearningStep): RelearningStep {
  return assigned ?? selected;
}

export function resumeRelearningStep(assigned: RelearningStep, wordsDone: boolean, wordtestDone: boolean, analysisDone: boolean): RelearningStep | "wordtest" {
  if (assigned === "translation") return "translation";
  if (assigned === "pre" && !wordsDone) return "pre";
  if (assigned === "pre" && !wordtestDone) return "wordtest";
  return analysisDone ? "translation" : "analysis";
}

/** Only a relearning session may intentionally enter translation without regrading analysis. */
export function allowsRelearningTranslation(relearning: boolean, selected: RelearningStep | null): boolean {
  return relearning && selected === "translation";
}