import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { approvedSkipOutcome } from "../../supabase/functions/analysis-skeleton/skipApprovalPolicy";
import { SkeletonGatePanel } from "@/components/learning/SkeletonGatePanel";

const mocks = vi.hoisted(() => ({ fetch: vi.fn(), toast: vi.fn() }));
vi.mock("@/lib/analysisSkipRequests", () => ({ fetchMyAnalysisSkipRequest: mocks.fetch, requestAnalysisSkip: vi.fn() }));
vi.mock("@/hooks/use-toast", () => ({ toast: mocks.toast }));
import { AnalysisSkipRequestButton } from "@/components/learning/AnalysisSkipRequestButton";

describe("선생님 승인 분석 스킵", () => {
  beforeEach(() => vi.clearAllMocks());
  it.each(["ensure", "check"])("%s는 통과 기록이 지워졌어도 저장된 승인을 통과로 반환한다", (mode) => {
    expect(approvedSkipOutcome("2026-12-16T14:01:33.785Z", mode)).toMatchObject({
      passed: true, passedAt: "2026-12-16T14:01:33.785Z", skippedByTeacher: true, unmetCount: 0, wrongCount: 0,
    });
  });
  it("승인되지 않은 문장은 스킵 통과를 만들지 않는다", () => {
    expect(approvedSkipOutcome(null, "check")).toBeNull();
  });
  it("선생님의 정답 재생성은 계속 허용한다", () => {
    expect(approvedSkipOutcome("2026-12-16T14:01:33.785Z", "regenerate")).toBeNull();
  });
  it("스킵 승인을 제목·구나 미분석으로 안내하지 않는다", () => {
    render(<SkeletonGatePanel state={{ ...approvedSkipOutcome("2026-12-16T14:01:33.785Z", "ensure")!, revealAfter: 3, verbalRequired: false }} loading={false} error={false} words={[]} staffView={false} onRetry={() => {}} />);
    expect(screen.getByTestId("skeleton-gate")).toHaveTextContent("선생님이 분석 스킵을 승인했어요");
    expect(screen.queryByText(/제목·구처럼/)).not.toBeInTheDocument();
  });
  it("승인 확인은 최신 승인 후 해석 이동을 호출한다", async () => {
    mocks.fetch.mockResolvedValueOnce({ status: "pending" }).mockResolvedValueOnce({ status: "approved" });
    const onApproved = vi.fn().mockResolvedValue(undefined);
    render(<AnalysisSkipRequestButton sentenceId="sentence-1" onApproved={onApproved} />);
    fireEvent.click(await screen.findByRole("button", { name: "승인 확인" }));
    await screen.findByRole("button", { name: "한글 해석으로 이동" });
    expect(onApproved).toHaveBeenCalledOnce();
  });
  it("반려 또는 대기 요청으로는 해석 이동을 허용하지 않는다", async () => {
    mocks.fetch.mockResolvedValue({ status: "pending" });
    const onApproved = vi.fn();
    render(<AnalysisSkipRequestButton sentenceId="sentence-1" onApproved={onApproved} />);
    fireEvent.click(await screen.findByRole("button", { name: "승인 확인" }));
    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith({ title: "아직 선생님 승인을 기다리고 있어요" }));
    expect(onApproved).not.toHaveBeenCalled();
  });
});