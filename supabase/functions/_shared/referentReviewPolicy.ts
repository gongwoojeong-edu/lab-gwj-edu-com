/** 학생 지시어 자가 점검은 두 번 다시 고른 뒤에만 틀린 항목의 정답을 공개한다. */
export const MAX_REFERENT_RETRIES = 2;
export interface ReferentJudgment {
  word_index: number;
  verdict: "correct" | "wrong" | "uncertain";
  correct_answer: string;
  reason: string;
}
export interface ReferentCorrection { wordIndex: number; answer: string }
export interface ReferentPrecheck { wrong: number[]; corrections: ReferentCorrection[] }

/** 초반 응답에는 정답·이유를 싣지 않고, 공개 후에도 틀린 항목의 정답만 보낸다. */
export function studentReferentPrecheck(items: ReferentJudgment[], retries: number): ReferentPrecheck {
  const wrong = items.filter((i) => i.verdict === "wrong");
  return {
    wrong: wrong.map((i) => i.word_index),
    corrections: retries >= MAX_REFERENT_RETRIES
      ? wrong.filter((i) => i.correct_answer.trim()).map((i) => ({ wordIndex: i.word_index, answer: i.correct_answer.trim() }))
      : [],
  };
}