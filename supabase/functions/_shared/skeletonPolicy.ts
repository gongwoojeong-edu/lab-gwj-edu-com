// AI 뼈대(SVOC) 정답 규칙 — 서버 함수와 화면이 함께 쓰는 순수 모듈.
// 주절은 S·V·O·C 모두, 종속절은 V·O·C만 의무(종속절 S는 생략 가능), 제목/구는 자유.
// 준동사 형태·용법은 커리큘럼 기준으로 초·중등부(L01~L06)는 의무, 고등부(L07~L10)는 선택이다.
// 학생의 실제 학년은 사용하지 않으며, 준동사 안쪽 목적어·보어는 항상 자유다.
export type SkeletonElement = "S" | "V" | "O" | "C" | "toV" | "gerund" | "participle" | "PP" | "conjunction";
export type ToVUsage = "명사" | "형용사" | "부사";
/** 저장된 AI 정답이 이 규칙판으로 만들어졌는지 구분한다. 규칙이 늘면 올려서 다시 만들게 한다. */
export const SKELETON_RULES_VERSION = "conj1";
export type SkeletonClause = "main" | "sub" | "verbal" | "fragment";

export const CONJUNCTION_CHOICES = ["11-1", "11-2", "11-3", "11-4", "11-5", "12-1", "12-2", "13-1", "13-2", "13-3", "13-4", "13-5", "13-6", "병렬", "상관", "유사관대"] as const;

export interface SkeletonItem {
  grammarId?: string;
  /** 주절 주어가 속한 문장의 형식. */
  pattern?: "1V" | "2V" | "3V" | "4V" | "5V";
  element: SkeletonElement;
  clause: SkeletonClause;
  /** 공백으로 나눈 단어 번호(0부터), 양 끝 포함 */
  start: number;
  end: number;
  /** 성분의 중심 단어 번호 (to부정사는 to 뒤의 동사) */
  head: number;
  /** 준동사의 명사·형용사·부사적 용법 */
  usage?: ToVUsage;
  /** 분사의 형태: 현재분사 또는 과거분사 */
  form?: "V-ing" | "p.p.";
}

export interface StudentSkeletonRange {
  grammarId?: string;
  pattern?: string;
  ownerId: string;
  element: string;
  start: number;
  end: number;
  /** 준동사에 대해 학생이 고른 용법(품사) */
  usage?: string;
  form?: string;
}

/** 세 번 틀리면 정답을 공개한다. */
export const WRONG_ATTEMPTS_BEFORE_REVEAL = 3;

const ELEMENTS = ["S", "V", "O", "C", "toV", "gerund", "participle", "PP", "conjunction"];
const USAGES = ["명사", "형용사", "부사"];
const CLAUSES = ["main", "sub", "verbal", "fragment"];

export const isVerbalSkeletonElement = (element: string): boolean =>
  ["toV", "gerund", "participle"].includes(element);

/** 예비고부터 고3까지는 고등부 커리큘럼으로 본다. 알 수 없는 레벨은 안전하게 준동사 의무를 유지한다. */
export const isHighSchoolCurriculum = (level: string | null | undefined): boolean =>
  ["L07", "L08", "L09", "L10"].includes(String(level ?? ""));
export const requiresVerbalSkeleton = (level: string | null | undefined): boolean => !isHighSchoolCurriculum(level);

/** 예전 화면이 볼 수 있는 정답 범위를 유지한다. */
export const skeletonItemsForRules = (items: SkeletonItem[], rules?: string): SkeletonItem[] => {
  if (rules === SKELETON_RULES_VERSION) return items;
  const hasPP = rules === "pattern1" || rules === "prep1";
  const hasVerbals = hasPP || rules === "verbals1";
  return items.filter(i => i.element !== "conjunction" && (i.element !== "PP" || hasPP)
    && (!isVerbalSkeletonElement(i.element) || hasVerbals || (rules === "toV1" && i.element === "toV")))
    .map(i => rules === "pattern1" ? i : (({ pattern: _pattern, ...item }) => item)(i));
};

export const isRequiredSkeletonItem = (item: SkeletonItem, curriculumLevel?: string | null): boolean =>
  item.element === "conjunction" ? item.clause !== "fragment" :
  (isVerbalSkeletonElement(item.element) || item.element === "PP")
    ? requiresVerbalSkeleton(curriculumLevel) && item.clause !== "fragment"
    : item.clause === "main" || (item.clause === "sub" && item.element !== "S");

