import { describe, expect, it } from "vitest";
import { analysisElementBadgesAtIndex, buildElementDisplayLabel, type OwnerProgress } from "@/lib/labels";

const owner = (patch: Partial<OwnerProgress>): OwnerProgress => ({
  pos: null, noun: {}, adj: {}, adv: {}, etc: {}, verb: {}, completed: true, ...patch,
} as OwnerProgress);

describe("원문 아래 문장성분 표시", () => {
  it("넓은 목적어와 좁은 동명사가 겹쳐도 O와 어법번호를 함께 표시한다", () => {
    const progress = {
      object: owner({ pos: "명사", noun: { element: "O", form: "명사", role: "목적어" } as OwnerProgress["noun"] }),
      parallel: owner({ pos: "기타", etc: { kind: "접속", role: "병렬" } as OwnerProgress["etc"] }),
      gerund: owner({ pos: "명사", noun: { element: "O", form: "V-ing", role: "동명사(목적어)" } as OwnerProgress["noun"] }),
    };
    const ranges = { object: [4, 5, 6, 7], parallel: [4, 5, 6, 7], gerund: [4] };
    expect(analysisElementBadgesAtIndex(Object.keys(progress), ranges, progress, 4))
      .toEqual([{ ownerId: "object", label: "O" }, { ownerId: "gerund", label: "8" }]);
    expect(analysisElementBadgesAtIndex(Object.keys(progress), ranges, progress, 5)).toEqual([]);
  });
  it.each([["to V의o", "toV o"], ["V-ing의o", "V-ing o"], ["전치사의o", "전 o"]])("세부 목적어 %s도 숨기지 않는다", (role, label) => {
    expect(buildElementDisplayLabel(owner({ pos: "명사", noun: { element: "O", role } as OwnerProgress["noun"] }))).toBe(label);
  });
  it("종속절 목적어는 첫 단어에만 표시하고 미완료·수식어는 표시하지 않는다", () => {
    const progress = {
      clause: owner({ pos: "명사", noun: { element: "O", form: "접SV" } as OwnerProgress["noun"] }),
      unfinished: owner({ pos: "동사", completed: false }),
      modifier: owner({ pos: "형용사", adj: { element: "M", form: "형용사" } as OwnerProgress["adj"] }),
    };
    expect(analysisElementBadgesAtIndex(Object.keys(progress), { clause: [1, 2], unfinished: [1], modifier: [1] }, progress, 1))
      .toEqual([{ ownerId: "clause", label: "O" }]);
  });
});
it('준동사 안쪽 목적어 별도 기록은 번호로 바꾸지 않는다', () => {
 expect(buildElementDisplayLabel(owner({ pos: '명사', grammarId: '5', noun: { form: 'to V', role: 'to V의o', element: 'O' } as OwnerProgress['noun'] }))).toBe('toV o');
});
