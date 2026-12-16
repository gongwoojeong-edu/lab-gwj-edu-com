// AI 뼈대(SVOC) 정답 규칙 — 서버 함수와 화면이 함께 쓰는 순수 모듈.
// 주절은 S·V·O·C 모두, 종속절은 V·O·C만 의무(종속절 S는 생략 가능), 준동사·제목/구는 자유.
export type SkeletonElement = "S" | "V" | "O" | "C";
export type SkeletonClause = "main" | "sub" | "verbal" | "fragment";

export interface SkeletonItem {
  element: SkeletonElement;
  clause: SkeletonClause;
  /** 공백으로 나눈 단어 번호(0부터), 양 끝 포함 */
  start: number;
  end: number;
  /** 성분의 중심 단어 번호 */
  head: number;
}

export interface StudentSkeletonRange {
  ownerId: string;
  element: string;
  start: number;
  end: number;
}

/** 세 번 틀리면 정답을 공개한다. */
export const WRONG_ATTEMPTS_BEFORE_REVEAL = 3;

const ELEMENTS = ["S", "V", "O", "C"];
const CLAUSES = ["main", "sub", "verbal", "fragment"];

export const isRequiredSkeletonItem = (item: SkeletonItem): boolean =>
  item.clause === "main" || (item.clause === "sub" && item.element !== "S");

/** 첫 학습과 재학습은 뼈대를 확인하고, 과거 해석 열람은 다시 막지 않는다. */
export const shouldCheckSkeletonOnEntry = (input: {
  masterMode: boolean;
  analysisIncluded: boolean;
  translationDone: boolean;
  redoRequested: boolean;
}): boolean => !input.masterMode && input.analysisIncluded && (!input.translationDone || input.redoRequested);

/** 원장 정답 예외는 주절의 S·V가 실제로 등록된 경우에만 적용한다. */
export const hasMasterMainSkeleton = (rows: Array<{ progress: unknown }>): boolean => {
  let hasSubject = false;
  let hasVerb = false;
  for (const row of rows) {
    const p = (row.progress ?? {}) as { element?: string; pos?: string; role?: string };
    const element = normalizeSkeletonElement(p.element);
    if (element === "S" || p.role === "주어") hasSubject = true;
    if (element === "V" || p.pos === "동사" || p.pos === "verb") hasVerb = true;
  }
  return hasSubject && hasVerb;
};

/** 학생이 고른 성분 표기(I.O, D.O, O.C, S.C 등)를 뼈대 글자로 맞춘다. */
export const normalizeSkeletonElement = (raw: string | null | undefined): SkeletonElement | null => {
  const v = String(raw ?? "").trim().toUpperCase();
  if (!v) return null;
  if (v === "V") return "V";
  if (v.endsWith("C")) return "C";
  if (v.endsWith("O")) return "O";
  if (v.endsWith("S")) return "S";
  return null;
};

/** AI 응답 검증 — 일반 문장은 주절 동사가 필요하고, 명시된 제목·구만 동사와 성분이 없을 수 있다. */
export const parseSkeletonItems = (
  raw: unknown,
  wordCount: number,
  options: { allowFragment?: boolean } = {},
): SkeletonItem[] | null => {
  if (!Array.isArray(raw) || wordCount <= 0) return null;
  const items: SkeletonItem[] = [];
  for (const r of raw) {
    const o = r as Record<string, unknown>;
    const start = Number(o?.start), end = Number(o?.end), head = Number(o?.head);
    if (!ELEMENTS.includes(String(o?.element)) || !CLAUSES.includes(String(o?.clause))) return null;
    if (options.allowFragment === true && o.clause !== "fragment") return null;
    if (options.allowFragment !== true && o.clause === "fragment") return null;
    if (![start, end, head].every(Number.isInteger)) return null;
    if (start < 0 || end >= wordCount || start > end || head < start || head > end) return null;
    items.push({ element: o.element as SkeletonElement, clause: o.clause as SkeletonClause, start, end, head });
  }
  if (options.allowFragment !== true && !items.some((i) => i.clause === "main" && i.element === "V")) return null;
  return items;
};

const overlaps = (a: { start: number; end: number }, b: { start: number; end: number }) => a.start <= b.end && b.start <= a.end;
const covers = (s: StudentSkeletonRange, item: SkeletonItem) =>
  overlaps(s, item) && (item.element === "V" || (s.start <= item.head && item.head <= s.end));

export interface SkeletonCheckResult {
  passed: boolean;
  requiredTotal: number;
  /** 아직 맞히지 못한 의무 뼈대 */
  unmet: SkeletonItem[];
  /** 뼈대 자리에 다른 성분을 고른 학생 분석 */
  wrongOwnerIds: string[];
}

export const checkSkeleton = (items: SkeletonItem[], student: StudentSkeletonRange[]): SkeletonCheckResult => {
  const required = items.filter(isRequiredSkeletonItem);
  const unmet = required.filter(
    (item) => !student.some((s) => normalizeSkeletonElement(s.element) === item.element && covers(s, item)),
  );
  const wrong = new Set<string>();
  unmet.forEach((item) => student.forEach((s) => { if (covers(s, item)) wrong.add(s.ownerId); }));
  return { passed: unmet.length === 0, requiredTotal: required.length, unmet, wrongOwnerIds: [...wrong] };
};
