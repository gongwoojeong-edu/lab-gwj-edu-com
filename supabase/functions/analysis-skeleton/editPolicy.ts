import { parseSkeletonItems, requiresMainSubjectPattern, SKELETON_RULES_VERSION, type SkeletonItem } from "../_shared/skeletonPolicy.ts";

export const MANUAL_SKELETON_MODEL = `teacher#${SKELETON_RULES_VERSION}`;
export const canEditSkeleton = (roles: readonly string[]) => roles.includes("admin") || roles.includes("teacher");
export const reusableSkeleton = (model: string | null, expected: string) => model === expected || model === MANUAL_SKELETON_MODEL;

/** 규칙 변경 때 원장 정답의 범위·성분은 보존하고, 없는 형식만 같은 주어에서 보충한다. */
export const addMissingTeacherPatterns = (teacher: SkeletonItem[], generated: SkeletonItem[], words: string[] = []): SkeletonItem[] | null => {
  const items = teacher.map(i => requiresMainSubjectPattern(i, teacher, words) && !i.pattern
    ? { ...i, pattern: generated.find(g => g.element === "S" && g.clause === "main" && g.head === i.head)?.pattern } : i);
  // New conjunction evidence is added without overwriting a teacher's edited answers.
  for (const item of generated.filter(i => i.element === "conjunction")) {
    if (!teacher.some(t => t.element === "conjunction" && t.start === item.start && t.end === item.end)) items.push(item);
  }
  return items.some(i => requiresMainSubjectPattern(i, items, words) && !i.pattern) ? null : items;
};

export const validateSkeletonEdit = (raw: unknown, words: string[]): SkeletonItem[] | null => {
  if (!Array.isArray(raw) || !raw.length) return null;
  return parseSkeletonItems(raw, words.length, { allowFragment: raw.every((i) => i?.clause === "fragment") });
};

/** Never is an adverb, not part of the finite verb answer span. */
export const excludeNeverFromVerbs = (items: SkeletonItem[], words: string[]): SkeletonItem[] => items.map((item) => {
  if (item.element !== "V") return item;
  const isNever = (index: number) => words[index]?.toLowerCase().replace(/[^a-z]/g, "") === "never";
  let { start, end } = item;
  while (start < end && isNever(start)) start++;
  while (end > start && isNever(end)) end--;
  return { ...item, start, end, head: Math.max(start, Math.min(end, item.head)) };
});

/** 유도부사 there/here는 주어가 아니다 — 그 단어만을 주어로 잡은 AI 정답을 걸러 낸다. */
export const hasExpletiveSubject = (items: SkeletonItem[], words: string[]): boolean => items.some((item) =>
  item.element === "S" && item.start === item.end && /^(there|here)$/.test((words[item.start] ?? "").toLowerCase().replace(/[^a-z]/g, "")));