/** 첫 학습과 재학습은 뼈대를 확인하고, 과거 해석 열람은 다시 막지 않는다. */
export const shouldCheckSkeletonOnEntry = (input: {
  masterMode: boolean;
  analysisIncluded: boolean;
  translationDone: boolean;
  redoRequested: boolean;
}): boolean => !input.masterMode && input.analysisIncluded && (!input.translationDone || input.redoRequested);

/**
 * 분석 화면에서 뼈대 확인을 통과하기 전에는 상단 '한글 해석' 탭도 잠근다.
 * 모든 단어를 분석하면 분석 완료로 표시되지만, 그것은 뼈대 정답 통과가 아니다.
 */
export const skeletonLocksTranslationTab = (input: {
  applies: boolean;
  analysisIncluded: boolean;
  translationDone: boolean;
  skipApproved: boolean;
  /** 뼈대 정답을 아직 불러오는 중이거나 불러오지 못함 */
  unresolved: boolean;
  gate: boolean | undefined;
  passedAt: string | null | undefined;
}): boolean => {
  if (!input.applies || !input.analysisIncluded || input.translationDone || input.skipApproved) return false;
  if (input.unresolved) return true;
  return input.gate === true && !input.passedAt;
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
    if (o.element === "conjunction" && !CONJUNCTION_CHOICES.includes(o.grammarId as typeof CONJUNCTION_CHOICES[number])) return null;
    const isVerbal = isVerbalSkeletonElement(String(o.element));
    if (o.pattern != null && (!/^[1-5]V$/.test(String(o.pattern)) || o.element !== "S" || o.clause !== "main")) return null;
    if (o.element === "PP" && !["형용사", "부사"].includes(String(o.usage))) return null;
    if (isVerbal && !USAGES.includes(String(o?.usage))) return null;
    if (o.element === "gerund" && o.usage !== "명사") return null;
    if (o.element === "participle" && (o.usage === "명사" || !["V-ing", "p.p."].includes(String(o.form)))) return null;
    items.push({
      element: o.element as SkeletonElement, clause: o.clause as SkeletonClause, start, end, head,
      ...(o.element === "conjunction" ? { grammarId: String(o.grammarId) } : {}),
      ...(isVerbal || o.element === "PP" ? { usage: o.usage as ToVUsage } : {}),
      ...(o.element === "participle" ? { form: o.form as "V-ing" | "p.p." } : {}),
      ...(o.pattern != null ? { pattern: o.pattern as SkeletonItem["pattern"] } : {}),
    });
  }
  if (options.allowFragment !== true && !items.some((i) => i.clause === "main" && i.element === "V")) return null;
  return items;
};

const overlaps = (a: { start: number; end: number }, b: { start: number; end: number }) => a.start <= b.end && b.start <= a.end;
const covers = (s: StudentSkeletonRange, item: SkeletonItem) =>
  item.element === "conjunction"
    ? s.start <= item.start && s.end >= item.end
    : item.element === "PP"
    ? s.element === "PP" && s.start === item.start && s.end === item.end
    : isVerbalSkeletonElement(item.element)
    ? isVerbalSkeletonElement(s.element) && s.start <= item.head && item.head <= s.end
    : (!isVerbalSkeletonElement(s.element) || ["S", "O", "C"].includes(item.element))
      && overlaps(s, item) && (item.element === "V" || (s.start <= item.head && item.head <= s.end));
