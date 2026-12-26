import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { approvedSkipOutcome } from "../../supabase/functions/analysis-skeleton/skipApprovalPolicy";
import { SkeletonGatePanel } from "@/components/learning/SkeletonGatePanel";

const mocks = vi.hoisted(() => ({ fetch: vi.fn(), toast: vi.fn(), request: vi.fn() }));
vi.mock("@/lib/analysisSkipRequests", () => ({ fetchMyAnalysisSkipRequest: mocks.fetch, requestAnalysisSkip: mocks.request }));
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
  it.each(["ensure", "check"])("%s: 검토 완료는 스킵 통과로 취급하지 않는다", mode => {
    expect(approvedSkipOutcome("2026-12-26T00:00:00Z", mode, "review")).toBeNull();
  });
  it("학생은 이의제기 이유를 적어 검토를 요청하고 자동 이동하지 않는다", async () => {
    mocks.fetch.mockResolvedValue(null);
    mocks.request.mockResolvedValue({ status: "pending", request_kind: "review" });
    const onApproved = vi.fn();
    render(<AnalysisSkipRequestButton sentenceId="sentence-1" onApproved={onApproved} />);
    fireEvent.click(await screen.findByRole("button", { name: "분석 검토 요청" }));
    const submit = screen.getByRole("button", { name: "요청 등록" });
    expect(submit).toBeDisabled();
    fireEvent.change(screen.getByLabelText("어느 부분이 왜 이상한가요?"), { target: { value: "who를 주격으로 골랐는데 오답이에요" } });
    fireEvent.click(submit);
    await waitFor(() => expect(mocks.request).toHaveBeenCalledWith("sentence-1", { request_kind: "review", student_note: "who를 주격으로 골랐는데 오답이에요" }));
    expect(onApproved).not.toHaveBeenCalled();
  });
  it("검토 완료 답변은 보여 주고 다시 읽되 한글해석 이동은 호출하지 않는다", async () => {
    mocks.fetch.mockResolvedValue({ status: "approved", request_kind: "review", review_note: "정답을 수정했어요. 다시 채점해 주세요." });
    const onApproved = vi.fn(); const onReviewed = vi.fn().mockResolvedValue(undefined);
    render(<AnalysisSkipRequestButton sentenceId="sentence-1" onApproved={onApproved} onReviewed={onReviewed} />);
    fireEvent.click(await screen.findByRole("button", { name: "검토 결과 확인" }));
    await waitFor(() => expect(onReviewed).toHaveBeenCalledOnce());
    expect(screen.getByText(/정답을 수정했어요/)).toBeInTheDocument();
    expect(onApproved).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "분석 검토 요청" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "선생님께 분석 스킵 요청" })).toBeInTheDocument();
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