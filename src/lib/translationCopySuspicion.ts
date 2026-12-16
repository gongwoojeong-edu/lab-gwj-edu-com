export const COPY_SUSPICION_THRESHOLD = 0.95;

/**
 * 띄어쓰기와 문장부호·기호는 비교에서 제외한다.
 * 한글 자모 분해를 막기 위해 NFKC로 정규화한다.
 */
export function normalizeTranslationForComparison(text: string): string {
  return text
    .normalize("NFKC")
    .toLocaleLowerCase("ko-KR")
    .replace(/[\s\p{P}\p{S}]+/gu, "");
}

function characterCounts(text: string): Map<string, number> {
  const counts = new Map<string, number>();
  for (const character of text) counts.set(character, (counts.get(character) ?? 0) + 1);
  return counts;
}

/** 0~1 사이 어순 무관 글자 일치율. 정답이나 학생 해석이 없으면 판정하지 않는다. */
export function getTranslationCopySimilarity(
  studentTranslation: string | null | undefined,
  answerKey: string | null | undefined,
): number | null {
  const student = normalizeTranslationForComparison(studentTranslation ?? "");
  const answer = normalizeTranslationForComparison(answerKey ?? "");
  if (!student || !answer) return null;
  const remaining = characterCounts(answer);
  let matched = 0;
  for (const character of student) {
    const count = remaining.get(character) ?? 0;
    if (count > 0) {
      matched += 1;
      remaining.set(character, count - 1);
    }
  }
  return matched / Math.max(student.length, answer.length);
}

export function isTranslationCopySuspect(similarity: number | null | undefined): boolean {
  return similarity !== null && similarity !== undefined && similarity >= COPY_SUSPICION_THRESHOLD;
}
