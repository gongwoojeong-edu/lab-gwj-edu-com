import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const mocks = vi.hoisted(() => ({ fetch: vi.fn(), request: vi.fn(), toast: vi.fn() }));
vi.mock("@/lib/wordLearningSkipRequests", () => ({
  fetchMyWordLearningSkipRequest: mocks.fetch,
  requestWordLearningSkip: mocks.request,
  wordLearningSkipStageLabel: (stage: string) => stage === "speak" ? "발화" : "의미인출",
}));
vi.mock("@/hooks/use-toast", () => ({ toast: mocks.toast }));

vi.mock("@/lib/analysisSkipRequests", () => ({
  fetchMyAnalysisSkipRequest: mocks.fetch,
  requestAnalysisSkip: mocks.request,
}));
import { AnalysisSkipRequestButton } from "@/components/learning/AnalysisSkipRequestButton";
import { WordLearningSkipRequestButton } from "@/components/learning/WordLearningSkipRequestButton";

describe("선생님 승인 단어학습 스킵", () => {
  beforeEach(() => vi.clearAllMocks());

  it.each(["word", "analysis"])("%s 조회 실패에도 요청을 등록할 수 있고 승인 전에는 이동하지 않는다", async (kind) => {
    mocks.fetch.mockRejectedValue(new Error("불러오기 실패"));
    mocks.request.mockResolvedValue({ status: "pending" });
    const onApproved = vi.fn().mockResolvedValue(undefined);
    render(kind === "word"
      ? <WordLearningSkipRequestButton sentenceId="sentence-1" activityId="normal" word="provide" stage="speak" onApproved={onApproved} />
      : <AnalysisSkipRequestButton sentenceId="sentence-1" onApproved={onApproved} />);
    await screen.findByRole("alert");
    fireEvent.click(screen.getByRole("button", { name: kind === "word" ? "선생님께 발화 스킵 요청" : "선생님께 분석 스킵 요청" }));
    fireEvent.click(await screen.findByRole("button", { name: "요청 등록" }));
    await screen.findByText("선생님 승인 대기 중");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "승인 확인" }));
    await screen.findByRole("alert");
    expect(screen.getByRole("button", { name: "승인 확인" })).toBeEnabled();
    expect(onApproved).not.toHaveBeenCalled();
  });

  it("비밀번호 대신 현재 단어 활동의 요청을 저장한다", async () => {
    mocks.fetch.mockResolvedValue(null);
    mocks.request.mockResolvedValue({ status: "pending" });
    render(<WordLearningSkipRequestButton sentenceId="sentence-1" activityId="normal" word="provide" stage="speak" onApproved={vi.fn()} />);

    fireEvent.click(await screen.findByRole("button", { name: "선생님께 발화 스킵 요청" }));
    fireEvent.click(await screen.findByRole("button", { name: "요청 등록" }));

    await waitFor(() => expect(mocks.request).toHaveBeenCalledWith({ sentenceId: "sentence-1", activityId: "normal", word: "provide", wordSet: ["provide"], stage: "speak", scope: "single" }));
    expect(screen.queryByText("선생님 패스키")).not.toBeInTheDocument();
    expect(screen.queryByPlaceholderText("••••")).not.toBeInTheDocument();
  });

  it("대기 중에는 통과시키지 않고 승인 후에만 요청한 활동을 넘긴다", async () => {
    mocks.fetch.mockResolvedValueOnce({ status: "pending" }).mockResolvedValueOnce({ status: "approved" });
    const onApproved = vi.fn().mockResolvedValue(undefined);
    render(<WordLearningSkipRequestButton sentenceId="sentence-1" activityId="normal" word="provide" stage="meaning" onApproved={onApproved} />);

    fireEvent.click(await screen.findByRole("button", { name: "승인 확인" }));
    await screen.findByRole("button", { name: "승인된 스킵 적용" });
    expect(onApproved).toHaveBeenCalledOnce();
  });

  it("반려되지 않은 대기 요청은 승인 확인만 다시 한다", async () => {
    mocks.fetch.mockResolvedValue({ status: "pending" });
    const onApproved = vi.fn();
    render(<WordLearningSkipRequestButton sentenceId="sentence-1" activityId="normal" word="provide" stage="speak" onApproved={onApproved} />);

    fireEvent.click(await screen.findByRole("button", { name: "승인 확인" }));
    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith({ title: "아직 선생님 승인을 기다리고 있어요" }));
    expect(onApproved).not.toHaveBeenCalled();
  });

  it("남은 발화 전체 요청은 시작 단어와 범위를 명시한다", async () => {
    mocks.fetch.mockResolvedValue(null);
    render(<WordLearningSkipRequestButton sentenceId="sentence-1" activityId="normal" word="provide" stage="speak" scope="remaining" wordSet={["provide", "guidance"]} onApproved={vi.fn()} />);

    fireEvent.click(await screen.findByRole("button", { name: "선생님께 남은 발화 전체 통과 요청" }));
    expect(await screen.findByText(/provide부터 남은 2개 단어의 발화 활동을 모두 통과하도록 요청합니다/)).toBeInTheDocument();
    expect(screen.getByText(/비밀번호는 필요 없습니다/)).toBeInTheDocument();
    mocks.request.mockResolvedValue({ status: "pending" });
    fireEvent.click(screen.getByRole("button", { name: "요청 등록" }));
    await waitFor(() => expect(mocks.request).toHaveBeenCalledWith(expect.objectContaining({
      activityId: "normal",
      wordSet: ["provide", "guidance"],
      scope: "remaining",
    })));
  });

  it("일반 학습과 다른 복습 회차의 승인을 재사용하지 않고 각각 조회한다", async () => {
    mocks.fetch.mockResolvedValue(null);
    const { rerender } = render(<WordLearningSkipRequestButton sentenceId="sentence-1" activityId="normal" word="provide" stage="speak" onApproved={vi.fn()} />);
    await screen.findByRole("button", { name: "선생님께 발화 스킵 요청" });

    rerender(<WordLearningSkipRequestButton sentenceId="sentence-1" activityId="remediation_2" word="provide" stage="speak" onApproved={vi.fn()} />);

    await waitFor(() => expect(mocks.fetch).toHaveBeenLastCalledWith(expect.objectContaining({
      sentenceId: "sentence-1",
      activityId: "remediation_2",
      wordSet: ["provide"],
    })));
  });
});
