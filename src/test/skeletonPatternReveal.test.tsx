import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SkeletonGatePanel } from "@/components/learning/SkeletonGatePanel";
import { skeletonItemLabel, type SkeletonGateState } from "@/lib/analysisSkeleton";

describe("문장 형식 정답 공개", () => {
  it("3회 오답 전에는 형식 정답이 없고 공개 후에는 틀린 주어와 형식을 함께 보여 준다", () => {
    const state: SkeletonGateState = { gate: true, requiredTotal: 3, wrongCount: 2, revealAfter: 3, passedAt: null, answers: null, verbalRequired: true };
    const props = { loading: false, error: false, words: ["She", "is", "happy."], staffView: false, onRetry: () => {} };
    const view = render(<SkeletonGatePanel {...props} state={state} />);
    expect(screen.queryByText("S·2형식")).not.toBeInTheDocument();
    const answer = { element: "S" as const, clause: "main" as const, start: 0, end: 0, head: 0, pattern: "2V" as const };
    view.rerender(<SkeletonGatePanel {...props} state={{ ...state, wrongCount: 3, answers: [answer], unmet: [answer] }} />);
    expect(screen.getByTestId("skeleton-unmet")).toHaveTextContent("S·2형식");
    expect(screen.getByTestId("skeleton-unmet")).toHaveTextContent("She");
    expect(skeletonItemLabel(answer, props.words).element).toBe("S·2형식");
  });
});
 it('목적격 관계대명사 정답은 O가 아닌 O.R.P로 안내한다', () => {
   const key = [{ element: 'conjunction' as const, grammarId: '12-1', clause: 'sub' as const, start: 0, end: 0, head: 0 },
     { element: 'O' as const, clause: 'sub' as const, start: 0, end: 0, head: 0 }];
   expect(skeletonItemLabel(key[1], ['which'], key).element).toBe('O.R.P (목적격)');
 });

it('준동사 정답은 어법번호로 표시하고 안쪽 비필수 보어는 안내하지 않는다', () => {
 const items = [{ element: 'toV' as const, clause: 'verbal' as const, usage: '명사' as const, start: 0, end: 1, head: 1 },
   { element: 'C' as const, clause: 'verbal' as const, start: 2, end: 2, head: 2 }];
 render(<SkeletonGatePanel loading={false} error={false} words={['to','be','safe']} staffView onRetry={() => {}}
 state={{ gate: true, requiredTotal: 1, wrongCount: 0, revealAfter: 3, passedAt: null, answers: null, items, verbalRequired: true }} />);
 expect(screen.getByText('5번·to V·명사')).toBeInTheDocument();
 expect(screen.queryByText('safe')).not.toBeInTheDocument();
});

describe("세 번 오답 후 자세한 정답 안내", () => {
  const props = { loading: false, error: false, words: ["Reading", "is", "an", "important", "skill", "in", "modern", "societies."], staffView: false, onRetry: () => {} };
  const base: SkeletonGateState = { gate: true, requiredTotal: 4, wrongCount: 3, revealAfter: 3, passedAt: null, answers: [], verbalRequired: true };
  it("틀린 곳마다 정답과 내 선택을 함께 보여 준다", () => {
    const pp = { element: "PP" as const, clause: "main" as const, start: 5, end: 7, head: 7, usage: "형용사" as const };
    render(<SkeletonGatePanel {...props} state={{ ...base, answers: [pp], unmet: [pp], mine: [{ ownerId: "a", element: "PP", start: 5, end: 7, usage: "부사" }], extra: [] }} />);
    const row = screen.getByTestId("skeleton-unmet");
    expect(row).toHaveTextContent("in modern societies.");
    expect(row).toHaveTextContent("정답 전치사구·형용사");
    expect(row).toHaveTextContent("내 선택 전치사구·부사");
  });
  it("고르지 않은 곳은 아직 고르지 않았다고 알려 준다", () => {
    const v = { element: "V" as const, clause: "main" as const, start: 1, end: 1, head: 1 };
    render(<SkeletonGatePanel {...props} state={{ ...base, answers: [v], unmet: [v], mine: [null], extra: [] }} />);
    expect(screen.getByTestId("skeleton-unmet")).toHaveTextContent("아직 고르지 않았어요");
  });
  it("필수는 맞았지만 잘못 덧붙인 주어·동사는 어느 표시인지 보여 준다", () => {
    render(<SkeletonGatePanel {...props} state={{ ...base, unmet: [], mine: [], extra: [{ ownerId: "x", element: "V", start: 3, end: 3 }] }} />);
    expect(screen.getByTestId("skeleton-extra")).toHaveTextContent("important");
    expect(screen.getByTestId("skeleton-extra")).toHaveTextContent("정답에 없는 동사(V) 표시");
  });
});
