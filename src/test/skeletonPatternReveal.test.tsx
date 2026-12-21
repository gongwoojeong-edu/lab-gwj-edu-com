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