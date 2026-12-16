import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
const mocks = vi.hoisted(() => ({ refs: vi.fn(), master: vi.fn(), rpc: vi.fn(), invoke: vi.fn(), punctuation: vi.fn(), punctuationReview: vi.fn() }));
vi.mock("@/lib/pronounReferentStore", () => ({ fetchReferents: mocks.refs, fetchMasterReferents: mocks.master }));
vi.mock("@/lib/punctuationMarkStore", () => ({ fetchPunctuationMarks: mocks.punctuation, requestPunctuationAiReview: mocks.punctuationReview }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: mocks.rpc, functions: { invoke: mocks.invoke } } }));
vi.mock("@/hooks/use-toast", () => ({ toast: vi.fn() }));
import { PronounReferentReview } from "@/components/learning/PronounReferentReview";
import { PunctuationMarkSummary } from "@/components/learning/PunctuationMarkSummary";

const props = { studentUserId: "student", sentenceId: "sentence", approvalId: "approval", english: "Literacy means reading and writing.", onReviewChange: vi.fn() };
const wrap = (element: React.ReactNode) => <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{element}</QueryClientProvider>;
beforeEach(() => {
  vi.clearAllMocks();
  mocks.refs.mockResolvedValue([]);
  mocks.master.mockResolvedValue(new Map());
  mocks.rpc.mockResolvedValue({ data: [], error: null });
  mocks.invoke.mockResolvedValue({ data: { items: [] }, error: null });
  mocks.punctuation.mockResolvedValue([]);
  mocks.punctuationReview.mockResolvedValue({ items: [] });
});

