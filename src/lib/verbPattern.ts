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
  return preceding[0]?.ownerId ?? subjects.sort((a, b) => Math.abs(Math.min(...a.indices) - start) - Math.abs(Math.min(...b.indices) - start))[0]?.ownerId;
}