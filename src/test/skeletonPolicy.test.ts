import { describe, expect, it } from "vitest";
import {
  studentPickFor, normalizeExtraposedSubjectPatterns,
  acceptedSkeletonUsages, checkSkeleton, isRequiredSkeletonItem, normalizeSkeletonElement, parseSkeletonItems,
  requiresVerbalSkeleton, shouldCheckSkeletonOnEntry, skeletonItemsForRules, skeletonLocksTranslationTab, SKELETON_RULES_VERSION, WRONG_ATTEMPTS_BEFORE_REVEAL, type SkeletonItem,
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
const toV = (ownerId: string, usage: string, start: number, end: number) => ({ ownerId, element: "toV", usage, start, end });

describe("AI 뼈대 정답 규칙", () => {
  it.each(["1V", "2V", "3V", "4V", "5V"] as const)("주절 주어는 %s 형식까지 맞혀야 통과한다", pattern => {
    const key: SkeletonItem[] = [{ element: "S", clause: "main", start: 0, end: 1, head: 1, pattern }];
    const subject = r("subject", "S", 0, 1);
    expect(checkSkeleton(key, [subject]).passed).toBe(false);
    expect(checkSkeleton(key, [{ ...subject, pattern: pattern === "1V" ? "2V" : "1V" }]).wrongOwnerIds).toEqual(["subject"]);
    expect(checkSkeleton(key, [{ ...subject, pattern }]).passed).toBe(true);
    expect(checkSkeleton(key, [{ ...subject, pattern }], [], "L09").passed).toBe(true);
    expect(checkSkeleton(skeletonItemsForRules(key, "prep1"), [subject]).passed).toBe(true);
    expect(checkSkeleton(skeletonItemsForRules(key, SKELETON_RULES_VERSION), [subject]).passed).toBe(false);
  });

  it("종속절 주어는 기존처럼 생략 가능하고 제목에는 문장 형식을 요구하지 않는다", () => {
    expect(checkSkeleton([{ element: "S", clause: "sub", start: 0, end: 0, head: 0 }], []).passed).toBe(true);
    expect(checkSkeleton([{ element: "C", clause: "fragment", start: 0, end: 0, head: 0 }], []).passed).toBe(true);
    const main = { element: "V", clause: "main", start: 2, end: 2, head: 2 };
    expect(parseSkeletonItems([main, { element: "S", clause: "main", start: 0, end: 1, head: 1, pattern: "6V" }], 3)).toBeNull();
  });
  it("초중등 커리는 전치사+명사구 전체와 용법을 분석해야 하고 고등 커리는 선택이다", () => {
    const pp: SkeletonItem[] = [{ element: "PP", clause: "main", start: 2, end: 5, head: 2, usage: "부사" }];
    for (const level of ["L01", "L02", "L03", "L04", "L05", "L06"]) {
      expect(checkSkeleton(pp, [], [], level).passed).toBe(false);
      expect(checkSkeleton(pp, [{ ...r("pp", "PP", 2, 5), usage: "부사" }], [], level).passed).toBe(true);
      expect(checkSkeleton(pp, [{ ...r("pp", "PP", 2, 3), usage: "부사" }], [], level).passed).toBe(false);
      expect(checkSkeleton(pp, [{ ...r("pp", "PP", 2, 5), usage: "형용사" }], [], level).wrongOwnerIds).toEqual(["pp"]);
      expect(checkSkeleton(pp, [r("noun", "O", 3, 5)], [], level).passed).toBe(false);
    }
    for (const level of ["L07", "L08", "L09", "L10"]) expect(checkSkeleton(pp, [], [], level).passed).toBe(true);
    expect(skeletonItemsForRules(pp, "verbals1")).toEqual([]);
    expect(skeletonItemsForRules(pp, SKELETON_RULES_VERSION)).toEqual(pp);
    expect(checkSkeleton(pp.map(i => ({ ...i, clause: "fragment" })), [], [], "L04").passed).toBe(true);
  });

  it("전치사구 정답에는 형용사·부사 용법이 필요하다", () => {
    const main = { element: "V", clause: "main", start: 1, end: 1, head: 1 };
    const pp = { element: "PP", clause: "main", start: 2, end: 4, head: 2, usage: "형용사" };
    expect(parseSkeletonItems([main, pp], 5)).toEqual([main, pp]);
    expect(parseSkeletonItems([main, { ...pp, usage: "명사" }], 5)).toBeNull();
    expect(parseSkeletonItems([main, { ...pp, usage: undefined }], 5)).toBeNull();
  });
  const verbals: SkeletonItem[] = [
    { element: "gerund", clause: "verbal", start: 0, end: 1, head: 0, usage: "명사" },
    { element: "participle", clause: "verbal", start: 3, end: 4, head: 3, usage: "형용사", form: "V-ing" },
    { element: "participle", clause: "verbal", start: 6, end: 7, head: 6, usage: "부사", form: "p.p." },
  ];

  it("초·중등부는 준동사가 필수이고 고등부는 빠뜨려도 통과한다", () => {
    expect(checkSkeleton(verbals, [], [], "L04")).toEqual({ passed: false, requiredTotal: 3, unmet: verbals, wrongOwnerIds: [], unexpected: [] });
    expect(checkSkeleton(verbals, [], [], "L09")).toEqual({ passed: true, requiredTotal: 0, unmet: [], wrongOwnerIds: [], unexpected: [] });
    const selections = [
      { ...r("g", "gerund", 0, 1), usage: "명사" },
      { ...r("p", "participle", 3, 4), usage: "형용사", form: "V-ing" },
      { ...r("a", "participle", 6, 7), usage: "부사", form: "p.p." },
    ];
    expect(checkSkeleton(verbals, selections, [], "L04").passed).toBe(true);
    selections.forEach((_, index) => {
      const partial = selections.filter((__, n) => n !== index);
      expect(checkSkeleton(verbals, partial, [], "L04").unmet).toEqual([verbals[index]]);
      expect(checkSkeleton(verbals, partial, [], "L09").passed).toBe(true);
    });
  });

  it("준동사 형태·용법 없는 AI 응답은 거부하고 학생 요구는 커리별로 나눈다", () => {
    const main = { element: "V", clause: "main", start: 2, end: 2, head: 2 };
    expect(parseSkeletonItems([main, ...verbals], 8)).toEqual([main, ...verbals]);
    expect(parseSkeletonItems([main, { ...verbals[0], usage: "부사" }], 8)).toBeNull();
    expect(parseSkeletonItems([main, { ...verbals[1], form: undefined }], 8)).toBeNull();
    expect(checkSkeleton(verbals.map((i) => ({ ...i, clause: "fragment" })), []).requiredTotal).toBe(0);
  });

  it("저장된 준동사 정답과 예전 화면의 표시 호환은 유지한다", () => {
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

  it("주절 SVOC·종속절 VOC는 공통 의무이고 준동사는 L01~L06만 의무다", () => {
    expect(items.filter((item) => isRequiredSkeletonItem(item, "L04")).map((i) => `${i.clause}:${i.element}`)).toEqual([
      "sub:V", "main:S", "main:V", "main:C",
    ]);
    expect(isRequiredSkeletonItem({ element: "O", clause: "sub", start: 0, end: 0, head: 0 }, "L04")).toBe(true);
    expect(isRequiredSkeletonItem({ element: "O", clause: "verbal", start: 0, end: 0, head: 0 }, "L04")).toBe(false);
    expect(verbals.every((item) => isRequiredSkeletonItem(item, "L06"))).toBe(true);
    expect(verbals.every((item) => !isRequiredSkeletonItem(item, "L07"))).toBe(true);
    expect(["L01", "L02", "L03", "L04", "L05", "L06"].every(requiresVerbalSkeleton)).toBe(true);
    expect(["L07", "L08", "L09", "L10"].every((level) => !requiresVerbalSkeleton(level))).toBe(true);
    expect(requiresVerbalSkeleton(null)).toBe(true);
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

  it("중심 단어를 포함해야 하고 수식어만 선택하면 틀린다", () => {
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
    expect(checkSkeleton(parsed ?? [], [])).toEqual({ passed: true, requiredTotal: 0, unmet: [], wrongOwnerIds: [], unexpected: [] });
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

  it("to부정사는 초·중등부에서 용법까지 맞혀야 하고 고등부에서는 선택이다", () => {
    expect(parseSkeletonItems(literacy, 8)).toEqual(literacy);
    expect(literacy.filter((item) => isRequiredSkeletonItem(item, "L04"))).toHaveLength(4);
    expect(checkSkeleton(literacy, svc, [], "L04").unmet.map((i) => i.element)).toEqual(["toV"]);
    expect(checkSkeleton(literacy, svc, [], "L09")).toEqual({ passed: true, requiredTotal: 3, unmet: [], wrongOwnerIds: [], unexpected: [] });
    expect(checkSkeleton(literacy, [...svc, toV("d", "형용사", 4, 5)], [], "L04").passed).toBe(true);
    const wrong = checkSkeleton(literacy, [...svc, toV("d", "부사", 4, 7)], [], "L04");
    expect(wrong.passed).toBe(false);
    expect(wrong.wrongOwnerIds).toEqual(["d"]);
    expect(checkSkeleton(literacy, [...svc, toV("d", "부사", 4, 7)], [], "L09").passed).toBe(true);
    expect(acceptedSkeletonUsages(literacy[3], literacy)).toEqual(["형용사"]);
  });

  it("to부정사가 문장성분이면 초·중등부는 성분과 용법을 함께 보고 고등부는 성분만으로 통과한다", () => {
    // "I want to go." → 0 I 1 want 2 to 3 go.
    const want: SkeletonItem[] = [
      { element: "S", clause: "main", start: 0, end: 0, head: 0 },
      { element: "V", clause: "main", start: 1, end: 1, head: 1 },
      { element: "O", clause: "main", start: 2, end: 3, head: 2 },
      { element: "toV", clause: "verbal", start: 2, end: 3, head: 3, usage: "명사" },
    ];
    const base = [r("a", "S", 0), r("b", "V", 1), r("c", "O", 2, 3)];
    expect(checkSkeleton(want, base, [], "L04").passed).toBe(false);
    expect(checkSkeleton(want, base, [], "L09").passed).toBe(true);
    expect(checkSkeleton(want, [...base, toV("c", "명사", 2, 3)], [], "L04").passed).toBe(true);
    expect(checkSkeleton(want, [...base, toV("c", "형용사", 2, 3)], [], "L04").passed).toBe(false);
    expect(parseSkeletonItems([{ element: "toV", clause: "verbal", start: 2, end: 3, head: 3 }, ...want.slice(0, 2)], 4)).toBeNull();
    expect(isRequiredSkeletonItem({ element: "toV", clause: "fragment", start: 0, end: 1, head: 1, usage: "명사" })).toBe(false);
    const asC = want.map((i) => (i.element === "O" ? { ...i, element: "C" as const } : i));
    const cBase = [r("a", "S", 0), r("b", "V", 1), r("c", "C", 2, 3)];
    expect(acceptedSkeletonUsages(asC[3], asC)).toEqual(["명사", "형용사"]);
    expect(checkSkeleton(asC, [...cBase, toV("c", "명사", 2, 3)], [], "L04").passed).toBe(true);
    expect(checkSkeleton(asC, [...cBase, toV("c", "형용사", 2, 3)], [], "L04").passed).toBe(true);
    expect(checkSkeleton(asC, [...cBase, toV("c", "부사", 2, 3)], [], "L04").passed).toBe(false);
  });

  it("준동사 번호만 골라도 같은 범위의 주어·목적어를 별도 S·O 없이 인정한다", () => {
    const gerundKey: SkeletonItem[] = [
      { element: "S", clause: "main", start: 0, end: 1, head: 0, pattern: "2V" },
      { element: "V", clause: "main", start: 2, end: 2, head: 2 },
      { element: "C", clause: "main", start: 3, end: 3, head: 3 },
      { element: "gerund", clause: "verbal", start: 0, end: 1, head: 0, usage: "명사" },
    ];
    const gerund = { ownerId: "gerund-s", element: "gerund", start: 0, end: 1, usage: "명사", pattern: "2V" };
    expect(checkSkeleton(gerundKey, [gerund, r("v", "V", 2), r("c", "C", 3)], [], "L04").passed).toBe(true);
    expect(checkSkeleton(gerundKey, [{ ...gerund, pattern: "1V" }, r("v", "V", 2), r("c", "C", 3)], [], "L04").wrongOwnerIds).toContain("gerund-s");
    const toVKey: SkeletonItem[] = [
      { element: "S", clause: "main", start: 0, end: 0, head: 0 },
      { element: "V", clause: "main", start: 1, end: 1, head: 1 },
      { element: "O", clause: "main", start: 2, end: 3, head: 2 },
      { element: "toV", clause: "verbal", start: 2, end: 3, head: 3, usage: "명사" },
    ];
    expect(checkSkeleton(toVKey, [r("a", "S", 0), r("b", "V", 1), toV("c", "명사", 2, 3)], [], "L04").passed).toBe(true);
    expect(checkSkeleton(toVKey, [r("a", "S", 0), r("b", "V", 1), toV("c", "형용사", 2, 3)], [], "L04").passed).toBe(false);
  });

  it("실제 고2 문장은 준동사를 빠뜨려도 주절과 종속절 뼈대만으로 통과한다", () => {
    // "They help young people start to plan their careers by providing ... to succeed."
    const sentence: SkeletonItem[] = [
      { element: "S", clause: "main", start: 0, end: 0, head: 0 },
      { element: "V", clause: "main", start: 1, end: 1, head: 1 },
      { element: "O", clause: "main", start: 2, end: 3, head: 3 },
      { element: "C", clause: "main", start: 4, end: 8, head: 4 },
      { element: "toV", clause: "verbal", start: 5, end: 8, head: 6, usage: "명사" },
      { element: "gerund", clause: "verbal", start: 10, end: 22, head: 10, usage: "명사" },
      { element: "V", clause: "sub", start: 20, end: 20, head: 20 },
      { element: "toV", clause: "verbal", start: 21, end: 22, head: 22, usage: "부사" },
    ];
    const student = [r("s", "S", 0), r("v", "V", 1), r("o", "O", 2, 3), r("c", "C", 4, 8), r("need", "V", 20)];
    expect(checkSkeleton(sentence, student, [], "L09")).toEqual({ passed: true, requiredTotal: 5, unmet: [], wrongOwnerIds: [], unexpected: [] });
    expect(checkSkeleton(sentence, student, [], "L04").unmet.map((i) => i.element)).toEqual(["toV", "gerund", "toV"]);
  });

  it("no choice but to V는 명사적·형용사적 용법을 모두 인정하고 고등부는 to부정사 없이도 통과한다", () => {
    // 실제 사례: "Thus, those who do not belong to that category have no choice but to live with discomfort."
    const sentence: SkeletonItem[] = [
      { element: "S", clause: "main", start: 1, end: 8, head: 1 },
      { element: "S", clause: "sub", start: 2, end: 2, head: 2 },
      { element: "V", clause: "sub", start: 3, end: 5, head: 5 },
      { element: "V", clause: "main", start: 9, end: 9, head: 9 },
      { element: "O", clause: "main", start: 10, end: 16, head: 11 },
      { element: "toV", clause: "verbal", start: 13, end: 16, head: 14, usage: "형용사" },
    ];
    const words = "Thus, those who do not belong to that category have no choice but to live with discomfort.".split(" ");
    const student = [r("s", "S", 1, 8), r("have", "V", 9), r("o", "O", 10, 16)];
    const result = checkSkeleton(sentence, student, words, "L09");
    expect(result.unmet.map((i) => `${i.element}:${i.start}-${i.end}`)).toEqual(["V:3-5"]);
    expect(result.wrongOwnerIds).toEqual([]);
    const done = [...student, r("belong", "V", 3, 5)];
    expect(checkSkeleton(sentence, done, words, "L09").passed).toBe(true);
    expect(checkSkeleton(sentence, done, words, "L04").unmet.map((i) => i.element)).toEqual(["toV"]);
    expect(checkSkeleton(sentence, [...done, toV("live", "명사", 13, 16)], words, "L04").passed).toBe(true);
    expect(checkSkeleton(sentence, [...done, toV("live", "형용사", 13, 16)], words, "L04").passed).toBe(true);
    expect(acceptedSkeletonUsages(sentence[5], sentence, words)).toEqual(["명사", "형용사"]);
    const otherConstruction = [...words];
    otherConstruction[11] = "option";
    expect(acceptedSkeletonUsages(sentence[5], sentence, otherConstruction)).toEqual(["형용사"]);
  });
});

describe("뼈대 통과 전 한글 해석 탭 잠금", () => {
  const base = { applies: true, analysisIncluded: true, translationDone: false, skipApproved: false, unresolved: false, gate: true, passedAt: null };
  it("모든 단어를 분석해도 뼈대를 통과하지 않았으면 잠근다", () => {
    expect(skeletonLocksTranslationTab(base)).toBe(true);
    expect(skeletonLocksTranslationTab({ ...base, unresolved: true, gate: undefined })).toBe(true);
  });
  it("뼈대 통과, 선생님 스킵 승인, 이미 제출한 해석 열람, 마스터 등록은 잠그지 않는다", () => {
    expect(skeletonLocksTranslationTab({ ...base, passedAt: "2026-12-23T00:00:00Z" })).toBe(false);
    expect(skeletonLocksTranslationTab({ ...base, skipApproved: true })).toBe(false);
    expect(skeletonLocksTranslationTab({ ...base, translationDone: true })).toBe(false);
    expect(skeletonLocksTranslationTab({ ...base, applies: false })).toBe(false);
    expect(skeletonLocksTranslationTab({ ...base, gate: false })).toBe(false);
  });
});

describe("잘못 추가한 주어·동사 차단", () => {
  const key: SkeletonItem[] = [
    { element: "S", clause: "main", start: 0, end: 5, head: 0, pattern: "2V" },
    { element: "V", clause: "main", start: 6, end: 6, head: 6 },
    { element: "C", clause: "main", start: 7, end: 9, head: 7 },
    { element: "participle", clause: "verbal", start: 3, end: 5, head: 3, usage: "형용사", form: "V-ing" },
    { element: "S", clause: "sub", start: 10, end: 10, head: 10 },
    { element: "V", clause: "sub", start: 11, end: 11, head: 11 },
  ];
  const base = [{ ...r("subject", "S", 0, 5), pattern: "2V" }, r("verb", "V", 6), r("complement", "C", 7, 9), r("sub-verb", "V", 11)];
  it.each(["L04", "L09"])("%s에서 준동사를 V로 덧붙이면 필수 뼈대가 맞아도 막는다", level => {
    const selections = [...base, { ...r("participle", "participle", 3, 5), usage: "형용사", form: "V-ing" }, r("extra-v", "V", 3)];
    const result = checkSkeleton(key, selections, [], level);
    expect(result.unmet).toEqual([]);
    expect(result.passed).toBe(false);
    expect(result.wrongOwnerIds).toEqual(["extra-v"]);
  });
  it("큰 주어 내부의 엉뚱한 단어를 S로 덧붙이면 그 추가 표시만 틀리다", () => {
    const result = checkSkeleton(key, [...base, { ...r("extra-s", "S", 5), pattern: "1V" }], [], "L09");
    expect(result.passed).toBe(false);
    expect(result.wrongOwnerIds).toEqual(["extra-s"]);
  });
  it("동사에 엉뚱한 앞 단어를 포함한 범위도 막는다", () => {
    expect(checkSkeleton(key, [...base, r("extra-v", "V", 5, 6)], [], "L09").wrongOwnerIds).toEqual(["extra-v"]);
  });
  it("정답에 없는 자리에 목적어·보어를 덧붙이면 필수 뼈대가 맞아도 막는다", () => {
    const o = checkSkeleton(key, [...base, r("extra-o", "O", 1)], [], "L09");
    expect(o.unmet).toEqual([]);
    expect(o.passed).toBe(false);
    expect(o.wrongOwnerIds).toEqual(["extra-o"]);
    expect(checkSkeleton(key, [...base, r("extra-c", "S.C", 12)], [], "L09").unexpected.map(s => s.ownerId)).toEqual(["extra-c"]);
  });
  it("예전 화면용으로 준동사 정답이 걸러져도 준동사구 안쪽 목적어는 막지 않는다", () => {
    const filtered = key.filter(i => i.element !== "participle");
    expect(checkSkeleton(filtered, [...base, r("free-o", "O", 4)], [], "L09", key).passed).toBe(true);
  });
  it("준동사·전치사의 목적어 표시와 준동사구 안쪽 목적어·보어는 자유다", () => {
    expect(checkSkeleton(key, [...base, r("free-o", "O", 4), r("free-c", "C", 5), r("prep-o", "전치사의 o", 1), r("tov-o", "to V의 o", 12)], [], "L09").passed).toBe(true);
  });
  it("정확한 종속절 주어는 선택 가능하고 잘못 고른 주어는 막는다", () => {
    expect(checkSkeleton(key, [...base, r("sub-s", "S", 10)], [], "L09").passed).toBe(true);
    expect(checkSkeleton(key, [...base, r("bad-sub-s", "S", 9)], [], "L09").passed).toBe(false);
  });
  it("제목·구의 기존 선택 분석 예외는 유지한다", () => {
    expect(checkSkeleton([{ element: "C", clause: "fragment", start: 0, end: 0, head: 0 }], [r("s", "S", 0), r("v", "V", 1)]).passed).toBe(true);
  });
});


describe("커리별 접속사 의무", () => {
  const conjunction: SkeletonItem = { element: "conjunction", clause: "sub", start: 0, end: 0, head: 0, grammarId: "13-1" };
  it.each(["L01", "L02", "L03", "L04", "L05", "L06", "L07", "L08", "L09", "L10"])("%s 커리는 접속사를 맞혀야 통과한다", level => {
    expect(checkSkeleton([conjunction], [], [], level).passed).toBe(false);
    expect(checkSkeleton([conjunction], [{ ...r("when", "conjunction", 0, 3), grammarId: "13-1" }], [], level).passed).toBe(true);
    expect(checkSkeleton([conjunction], [{ ...r("when", "conjunction", 0, 3), grammarId: "13-2" }], [], level).wrongOwnerIds).toEqual(["when"]);
    expect(checkSkeleton([conjunction], [r("adv", "M", 0)], [], level).passed).toBe(false);
  });
  it("등위·상관 접속사는 준동사 안에서도 의무이며 제목은 제외한다", () => {
    for (const grammarId of ["병렬", "상관", "유사관대"]) {
      const key = { ...conjunction, clause: "verbal" as const, grammarId };
      expect(checkSkeleton([key], [], [], "L09").passed).toBe(false);
      expect(checkSkeleton([key], [{ ...r("and", "conjunction", 0, 4), grammarId }], [], "L09").passed).toBe(true);
    }
    expect(checkSkeleton([{ ...conjunction, clause: "fragment" }], [], [], "L04").passed).toBe(true);
  });
  it("구버전은 새 접속사를 제외하되 pattern1의 형식·준동사·전명구 검사는 유지한다", () => {
    const key: SkeletonItem[] = [conjunction, { element: "S", clause: "main", start: 1, end: 1, head: 1, pattern: "1V" }, { element: "PP", clause: "main", start: 3, end: 4, head: 3, usage: "부사" }, { element: "toV", clause: "verbal", start: 5, end: 6, head: 6, usage: "명사" }];
    expect(skeletonItemsForRules(key, "pattern1")).toEqual(key.slice(1));
    expect(skeletonItemsForRules(key, SKELETON_RULES_VERSION)).toEqual(key);
    const main = { element: "V", clause: "main", start: 2, end: 2, head: 2 };
    expect(parseSkeletonItems([main, conjunction], 3)).toEqual([main, conjunction]);
    expect(parseSkeletonItems([main, { ...conjunction, grammarId: undefined }], 3)).toBeNull();
  });
});

describe('12-1 주격·목적격 채점', () => {
  it.each(['S', 'O'] as const)('%s 역할은 관계대명사 격 선택으로 맞히며 반대 격은 통과하지 않는다', element => {
    const key: SkeletonItem[] = [
      { element: 'conjunction', grammarId: '12-1', clause: 'sub', start: 0, end: 0, head: 0 },
      { element, clause: 'sub', start: 0, end: 0, head: 0 },
    ];
    const usage = element === 'S' ? 'S.R.P' : 'O.R.P';
    const ranges = [{ ...r('which', 'conjunction', 0), grammarId: '12-1', usage }, r('which', element, 0)];
    expect(checkSkeleton(key, ranges, [], 'L09').passed).toBe(true);
    expect(checkSkeleton(key, [{ ...ranges[0], usage: element === 'S' ? 'O.R.P' : 'S.R.P' }, ranges[1]], [], 'L09').wrongOwnerIds).toContain('which');
    expect(checkSkeleton(key, [{ ...ranges[0], usage: undefined }, ranges[1]], [], 'L09').passed).toBe(false);
    expect(checkSkeleton(key, [r('which', 'M', 0)], [], 'L09').passed).toBe(false);
  });
  it("예전 뼈대에 별도 O가 없어도 12-1 O.R.P의 O 범위를 덧붙인 목적어로 오인하지 않는다", () => {
    const key: SkeletonItem[] = [
      { element: "conjunction", grammarId: "12-1", clause: "sub", start: 0, end: 0, head: 0 },
    ];
    const student = [
      { ...r("which", "O", 0) },
      { ...r("which", "conjunction", 0), grammarId: "12-1", usage: "O.R.P" },
    ];
    expect(checkSkeleton(key, student, [], "L09")).toMatchObject({ passed: true, unexpected: [] });
  });
});

describe("가주어·진주어 형식 중복 방지", () => {
  const words = "Neil: Investing can be a powerful tool for building wealth, but it’s essential to approach it with knowledge and caution.".split(" ");
  const key: SkeletonItem[] = [
    { element: "S", clause: "main", start: 1, end: 1, head: 1, pattern: "2V" },
    { element: "V", clause: "main", start: 2, end: 3, head: 3 },
    { element: "C", clause: "main", start: 4, end: 9, head: 6 },
    { element: "conjunction", clause: "main", start: 10, end: 10, head: 10, grammarId: "병렬" },
    { element: "S", clause: "main", start: 11, end: 11, head: 11, pattern: "2V" },
    { element: "V", clause: "main", start: 11, end: 11, head: 11 },
    { element: "C", clause: "main", start: 12, end: 12, head: 12 },
    { element: "S", clause: "main", start: 13, end: 19, head: 13, pattern: "2V" },
    { element: "toV", clause: "verbal", start: 13, end: 19, head: 14, usage: "명사" },
    { element: "conjunction", clause: "verbal", start: 18, end: 18, head: 18, grammarId: "병렬" },
  ];
  const student = [
    { ...r("investing", "S", 1), pattern: "2V" }, r("can-be", "V", 2, 3), r("tool", "C", 4, 6),
    { ...r("but", "conjunction", 10), grammarId: "병렬" },
    { ...r("it", "S", 11), pattern: "2V" }, r("is", "V", 11), r("essential", "C", 12),
    r("real-subject", "S", 13, 19), { ...r("and", "conjunction", 18), grammarId: "병렬" },
  ];
  it("지호의 진주어 S는 두 번째 형식 선택 없이 통과한다", () => {
    const fixed = normalizeExtraposedSubjectPatterns(key, words);
    expect(fixed[4].pattern).toBe("2V");
    expect(fixed[7].pattern).toBeUndefined();
    expect(key[7].pattern).toBe("2V");
    expect(checkSkeleton(fixed, student, words, "L09")).toMatchObject({ passed: true, unmet: [], unexpected: [] });
  });
  it("가주어 형식이 틀리면 막되 정답에 없는 주어라는 중복 경고는 내지 않는다", () => {
    const wrong = student.map(s => s.ownerId === "it" ? { ...s, pattern: "1V" } : s);
    const result = checkSkeleton(normalizeExtraposedSubjectPatterns(key, words), wrong, words, "L09");
    expect(result.passed).toBe(false);
    expect(result.unmet.map(s => s.start)).toEqual([11]);
    expect(result.unexpected).toEqual([]);
  });
  it("가주어가 없는 독립 준동사 주어는 형식 의무를 유지한다", () => {
    const independent = key.slice(7, 9);
    expect(normalizeExtraposedSubjectPatterns(independent, words)).toEqual(independent);
    expect(checkSkeleton(independent, [r("subject", "S", 13, 19)], words, "L09").passed).toBe(false);
  });
  it("진주어와 무관한 S를 추가하거나 접속사를 빠뜨리면 여전히 오답이다", () => {
    const fixed = normalizeExtraposedSubjectPatterns(key, words);
    expect(checkSkeleton(fixed, [...student, r("wrong", "S", 15)], words, "L09").unexpected.map(s => s.ownerId)).toEqual(["wrong"]);
    expect(checkSkeleton(fixed, student.filter(s => s.ownerId !== "and"), words, "L09").unmet.map(s => s.element)).toEqual(["conjunction"]);
  });
});

describe("초·중등부 규칙 재정리 (2026-12-28)", () => {
  // Snow is a form of ice. — 보어 범위 생략과 전명구 정오를 독립적으로 판정한다.
  const snowWords = "Snow is a form of ice.".split(" ");
  const snowKey: SkeletonItem[] = [
    { element: "S", clause: "main", start: 0, end: 0, head: 0, pattern: "2V" },
    { element: "V", clause: "main", start: 1, end: 1, head: 1 },
    { element: "C", clause: "main", start: 2, end: 5, head: 3 },
    { element: "PP", clause: "main", start: 4, end: 5, head: 4, usage: "형용사" },
  ];
  const snowSvc = [
    { ownerId: "snow-s", element: "S", start: 0, end: 0, pattern: "2V" },
    r("snow-v", "V", 1),
    r("snow-c", "C", 2, 3),
  ];
  it("a form만 보어로 골라도 of ice를 정확히 분석하면 통과한다", () => {
    expect(checkSkeleton(snowKey, [...snowSvc, { ownerId: "snow-pp", element: "PP", start: 4, end: 5, usage: "형용사" }], snowWords, "L05").passed).toBe(true);
  });
  it("of ice를 틀리게 분석해도 a form 보어는 오답으로 표시하지 않는다", () => {
    const result = checkSkeleton(snowKey, [...snowSvc, { ownerId: "snow-pp", element: "PP", start: 4, end: 5, usage: "부사" }], snowWords, "L05");
    expect(result.passed).toBe(false);
    expect(result.unmet.map(item => item.element)).toEqual(["PP"]);
    expect(result.wrongOwnerIds).toEqual(["snow-pp"]);
  });
  // Being able to read and write is an important skill in modern societies.
  const w = "Being able to read and write is an important skill in modern societies.".split(" ");
  const key = [
    { element: "S" as const, clause: "main" as const, start: 0, end: 5, head: 0, pattern: "2V" as const },
    { element: "V" as const, clause: "main" as const, start: 6, end: 6, head: 6 },
    { element: "C" as const, clause: "main" as const, start: 7, end: 12, head: 9 },
    { element: "PP" as const, clause: "main" as const, start: 10, end: 12, head: 12, usage: "형용사" as const },
  ];
  const svc = [
    { ownerId: "s", element: "S", start: 0, end: 5, pattern: "2V" },
    { ownerId: "v", element: "V", start: 6, end: 6 },
    { ownerId: "c", element: "C", start: 7, end: 9 },
  ];
  it("보어에서 수식어구(전치사구)를 빼고 골라도 SVOC는 정답이다", () => {
    const r = checkSkeleton(key, [...svc, { ownerId: "p", element: "PP", start: 10, end: 12, usage: "형용사" }], w, "L05");
    expect(r.passed).toBe(true);
  });
  it("초·중등부는 전명구를 분석하지 않으면 통과하지 못하고, 고등부는 통과한다", () => {
    expect(checkSkeleton(key, svc, w, "L05").unmet.map(i => i.element)).toEqual(["PP"]);
    expect(checkSkeleton(key, svc, w, "L09").passed).toBe(true);
  });
  it("틀린 곳에 내가 고른 분석을 찾아 주고, 덧붙인 동사 표시를 알려 준다", () => {
    const student = [...svc, { ownerId: "p", element: "PP", start: 10, end: 12, usage: "부사" }, { ownerId: "x", element: "V", start: 3, end: 3 }];
    const r = checkSkeleton(key, student, w, "L05");
    expect(r.unmet.map(i => studentPickFor(i, student)?.ownerId)).toEqual(["p"]);
    expect(r.unexpected.map(s => s.ownerId)).toEqual(["x"]);
    expect(studentPickFor(key[1], [])).toBeNull();
  });
});
