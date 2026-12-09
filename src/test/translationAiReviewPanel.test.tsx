import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ fetch: vi.fn(), request: vi.fn() }));
vi.mock("@/lib/translationAiReview", () => ({
  fetchTranslationAiReview: api.fetch,
  requestTranslationAiReview: api.request,
}));
vi.mock("@/hooks/use-toast", () => ({ toast: vi.fn() }));
import { TranslationAiReviewPanel } from "@/components/learning/TranslationAiReviewPanel";

const review = { approval_id: "pending-1", status: "looks_good", reason: "의미가 정확합니다." };
async function finishPolling() {
  await act(async () => { await vi.advanceTimersByTimeAsync(20000); });
}

describe("AI 검수 결과가 없는 승인대기 복구", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    api.fetch.mockResolvedValue(null);
    api.request.mockResolvedValue(review);
  });
  afterEach(() => { cleanup(); vi.useRealTimers(); });

  it("기존 대기분의 결과가 없으면 버튼으로 실제 분류를 요청한다", async () => {
    render(<TranslationAiReviewPanel approvalId="pending-1" />);
    await finishPolling();
    expect(api.request).not.toHaveBeenCalled();
    await act(async () => { fireEvent.click(screen.getByRole("button")); });
    expect(api.request).toHaveBeenCalledExactlyOnceWith("pending-1");
  });

  it("조회 실패는 분류를 실행하지 않고 결과 조회만 재시도한다", async () => {
    api.fetch.mockRejectedValueOnce(new Error("network"));
    render(<TranslationAiReviewPanel approvalId="pending-1" />);
    await finishPolling();
    api.fetch.mockResolvedValue(review);
    await act(async () => { fireEvent.click(screen.getByRole("button")); });
    expect(api.request).not.toHaveBeenCalled();
    expect(api.fetch).toHaveBeenCalledTimes(2);
  });

  it("결과가 이미 있으면 추가 분류를 요청하지 않는다", async () => {
    api.fetch.mockResolvedValue(review);
    render(<TranslationAiReviewPanel approvalId="pending-1" />);
    await finishPolling();
    expect(api.request).not.toHaveBeenCalled();
    expect(api.fetch).toHaveBeenCalledTimes(1);
  });

  it("분류 요청이 실패하고 결과 행도 없으면 다시 분류를 요청할 수 있다", async () => {
    api.request.mockRejectedValueOnce(new Error("network"));
    render(<TranslationAiReviewPanel approvalId="pending-1" />);
    await finishPolling();
    await act(async () => { fireEvent.click(screen.getByRole("button")); });
    await finishPolling();
    await act(async () => { fireEvent.click(screen.getByRole("button")); });
    expect(api.request).toHaveBeenCalledTimes(2);
  });
});