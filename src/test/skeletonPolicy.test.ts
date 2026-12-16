import { describe, expect, it } from "vitest";
import {
  checkSkeleton, isRequiredSkeletonItem, normalizeSkeletonElement, parseSkeletonItems,
  shouldCheckSkeletonOnEntry, skeletonItemsForRules, SKELETON_RULES_VERSION, WRONG_ATTEMPTS_BEFORE_REVEAL, type SkeletonItem,
} from "../../supabase/functions/_shared/skeletonPolicy";

// "When he lies, his nose gets longer." → 0 When 1 he 2 lies, 3 his 4 nose 5 gets 6 longer.
const items: SkeletonItem[] = [
  { element: "S", clause: "sub", start: 1, end: 1, head: 1 },
  { element: "V", clause: "sub", start: 2, end: 2, head: 2 },
  { element: "S", clause: "main", start: 3, end: 4, head: 4 },
  { element: "V", clause: "main", start: 5, end: 5, head: 5 },
  { element: "C", clause: "main", start: 6, end: 6, head: 6 },
];
const r = (ownerId: string, element: string, start: number, end = start) => ({ ownerId, element, start, end });

describe("AI 뼈대 정답 규칙", () => {
  const verbals: SkeletonItem[] = [
    { element: "gerund", clause: "verbal", start: 0, end: 1, head: 0, usage: "명사" },
    { element: "participle", clause: "verbal", start: 3, end: 4, head: 3, usage: "형용사", form: "V-ing" },
    { element: "participle", clause: "verbal", start: 6, end: 7, head: 6, usage: "부사", form: "p.p." },
  ];

  it("동명사와 현재·과거분사 및 분사구문은 빠뜨리면 통과하지 못한다", () => {
    const selections = [
      { ...r("g", "gerund", 0, 1), usage: "명사" },
      { ...r("p", "participle", 3, 4), usage: "형용사", form: "V-ing" },
      { ...r("a", "participle", 6, 7), usage: "부사", form: "p.p." },
    ];
    expect(checkSkeleton(verbals, selections).passed).toBe(true);
    selections.forEach((_, index) => {
      expect(checkSkeleton(verbals, selections.filter((__, n) => n !== index)).unmet).toEqual([verbals[index]]);
    });
    expect(checkSkeleton(verbals, []).requiredTotal).toBe(3);
  });

  it("분사는 현재·과거 형태와 형용사·부사 용법을 모두 맞혀야 한다", () => {
    const item = [verbals[1]];
    const correct = { ...r("p", "participle", 3), usage: "형용사", form: "V-ing" };
    expect(checkSkeleton(item, [correct]).passed).toBe(true);
    expect(checkSkeleton(item, [{ ...correct, form: "p.p." }]).passed).toBe(false);
    expect(checkSkeleton(item, [{ ...correct, usage: "부사" }]).wrongOwnerIds).toEqual(["p"]);
    expect(checkSkeleton(item, [{ ...correct, element: "gerund", usage: "명사" }]).passed).toBe(false);
    expect(checkSkeleton(item, [{ ...correct, start: 4, end: 4 }]).passed).toBe(false);
  });

  it("준동사 형태·용법 없는 AI 응답을 거부하고 제목·구 예외는 유지한다", () => {
    const main = { element: "V", clause: "main", start: 2, end: 2, head: 2 };
    expect(parseSkeletonItems([main, ...verbals], 8)).toEqual([main, ...verbals]);
    expect(parseSkeletonItems([main, { ...verbals[0], usage: "부사" }], 8)).toBeNull();
    expect(parseSkeletonItems([main, { ...verbals[1], form: undefined }], 8)).toBeNull();
    expect(checkSkeleton(verbals.map((i) => ({ ...i, clause: "fragment" })), []).requiredTotal).toBe(0);
  });

  it("이전 to부정사 화면에는 기존 의무를 유지하고 새 화면에 준동사 전체를 요구한다", () => {
    const all = [...items, ...verbals, { element: "toV" as const, clause: "verbal" as const, start: 0, end: 1, head: 1, usage: "명사" as const }];
    expect(skeletonItemsForRules(all, SKELETON_RULES_VERSION)).toEqual(all);
    expect(skeletonItemsForRules(all, "toV1").map((i) => i.element)).toEqual([...items.map((i) => i.element), "toV"]);
    expect(skeletonItemsForRules(all)).toEqual(items);
  });
  it("뼈대 미통과 재학습도 분석부터 확인하지만 과거 해석 열람은 다시 막지 않는다", () => {
    const base = { masterMode: false, analysisIncluded: true, translationDone: false, redoRequested: false };
    expect(shouldCheckSkeletonOnEntry(base)).toBe(true);
    expect(shouldCheckSkeletonOnEntry({ ...base, translationDone: true })).toBe(false);
    expect(shouldCheckSkeletonOnEntry({ ...base, translationDone: true, redoRequested: true })).toBe(true);
    expect(shouldCheckSkeletonOnEntry({ ...base, translationDone: true, redoRequested: true, masterMode: true })).toBe(false);
    expect(shouldCheckSkeletonOnEntry({ ...base, translationDone: true, redoRequested: true, analysisIncluded: false })).toBe(false);
  });

  it("주절은 S·V·O·C 모두, 종속절은 S를 뺀 V·O·C만 의무이고 준동사 안쪽은 자유다", () => {
    expect(items.filter(isRequiredSkeletonItem).map((i) => `${i.clause}:${i.element}`)).toEqual([
      "sub:V", "main:S", "main:V", "main:C",
    ]);
    expect(isRequiredSkeletonItem({ element: "O", clause: "sub", start: 0, end: 0, head: 0 })).toBe(true);
    expect(isRequiredSkeletonItem({ element: "O", clause: "verbal", start: 0, end: 0, head: 0 })).toBe(false);
  });

  it("종속절 S를 분석하지 않아도 나머지 뼈대를 맞히면 통과한다", () => {
    const res = checkSkeleton(items, [r("a", "V", 2), r("b", "S", 3, 4), r("c", "V", 5), r("d", "C", 6)]);
    expect(res.passed).toBe(true);
    expect(res.requiredTotal).toBe(4);
  });

  it("뼈대를 틀리거나 빠뜨리면 통과하지 못하고 틀린 분석 자리를 알려 준다", () => {
    const res = checkSkeleton(items, [r("a", "V", 2), r("b", "S", 3, 4), r("c", "V", 5), r("d", "O", 6)]);
    expect(res.passed).toBe(false);
    expect(res.unmet.map((i) => i.element)).toEqual(["C"]);
    expect(res.wrongOwnerIds).toEqual(["d"]);
    expect(checkSkeleton(items, [r("b", "S", 3, 4)]).unmet).toHaveLength(3);
  });

  it("중심 단어를 포함해야 맞고, 수식어만 고르면 틀린다", () => {
    const rest = [r("a", "V", 2), r("c", "V", 5), r("d", "C", 6)];
    expect(checkSkeleton(items, [...rest, r("b", "S", 4)]).passed).toBe(true);
    expect(checkSkeleton(items, [...rest, r("b", "S", 3)]).passed).toBe(false);
  });

  it("I.O·D.O·O.C 같은 표기도 뼈대 글자로 읽는다", () => {
    expect(["I.O", "D.O", "O.C", "S.C", "S", "V", "M"].map(normalizeSkeletonElement)).toEqual(["O", "O", "C", "C", "S", "V", null]);
  });

  it("제목·구의 보어는 선택 분석으로 보존하되 해석 진행의 의무 항목에서 제외한다", () => {
    const title: SkeletonItem[] = [
      { element: "C", clause: "fragment", start: 1, end: 1, head: 1 },
      { element: "C", clause: "fragment", start: 3, end: 3, head: 3 },
    ];
    const parsed = parseSkeletonItems(title, 4, { allowFragment: true });
    expect(parsed).toEqual(title);
    expect(checkSkeleton(parsed ?? [], [])).toEqual({ passed: true, requiredTotal: 0, unmet: [], wrongOwnerIds: [] });
    expect(checkSkeleton(parsed ?? [], [r("a", "C", 1), r("b", "C", 3)]).passed).toBe(true);
    expect(parseSkeletonItems(title, 4)).toBeNull();
  });

  it("성분이 없는 제목도 명시적으로 구라고 판단한 경우에만 의무 0곳으로 통과한다", () => {
    expect(parseSkeletonItems([], 4, { allowFragment: true })).toEqual([]);
    expect(checkSkeleton([], []).passed).toBe(true);
    expect(parseSkeletonItems([], 4)).toBeNull();
  });

  it("세 번 틀리면 정답을 공개하고, 잘못된 AI 응답은 쓰지 않는다", () => {
    expect(WRONG_ATTEMPTS_BEFORE_REVEAL).toBe(3);
    expect(parseSkeletonItems(items, 7)).toHaveLength(5);
    expect(parseSkeletonItems(items, 5)).toBeNull();
    expect(parseSkeletonItems(items.filter((i) => !(i.clause === "main" && i.element === "V")), 7)).toBeNull();
  });
  // "Literacy means the ability to read and write." → 0 Literacy 1 means 2 the 3 ability 4 to 5 read 6 and 7 write.
  const literacy: SkeletonItem[] = [
    { element: "S", clause: "main", start: 0, end: 0, head: 0 },
    { element: "V", clause: "main", start: 1, end: 1, head: 1 },
    { element: "C", clause: "main", start: 2, end: 7, head: 3 },
    { element: "toV", clause: "verbal", start: 4, end: 7, head: 5, usage: "형용사" },
  ];
  const svc = [r("a", "S", 0), r("b", "V", 1), r("c", "C", 2, 3)];
  const toV = (ownerId: string, usage: string, start: number, end: number) => ({ ownerId, element: "toV", usage, start, end });

  it("to부정사는 용법(명사·형용사·부사)까지 맞혀야 통과한다", () => {
    expect(parseSkeletonItems(literacy, 8)).toEqual(literacy);
    expect(literacy.filter(isRequiredSkeletonItem)).toHaveLength(4);
    expect(checkSkeleton(literacy, svc).unmet.map((i) => i.element)).toEqual(["toV"]);
    expect(checkSkeleton(literacy, [...svc, toV("d", "형용사", 4, 5)]).passed).toBe(true);
    const wrong = checkSkeleton(literacy, [...svc, toV("d", "부사", 4, 7)]);
    expect(wrong.passed).toBe(false);
    expect(wrong.wrongOwnerIds).toEqual(["d"]);
  });

  it("to부정사가 문장성분이면 성분과 용법을 한 분석으로 함께 인정하고, 용법 없는 AI 응답은 쓰지 않는다", () => {
    // "I want to go." → 0 I 1 want 2 to 3 go.
    const want: SkeletonItem[] = [
      { element: "S", clause: "main", start: 0, end: 0, head: 0 },
      { element: "V", clause: "main", start: 1, end: 1, head: 1 },
      { element: "O", clause: "main", start: 2, end: 3, head: 2 },
      { element: "toV", clause: "verbal", start: 2, end: 3, head: 3, usage: "명사" },
    ];
    const base = [r("a", "S", 0), r("b", "V", 1), r("c", "O", 2, 3)];
    expect(checkSkeleton(want, base).passed).toBe(false);
    expect(checkSkeleton(want, [...base, toV("c", "명사", 2, 3)]).passed).toBe(true);
    expect(parseSkeletonItems([{ element: "toV", clause: "verbal", start: 2, end: 3, head: 3 }, ...want.slice(0, 2)], 4)).toBeNull();
    expect(isRequiredSkeletonItem({ element: "toV", clause: "fragment", start: 0, end: 1, head: 1, usage: "명사" })).toBe(false);
    // 보어 자리 to부정사는 명사·형용사 용법 모두 인정하고, 부사 용법은 인정하지 않는다.
    const asC = want.map((i) => (i.element === "O" ? { ...i, element: "C" as const } : i));
    const cBase = [r("a", "S", 0), r("b", "V", 1), r("c", "C", 2, 3)];
    expect(checkSkeleton(asC, [...cBase, toV("c", "형용사", 2, 3)]).passed).toBe(true);
    expect(checkSkeleton(asC, [...cBase, toV("c", "명사", 2, 3)]).passed).toBe(true);
    expect(checkSkeleton(asC, [...cBase, toV("c", "부사", 2, 3)]).passed).toBe(false);
    expect(checkSkeleton(want, [...base, toV("c", "형용사", 2, 3)]).passed).toBe(false);
  });
  it("to부정사를 일반 명사(1번)로 고르면 그 자리만 틀린 곳으로 표시한다", () => {
    // 실제 사례: "They help young people start to plan their careers by providing ... to succeed."
    const items: SkeletonItem[] = [
      { element: "S", clause: "main", start: 0, end: 0, head: 0 },
      { element: "V", clause: "main", start: 1, end: 1, head: 1 },
      { element: "O", clause: "main", start: 2, end: 3, head: 3 },
      { element: "C", clause: "main", start: 4, end: 8, head: 4 },
      { element: "toV", clause: "verbal", start: 5, end: 8, head: 6, usage: "명사" },
      { element: "gerund", clause: "verbal", start: 10, end: 22, head: 10, usage: "명사" },
      { element: "V", clause: "sub", start: 20, end: 20, head: 20 },
      { element: "toV", clause: "verbal", start: 21, end: 22, head: 22, usage: "부사" },
    ];
    const student = [
      r("s", "S", 0), r("v", "V", 1), r("o", "O", 2, 3), r("c", "C", 4, 8),
      r("plan", "O", 5, 8), // 1번 명사 · to V의 o 로 고름
      r("ger", "O", 10, 22), { ownerId: "ger", element: "gerund", usage: "명사", start: 10, end: 22 },
      r("need", "V", 20), toV("succeed", "부사", 21, 22),
    ];
    const result = checkSkeleton(items, student);
    expect(result.unmet.map((i) => `${i.element}:${i.start}-${i.end}`)).toEqual(["toV:5-8"]);
    expect(result.wrongOwnerIds).toEqual(["plan"]);
    expect(checkSkeleton(items, [...student, toV("plan", "명사", 5, 8)]).passed).toBe(true);
  });
  it("맞게 고른 큰 덩어리는 안쪽 뼈대가 비어 있어도 틀린 곳으로 표시하지 않는다", () => {
    // 실제 사례: "Thus, those who do not belong to that category have no choice but to live with discomfort."
    const items: SkeletonItem[] = [
      { element: "S", clause: "main", start: 1, end: 8, head: 1 },
      { element: "S", clause: "sub", start: 2, end: 2, head: 2 },
      { element: "V", clause: "sub", start: 3, end: 5, head: 5 },
      { element: "V", clause: "main", start: 9, end: 9, head: 9 },
      { element: "O", clause: "main", start: 10, end: 16, head: 11 },
      { element: "toV", clause: "verbal", start: 13, end: 16, head: 14, usage: "형용사" },
    ];
    const student = [r("s", "S", 1, 8), r("have", "V", 9), r("o", "O", 10, 16)];
    const result = checkSkeleton(items, student);
    expect(result.unmet.map((i) => `${i.element}:${i.start}-${i.end}`)).toEqual(["V:3-5", "toV:13-16"]);
    expect(result.wrongOwnerIds).toEqual([]);
    const done = [...student, r("belong", "V", 3, 5), toV("live", "형용사", 13, 16)];
    expect(checkSkeleton(items, done).passed).toBe(true);
  });
});
