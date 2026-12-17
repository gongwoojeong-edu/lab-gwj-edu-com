export type RelearningStep = "analysis" | "translation";

/** Only a relearning session may intentionally enter translation without regrading analysis. */
export function allowsRelearningTranslation(relearning: boolean, selected: RelearningStep | null): boolean {
  return relearning && selected === "translation";
}