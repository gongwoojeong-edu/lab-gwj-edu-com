import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ fetch: vi.fn(), request: vi.fn() }));
vi.mock("@/lib/translationAiReview", () => ({
  fetchTranslationAiReview: api.fetch,
  requestCoachingDraft: api.request,
}));
vi.mock("@/hooks/use-toast", () => ({ toast: vi.fn() }));
import { CoachingDraftButton } from "@/components/learning/CoachingDraftButton";

const draft = { no_skipping: "often", no_guessing: "", grammar_watch: "", other: "" };

describe("코칭 초안 버튼", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(cleanup);

  it("초안은 자동으로 넣지 않고, 선생님이 눌렀을 때만 입력란에 넣는다", async () => {
    api.fetch.mockResolvedValue({ status: "needs_review", coaching: draft });
    const onInsert = vi.fn();
    render(<CoachingDraftButton approvalId="a1" onInsert={onInsert} />);
    const button = await screen.findByRole("button", { name: "코칭 초안 넣기" });
    expect(onInsert).not.toHaveBeenCalled();
    fireEvent.click(button);
    expect(onInsert).toHaveBeenCalledExactlyOnceWith(draft);
    expect(api.request).not.toHaveBeenCalled();
  });

  it("양호 제출에는 버튼을 보이지 않는다", async () => {
    api.fetch.mockResolvedValue({ status: "looks_good", coaching: null });
    const { container } = render(<CoachingDraftButton approvalId="a1" onInsert={vi.fn()} />);
    await waitFor(() => expect(api.fetch).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });

  it("초안 없는 기존 검토 필요 제출은 눌렀을 때 한 번 만들어 넣는다", async () => {
    api.fetch.mockResolvedValue({ status: "needs_review", coaching: null });
    api.request.mockResolvedValue({ status: "needs_review", coaching: draft });
    const onInsert = vi.fn();
    render(<CoachingDraftButton approvalId="a1" onInsert={onInsert} />);
    fireEvent.click(await screen.findByRole("button", { name: "코칭 초안 만들기" }));
    await waitFor(() => expect(onInsert).toHaveBeenCalledExactlyOnceWith(draft));
    expect(api.request).toHaveBeenCalledExactlyOnceWith("a1");
  });

  it("버튼과 안내에 AI라는 글자를 쓰지 않는다 (코칭 화면 캡처 오해 방지)", async () => {
    api.fetch.mockResolvedValue({ status: "needs_review", coaching: draft });
    const { container } = render(<CoachingDraftButton approvalId="a1" onInsert={vi.fn()} />);
    await screen.findByRole("button", { name: "코칭 초안 넣기" });
    expect(container.innerHTML).not.toMatch(/AI/);
  });
});
