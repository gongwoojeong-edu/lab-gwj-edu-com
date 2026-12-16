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

function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  // 두 행만 유지해 긴 해석에서도 메모리 사용을 줄인다.
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  let current = new Array<number>(b.length + 1);
  for (let i = 1; i <= a.length; i += 1) {
    current[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      current[j] = Math.min(
        current[j - 1] + 1,
        previous[j] + 1,
        previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    [previous, current] = [current, previous];
  }
  return previous[b.length];
}

/** 0~1 사이 글자 일치율. 정답이나 학생 해석이 없으면 판정하지 않는다. */
export function getTranslationCopySimilarity(
  studentTranslation: string | null | undefined,
  answerKey: string | null | undefined,
): number | null {
  const student = normalizeTranslationForComparison(studentTranslation ?? "");
  const answer = normalizeTranslationForComparison(answerKey ?? "");
  if (!student || !answer) return null;
  const distance = levenshteinDistance(student, answer);
  return 1 - distance / Math.max(student.length, answer.length);
}

export function isTranslationCopySuspect(similarity: number | null | undefined): boolean {
  return similarity !== null && similarity !== undefined && similarity >= COPY_SUSPICION_THRESHOLD;
}
