/** Sentence patterns are independent of number, tense and voice. */
export const VERB_PATTERNS = ['1V', '2V', '3V', '4V', '5V'] as const;
export type VerbPattern = typeof VERB_PATTERNS[number];
export function isVerbPattern(value: unknown): value is VerbPattern {
  return VERB_PATTERNS.some(pattern => pattern === value);
}
export function selectVerbPattern(current: VerbPattern | null | undefined, next: VerbPattern): VerbPattern | null {
  return current === next ? null : next;
}