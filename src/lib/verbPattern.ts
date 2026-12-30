/** Sentence patterns are independent of number, tense and voice. */
export const VERB_PATTERNS = ['1V', '2V', '3V', '4V', '5V'] as const;
export type VerbPattern = typeof VERB_PATTERNS[number];
export function isVerbPattern(value: unknown): value is VerbPattern {
  return VERB_PATTERNS.some(pattern => pattern === value);
}
export function selectVerbPattern(current: VerbPattern | null | undefined, next: VerbPattern): VerbPattern | null {
  return current === next ? null : next;
}

interface PatternOwner {
  ownerId: string;
  element?: string;
  indices: number[];
  clause?: boolean;
  /** 5·8번만 고른 준동사 주어처럼 별도 S 표시가 없는 후보. */
  verbalSubjectCandidate?: boolean;
}

/** Keep the existing subject-owned grading record while choosing above its verb. */
export function patternSubjectForVerb(verbId: string, owners: PatternOwner[]): string | undefined {
  const verb = owners.find(owner => owner.ownerId === verbId && owner.element === 'V');
  if (!verb?.indices.length) return undefined;
  const scope = (owner: PatternOwner) => owners.filter(clause => clause.clause && clause.ownerId !== owner.ownerId
    && owner.indices.every(index => clause.indices.includes(index))).map(clause => clause.ownerId).sort().join('|');
  const verbScope = scope(verb);
  const start = Math.min(...verb.indices);
  const subjects = owners.filter(owner => owner.element === 'S' && owner.indices.length && scope(owner) === verbScope);
  const preceding = subjects.filter(owner => Math.max(...owner.indices) < start)
    .sort((a, b) => Math.max(...b.indices) - Math.max(...a.indices));
  const explicitSubject = preceding[0]?.ownerId ?? subjects.sort((a, b) => Math.abs(Math.min(...a.indices) - start) - Math.abs(Math.min(...b.indices) - start))[0]?.ownerId;
  if (explicitSubject) return explicitSubject;
  // 준동사 번호만 고른 주어는 S 배지가 없으므로, 동사 앞의 5·8번 선택을 주어 후보로 연결한다.
  return owners.filter(owner => owner.verbalSubjectCandidate && owner.indices.length && scope(owner) === verbScope
    && Math.max(...owner.indices) < start)
    .sort((a, b) => Math.max(...b.indices) - Math.max(...a.indices))[0]?.ownerId;
}
