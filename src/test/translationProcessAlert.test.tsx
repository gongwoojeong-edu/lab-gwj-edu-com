import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({ roles: ["student"], fetch: vi.fn(), answer: vi.fn(), work: vi.fn() }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "student-1" }, roles: state.roles }) }));
vi.mock("@/hooks/useProcessCheckRealtime", () => ({ useProcessCheckRealtime: vi.fn() }));
vi.mock("@/lib/translationProcessChecks", () => ({ fetchNextProcessCheck: state.fetch, answerProcessCheck: state.answer, fetchOwnCheckWork: state.work }));
vi.mock("@/hooks/use-toast", () => ({ toast: vi.fn() }));
import { TranslationProcessCheckAlert } from "@/components/student/TranslationProcessCheckAlert";
import { PROCESS_CHECK_CHOICES, PROCESS_CHECK_MESSAGE } from "@/lib/translationProcessPolicy";
const check = { id: "check-1", sentence_id: "old-sentence", english: "We learn together.", message: PROCESS_CHECK_MESSAGE, choices: PROCESS_CHECK_CHOICES };
function mount() { return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><TranslationProcessCheckAlert /></QueryClientProvider>); }
beforeEach(() => { vi.clearAllMocks(); state.roles = ["student"]; state.fetch.mockResolvedValue(check); state.answer.mockResolvedValue(undefined); state.work.mockResolvedValue({ translation: "우리는 함께 배운다.", analysis: {} }); });
describe("학생 공통 해석 과정 안내", () => {
  it("현재 학습 문장과 관계없이 열리고 응답 성공 후 안내가 사라진다", async () => {
    mount();
    fireEvent.click(await screen.findByRole("button", { name: "해석 과정 답변하기" }));
    fireEvent.click(screen.getByRole("checkbox", { name: PROCESS_CHECK_CHOICES[0] }));
    state.fetch.mockResolvedValue(null);
    fireEvent.click(screen.getByRole("button", { name: "답변 보내기" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "해석 과정 답변하기" })).not.toBeInTheDocument());
    expect(state.answer).toHaveBeenCalledWith(check, [PROCESS_CHECK_CHOICES[0]], "");
  });
  it("답변할 때 원문과 본인 해석을 함께 보여준다", async () => {
    mount();
    fireEvent.click(await screen.findByRole("button", { name: "해석 과정 답변하기" }));
    expect(screen.getByRole("group", { name: "원문 및 학생 분석" })).toHaveTextContent("We learn together.");
    expect(await screen.findByText("우리는 함께 배운다.")).toBeInTheDocument();
  });
  it("조회 실패 시 안내와 다시 불러오기를 유지한다", async () => {
    state.fetch.mockRejectedValueOnce(new Error("연결 실패"));
    mount();
    fireEvent.click(await screen.findByRole("button", { name: "다시 불러오기" }));
    await screen.findByRole("button", { name: "해석 과정 답변하기" });
    expect(state.fetch).toHaveBeenCalledTimes(2);
  });
  it.each(["teacher", "admin"])("%s에게 학생용 응답을 조회하지 않는다", async role => {
    state.roles = ["student", role];
    mount();
    expect(state.fetch).not.toHaveBeenCalled();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});