import { describe, expect, it } from "vitest";
import {
  checkSkeleton, isRequiredSkeletonItem, normalizeSkeletonElement, parseSkeletonItems,
  WRONG_ATTEMPTS_BEFORE_REVEAL, type SkeletonItem,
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

  it("세 번 틀리면 정답을 공개하고, 잘못된 AI 응답은 쓰지 않는다", () => {
    expect(WRONG_ATTEMPTS_BEFORE_REVEAL).toBe(3);
    expect(parseSkeletonItems(items, 7)).toHaveLength(5);
    expect(parseSkeletonItems(items, 5)).toBeNull();
    expect(parseSkeletonItems(items.filter((i) => !(i.clause === "main" && i.element === "V")), 7)).toBeNull();
  });
});