const plainWord = (word: string | undefined) => String(word ?? "").toLowerCase().replace(/^[^a-z]+|[^a-z]+$/g, "");
/** 가주어 it과 진주어 to V는 같은 절이다. 형식은 it에만 두고 진주어에서 재요구하지 않는다. */
export const isExtraposedRealSubject = (item: SkeletonItem, items: SkeletonItem[], words: string[]): boolean => {
  if (item.element !== "S" || item.clause !== "main") return false;
  const infinitive = items.find(v => v.element === "toV" && v.usage === "명사" && v.start === item.start && v.end === item.end);
  if (!infinitive || plainWord(words[item.start]) !== "to") return false;
  const dummy = items.find(s => s.element === "S" && s.clause === "main" && s.start === s.end && s.end < item.start
    && /^(it|it's|it’s)$/.test(String(words[s.start] ?? "").toLowerCase().replace(/[.,!?;:]$/g, ""))
    && items.some(v => v.element === "V" && v.clause === "main" && v.start >= s.start && v.end < item.start
      && items.some(c => c.element === "C" && c.clause === "main" && c.start > v.end && c.end < item.start))
    && !items.some(c => c.element === "conjunction" && c.start > s.end && c.end < item.start));
  return !!dummy;
};
export const requiresMainSubjectPattern = (item: SkeletonItem, items: SkeletonItem[], words: string[]): boolean =>
  item.element === "S" && item.clause === "main" && !isExtraposedRealSubject(item, items, words);
export const normalizeExtraposedSubjectPatterns = (items: SkeletonItem[], words: string[]): SkeletonItem[] => items.map(item => {
  if (!item.pattern || !isExtraposedRealSubject(item, items, words)) return item;
  const { pattern: _pattern, ...subject } = item;
  return subject;
});
/** 보어 자리와 "no choice but to V"는 명사·형용사 용법으로 달리 가르치므로 둘 다 인정한다. */
export const acceptedSkeletonUsages = (item: SkeletonItem, items: SkeletonItem[], words: string[] = []): string[] => {
  if (item.element !== "toV") return [String(item.usage)];
  const noChoiceBut = plainWord(words[item.start - 1]) === "but"
    && words.slice(Math.max(0, item.start - 4), item.start - 1).some((word) => plainWord(word) === "choice");
  if (noChoiceBut) return ["명사", "형용사"];
  return items.some((c) => c.element === "C" && c.start === item.start && item.usage !== "부사")
    ? ["명사", "형용사"] : [String(item.usage)];
};
const matches = (s: StudentSkeletonRange, item: SkeletonItem, items: SkeletonItem[], words: string[]): boolean => {
  if (!covers(s, item)) return false;
  if (item.element === "conjunction") return s.element === "conjunction" && s.grammarId === item.grammarId
    && (item.grammarId !== "12-1" || !items.some(i => i.clause === "sub" && ["S", "O"].includes(i.element) && i.head === item.head)
      || items.some(i => i.clause === "sub" && i.head === item.head && (i.element === "S" && s.usage === "S.R.P" || i.element === "O" && s.usage === "O.R.P")));
  if (item.element === "PP") return s.usage === item.usage;
  if (isVerbalSkeletonElement(item.element)) return s.element === item.element
    && acceptedSkeletonUsages(item, items, words).includes(String(s.usage))
    && (item.element !== "participle" || s.form === item.form);
  // 5·8번처럼 준동사 번호만 골라도, 정답에서 같은 범위의 주어·목적어·보어인 경우에는
  // 별도 S/O/C 선택을 다시 요구하지 않는다. 주어 형식은 준동사 기록에 함께 실려 온다.
  if (isVerbalSkeletonElement(s.element) && ["S", "O", "C"].includes(item.element)) {
    const verbalKey = items.find(v => isVerbalSkeletonElement(v.element) && v.start === item.start && v.end === item.end);
    return !!verbalKey && matches(s, verbalKey, items, words) && (!item.pattern || s.pattern === item.pattern);
  }
  return normalizeSkeletonElement(s.element) === item.element && (!item.pattern || s.pattern === item.pattern);
};

export interface SkeletonCheckResult {
  passed: boolean;
  requiredTotal: number;
  /** 아직 맞히지 못한 의무 뼈대 */
  unmet: SkeletonItem[];
  /** 뼈대 자리에 다른 성분을 고른 학생 분석 */
  wrongOwnerIds: string[];
  /** 정답에 없는 자리에 학생이 덧붙인 S·V·O·C 표시 */
  unexpected: StudentSkeletonRange[];
}

/** 정답 공개 때 "내 선택"으로 보여 줄, 그 뼈대 자리를 가장 좁게 덮은 학생 분석. 없으면 null(아직 안 고름). */
export const studentPickFor = (item: SkeletonItem, student: StudentSkeletonRange[]): StudentSkeletonRange | null => {
  const sameKind = (s: StudentSkeletonRange) => item.element === "conjunction" ? s.element === "conjunction"
    : item.element === "PP" ? s.element === "PP"
    : isVerbalSkeletonElement(item.element) ? isVerbalSkeletonElement(s.element)
    : ["S", "O", "C"].includes(item.element)
      ? s.element !== "PP" && s.element !== "conjunction"
      : !isVerbalSkeletonElement(s.element) && s.element !== "PP" && s.element !== "conjunction";
  const over = student.filter((s) => sameKind(s) && s.start <= item.head && item.head <= s.end);
  return over.sort((a, b) => (a.end - a.start) - (b.end - b.start))[0] ?? null;
};

/** allItems: 예전 화면용으로 걸러지기 전의 전체 정답 — 준동사구 안쪽 자유 분석 범위를 잃지 않게 한다. */
export const checkSkeleton = (items: SkeletonItem[], student: StudentSkeletonRange[], words: string[] = [], curriculumLevel?: string | null, allItems: SkeletonItem[] = items): SkeletonCheckResult => {
  const required = items.filter((item) => isRequiredSkeletonItem(item, curriculumLevel));
  const unmet = required.filter((item) => !student.some((s) => matches(s, item, items, words)));
  const wrong = new Set<string>();
  // 다른 뼈대를 이미 맞힌 분석은 틀렸다고 표시하지 않는다 — 큰 주어·목적어 덩어리 안에 아직 안 고른 뼈대가 있을 뿐이다.
  const correct = (s: StudentSkeletonRange) => items.some((i) => matches(s, i, items, words));
  // S·V·O·C를 선택했다면 정답의 그 자리여야 한다(2026-12-30 원장 확정: 해야 할 것을 안 했거나
  // 하지 말아야 할 것을 했으면 오답). 큰 덩어리 안의 수식어·준동사를 따로 덧붙인 것도 막는다.
  // 종속절 S는 생략할 수 있지만 선택한 경우에는 맞아야 한다. 제목/구는 제외한다.
  // 준동사·전치사의 목적어 표시와 준동사구 안쪽의 목적어·보어는 자유 분석이라 검사하지 않는다.
  const verbalSpans = allItems.filter((i) => isVerbalSkeletonElement(i.element));
  const unexpected = student.filter((s) => {
    const element = normalizeSkeletonElement(s.element);
    if (!element || !["S", "V", "O", "C"].includes(element)) return false;
    if (!items.some((i) => i.clause !== "fragment")) return false;
    if (/의 o$/i.test(String(s.element).trim())) return false;
    // 12-1의 S.R.P·O.R.P 선택은 같은 owner의 S/O 범위도 함께 만든다.
    // 정답에 별도 종속절 S/O 항목이 없는 예전 뼈대에서도 이것을 '덧붙인 목적어·주어'로 오인하지 않는다.
    const relativePronounRole = student.some(c => c.ownerId === s.ownerId && c.element === "conjunction" && c.grammarId === "12-1")
      && items.some(i => i.element === "conjunction" && i.grammarId === "12-1" && s.start <= i.head && i.head <= s.end);
    if (relativePronounRole) return false;
    const exact = items.some((i) => i.clause !== "fragment" && i.element === element
      && s.start >= i.start && s.end <= i.end
      && s.start <= i.head && i.head <= s.end
      // 형식만 틀린 올바른 주어는 unmet에서 안내하고, '정답에 없는 주어'로 중복 표시하지 않는다.
      && matches({ ...s, pattern: i.pattern ?? s.pattern }, i, items, words));
    if (exact) return false;
    if ((element === "O" || element === "C") && verbalSpans.some((v) => s.start >= v.start && s.end <= v.end)) return false;
    return true;
  });
  unexpected.forEach((s) => wrong.add(s.ownerId));
  unmet.forEach((item) => {
    if (item.element === "conjunction" && item.grammarId === "12-1") {
      student.forEach(s => { if (covers(s, item) && s.element === "conjunction" && !matches(s, item, items, words)) wrong.add(s.ownerId); });
    }
    if (item.pattern) {
      student.forEach(s => {
        const verbalSubject = isVerbalSkeletonElement(s.element) && item.element === "S";
        if (covers(s, item) && (normalizeSkeletonElement(s.element) === "S" || verbalSubject) && s.pattern !== item.pattern) wrong.add(s.ownerId);
      });
    }
    if (!isVerbalSkeletonElement(item.element)) {
      student.forEach((s) => { if (covers(s, item) && !correct(s)) wrong.add(s.ownerId); });
      return;
    }
    // 초·중등부의 의무 준동사는 그 자리를 가장 좁게 덮은 분석만 표시해 맞은 큰 덩어리를 틀렸다고 하지 않는다.
    const over = student.filter((s) => s.start <= item.head && item.head <= s.end);
    const tightest = Math.min(...over.map((s) => s.end - s.start));
    over.forEach((s) => {
      const sameSpan = s.start === item.start && s.end === item.end;
      if (s.end - s.start === tightest && (sameSpan || !correct(s))) wrong.add(s.ownerId);
    });
  });
  return { passed: unmet.length === 0 && unexpected.length === 0, requiredTotal: required.length, unmet, wrongOwnerIds: [...wrong], unexpected };
};