describe("승인 검토 대상 없는 문장은 조회 생략", () => {
  it("지시어 없는 문장은 답안·정답·AI·대상 조회 없이 바로 검토 완료", async () => {
    render(wrap(<PronounReferentReview {...props} />));
    await waitFor(() => expect(props.onReviewChange).toHaveBeenLastCalledWith(true));
    expect(mocks.refs).not.toHaveBeenCalled();
    expect(mocks.master).not.toHaveBeenCalled();
    expect(mocks.invoke).not.toHaveBeenCalled();
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(screen.queryByText(/확인 중/)).toBeNull();
  });

  it("the가 있어도 원장 지정이 없으면 위치 확인만 하고 답안·AI는 읽지 않는다", async () => {
    render(wrap(<PronounReferentReview {...props} english="The bird sang." />));
    await waitFor(() => expect(props.onReviewChange).toHaveBeenLastCalledWith(true));
    expect(mocks.rpc).toHaveBeenCalledWith("pronoun_referent_required_indices", { _sentence_id: "sentence" });
    expect(mocks.refs).not.toHaveBeenCalled();
    expect(mocks.master).not.toHaveBeenCalled();
    expect(mocks.invoke).not.toHaveBeenCalled();
  });

  it("원장이 지정한 the가 정답과 같으면 숨기고 체크 없이 통과한다", async () => {
    mocks.rpc.mockResolvedValue({ data: [0], error: null });
    const answer = { wordIndex: 0, word: "The", kind: "outside", outsideText: "a known bird" };
    mocks.refs.mockResolvedValue([answer]);
    mocks.master.mockResolvedValue(new Map([[0, answer]]));
    render(wrap(<PronounReferentReview {...props} english="The bird sang." />));
    await waitFor(() => expect(props.onReviewChange).toHaveBeenLastCalledWith(true));
    expect(screen.getByText(/틀린 항목 없음/)).toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(mocks.invoke).not.toHaveBeenCalled();
  });

  it("원장 정답과 다른 지시어는 정답과 함께 보이고 체크해야 통과한다", async () => {
    mocks.rpc.mockResolvedValue({ data: [0], error: null });
    mocks.refs.mockResolvedValue([{ wordIndex: 0, word: "The", kind: "outside", outsideText: "a cat" }]);
    mocks.master.mockResolvedValue(new Map([[0, { wordIndex: 0, word: "The", kind: "outside", outsideText: "a known bird" }]]));
    render(wrap(<PronounReferentReview {...props} english="The bird sang." />));
    const checkbox = await screen.findByRole("checkbox", { name: "The 지시어 검토 완료" });
    expect(screen.getByText(/정답: The → a known bird/)).toBeInTheDocument();
    expect(props.onReviewChange).toHaveBeenLastCalledWith(false);
    fireEvent.click(checkbox);
    await waitFor(() => expect(props.onReviewChange).toHaveBeenLastCalledWith(true));
  });

  it("맞은 항목은 숨기고 틀린 항목만 보여 주며, 틀린 것만 체크하면 통과한다", async () => {
    mocks.refs.mockResolvedValue([
      { wordIndex: 0, word: "They", kind: "outside", outsideText: "the students" },
      { wordIndex: 2, word: "it", kind: "outside", outsideText: "the book" },
    ]);
    mocks.invoke.mockResolvedValue({ data: { items: [
      { word_index: 0, verdict: "correct", correct_answer: "the students", reason: "맞음" },
      { word_index: 2, verdict: "wrong", correct_answer: "the letter", reason: "앞 문장" },
    ] }, error: null });
    render(wrap(<PronounReferentReview {...props} english="They read it." />));
    const checkbox = await screen.findByRole("checkbox", { name: "it 지시어 검토 완료" });
    expect(screen.queryByRole("checkbox", { name: "They 지시어 검토 완료" })).toBeNull();
    expect(screen.getByText(/the letter/)).toBeInTheDocument();
    expect(props.onReviewChange).toHaveBeenLastCalledWith(false);
    fireEvent.click(checkbox);
    await waitFor(() => expect(props.onReviewChange).toHaveBeenLastCalledWith(true));
  });

  it("판정이 모두 맞으면 체크 없이 통과하고, 미제출·판단 불가는 확인 필요로 남긴다", async () => {
    mocks.refs.mockResolvedValue([{ wordIndex: 0, word: "They", kind: "outside", outsideText: "the students" }]);
    mocks.invoke.mockResolvedValue({ data: { items: [{ word_index: 0, verdict: "correct", correct_answer: "the students", reason: "맞음" }] }, error: null });
    const view = render(wrap(<PronounReferentReview {...props} english="They study." />));
    await waitFor(() => expect(props.onReviewChange).toHaveBeenLastCalledWith(true));
    expect(screen.queryByRole("checkbox")).toBeNull();
    mocks.invoke.mockResolvedValue({ data: { items: [{ word_index: 0, verdict: "uncertain", correct_answer: "", reason: "문맥 부족" }] }, error: null });
    view.rerender(wrap(<PronounReferentReview {...props} english="They study it." />));
    expect(await screen.findByRole("checkbox", { name: "They 지시어 검토 완료" })).toBeInTheDocument();
    expect(screen.getByText(/it → 미제출/)).toBeInTheDocument();
    expect(props.onReviewChange).toHaveBeenLastCalledWith(false);
  });

  it("판정이 없는 대명사는 확인 필요로 보이고 체크해야 통과한다", async () => {
    mocks.refs.mockResolvedValue([{ wordIndex: 0, word: "They", kind: "outside", outsideText: "the students" }]);
    render(wrap(<PronounReferentReview {...props} english="They study." />));
    const checkbox = await screen.findByRole("checkbox", { name: "They 지시어 검토 완료" });
    expect(props.onReviewChange).toHaveBeenLastCalledWith(false);
    expect(mocks.refs).toHaveBeenCalledWith("student", "sentence");
    fireEvent.click(checkbox);
    await waitFor(() => expect(props.onReviewChange).toHaveBeenLastCalledWith(true));
  });

  it("원문이 아직 없으면 대상 없음으로 오인하여 통과시키지 않는다", async () => {
    render(wrap(<PronounReferentReview {...props} english="" />));
    await waitFor(() => expect(props.onReviewChange).toHaveBeenLastCalledWith(false));
    expect(mocks.refs).not.toHaveBeenCalled();
  });

  it("지정 대상 조회 실패와 답안 조회 실패는 검토를 완료하지 않는다", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { message: "offline" } });
    const view = render(wrap(<PronounReferentReview {...props} english="The bird sang." />));
    expect(await screen.findByRole("alert")).toHaveTextContent("지시어 대상 확인에 실패");
    expect(props.onReviewChange).toHaveBeenLastCalledWith(false);
    mocks.refs.mockRejectedValue(new Error("offline"));
    view.rerender(wrap(<PronounReferentReview {...props} english="They study." />));
    expect(await screen.findByText(/대명사 지시어를 불러오지 못했어요/)).toBeInTheDocument();
    expect(props.onReviewChange).toHaveBeenLastCalledWith(false);
  });

  it("마침표·물음표·숫자 사이 콤마만 있으면 문장부호 답안을 읽지 않는다", () => {
    render(wrap(<PunctuationMarkSummary studentUserId="student" sentenceId="sentence" english="Reading costs 1,000 won. Really?" />));
    expect(mocks.punctuation).not.toHaveBeenCalled();
    expect(screen.queryByText(/문장부호/)).toBeNull();
  });

  it("대상 문장부호가 있으면 저장 내용을 조회하고 표시한다", async () => {
    mocks.punctuation.mockResolvedValue([{ markIndex: 0, mark: ",", kind: "부사 콤마" }]);
    render(wrap(<PunctuationMarkSummary studentUserId="student" sentenceId="sentence" english="However, birds sing." />));
    expect(await screen.findByText("콤마 (However 뒤) → 부사 콤마")).toBeInTheDocument();
    expect(mocks.punctuation).toHaveBeenCalledWith("student", "sentence");
  });

  it("원장 정답이 없는 문장부호는 AI 틀림과 정답을 표시한다", async () => {
    mocks.punctuation.mockResolvedValue([{ markIndex: 0, mark: ",", kind: "동격" }]);
    mocks.punctuationReview.mockResolvedValue({ items: [{ mark_index: 0, verdict: "wrong", correct_kind: "부사 콤마", reason: "부사 뒤 콤마" }] });
    render(wrap(<PunctuationMarkSummary studentUserId="student" sentenceId="sentence" approvalId="approval" english="However, birds sing." />));
    expect(await screen.findByText("· 틀림 · 정답: 부사 콤마")).toBeInTheDocument();
    expect(mocks.punctuationReview).toHaveBeenCalledWith("approval");
  });

  it("문장부호 AI 판정 실패를 숨기지 않고 다시 시도할 수 있다", async () => {
    mocks.punctuation.mockResolvedValue([{ markIndex: 0, mark: ",", kind: "동격" }]);
    mocks.punctuationReview.mockRejectedValue(new Error("offline"));
    render(wrap(<PunctuationMarkSummary studentUserId="student" sentenceId="sentence" approvalId="approval" english="However, birds sing." />));
    expect(await screen.findByRole("alert")).toHaveTextContent("문장부호 정답 판정을 불러오지 못했어요");
    expect(screen.getByRole("button", { name: "다시 판정" })).toBeInTheDocument();
  });

  it("같은 문장의 원문에 문장부호가 추가되면 조회하고 삭제되면 더 읽지 않는다", async () => {
    const view = render(wrap(<PunctuationMarkSummary studentUserId="student" sentenceId="sentence" english="Birds sing." />));
    expect(mocks.punctuation).not.toHaveBeenCalled();
    mocks.punctuation.mockResolvedValue([{ markIndex: 0, mark: ",", kind: "부사 콤마" }]);
    view.rerender(wrap(<PunctuationMarkSummary studentUserId="student" sentenceId="sentence" english="However, birds sing." />));
    expect(await screen.findByText("콤마 (However 뒤) → 부사 콤마")).toBeInTheDocument();
    view.rerender(wrap(<PunctuationMarkSummary studentUserId="student" sentenceId="sentence" english="Birds sing." />));
    expect(mocks.punctuation).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/문장부호 성격/)).toBeNull();
  });

  it.each(["slow", "failed"])("원문 수정 후 %s 재판정에서도 이전 정답 제안·메모 버튼을 남기지 않는다", async mode => {
    mocks.refs.mockResolvedValue([{ wordIndex: 0, word: "They", kind: "outside", outsideText: "the students" }]);
    mocks.invoke.mockResolvedValueOnce({ data: { items: [{ word_index: 0, verdict: "wrong", correct_answer: "old answer", reason: "이전 판정" }] }, error: null });
    const view = render(wrap(<PronounReferentReview {...props} english="They study." onInsertMemo={vi.fn()} />));
    await screen.findByText(/old answer/);
    let resolve!: (value: unknown) => void;
    mocks.invoke.mockImplementationOnce(() => new Promise(r => { resolve = r; }));
    view.rerender(wrap(<PronounReferentReview {...props} english="They now study." onInsertMemo={vi.fn()} />));
    await screen.findByText("AI가 지시어를 판정하는 중…");
    expect(screen.queryByText(/old answer/)).toBeNull();
    expect(screen.queryByRole("button", { name: /틀린 지시어 정답을 코칭 메모에 넣기/ })).toBeNull();
    await act(async () => resolve(mode === "failed" ? { data: null, error: { message: "failed" } } : { data: { items: [] }, error: null }));
    expect(screen.queryByText(/old answer/)).toBeNull();
  });
});