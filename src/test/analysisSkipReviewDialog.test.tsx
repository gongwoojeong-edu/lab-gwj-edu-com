import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AnalysisSkipReviewDialog } from "@/components/teacher/AnalysisSkipReviewDialog";

const mocks = vi.hoisted(() => ({ from: vi.fn(), ensure: vi.fn(), review: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: mocks.from } }));
vi.mock("@/lib/analysisSkeleton", async original => ({ ...await original<typeof import("@/lib/analysisSkeleton")>(), ensureSkeleton: mocks.ensure }));
vi.mock("@/components/learning/SkeletonKeyEditor", () => ({ SkeletonKeyEditor: ({ onSaved }: { onSaved: () => void }) => <button onClick={onSaved}>뼈대 정답 수정</button> }));

const request = { id: "skip-1", user_id: "student-1", sentence_id: "sentence-1", status: "pending" as const, requested_at: "2026-12-21T00:00:00Z", reviewed_at: null, reviewed_by: null, review_note: null };
function mount(override: Partial<typeof request> & { request_kind?: "review"; student_note?: string } = {}) {
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><AnalysisSkipReviewDialog request={{ ...request, ...override }} studentName="김나연" onReview={mocks.review} /></QueryClientProvider>);
  fireEvent.click(screen.getByRole("button", { name: "분석·정답 검토" }));
}
describe("분석 스킵 요청 검토", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.review.mockResolvedValue(undefined);
    mocks.ensure.mockResolvedValue({ items: [{ element: "S", clause: "main", start: 0, end: 0, head: 0, pattern: "1V" }, { element: "V", clause: "main", start: 1, end: 1, head: 1 }] });
    mocks.from.mockImplementation((table: string) => {
      const query = { select: vi.fn(), eq: vi.fn(), maybeSingle: vi.fn().mockResolvedValue({ data: { english: "She works." }, error: null }), then: (resolve: (value: unknown) => void) => resolve({ data: [{ owner_id: "span::sentence-1::0-0", progress: { pos: "명사", element: "S", subjectPattern: "1V" } }], error: null }) };
      query.select.mockReturnValue(query); query.eq.mockReturnValue(query);
      return query;
    });
  });
  it("학생 분석과 채점 정답을 함께 보고 학생 오답이면 해당 요청을 반려한다", async () => {
    mount();
    expect(await screen.findByText("학생 채점에 쓰는 뼈대 정답")).toBeInTheDocument();
    expect(screen.getByText("S·1형식 — She")).toBeInTheDocument();
    const progressQuery = mocks.from.mock.results.find((_, index) => mocks.from.mock.calls[index][0] === "owner_progress")!.value;
    expect(progressQuery.eq).toHaveBeenCalledWith("user_id", "student-1");
    expect(progressQuery.eq).toHaveBeenCalledWith("sentence_id", "sentence-1");
    fireEvent.click(screen.getByRole("button", { name: "학생 오답 · 반려" }));
    await waitFor(() => expect(mocks.review).toHaveBeenCalledWith("rejected"));
  });
  it("정답 수정 후 최신 정답을 다시 읽고 자동 승인하지 않는다", async () => {
    mount();
    await screen.findByText("학생 채점에 쓰는 뼈대 정답");
    mocks.ensure.mockResolvedValue({ items: [{ element: "V", clause: "main", start: 1, end: 1, head: 1 }] });
    fireEvent.click(screen.getByRole("button", { name: "뼈대 정답 수정" }));
    await waitFor(() => expect(mocks.ensure).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByText("주절 · S·1형식 — She")).not.toBeInTheDocument());
    expect(mocks.review).not.toHaveBeenCalled();
  });
  it("채점 정답만 못 불러오면 안내하되 학생 분석을 보고 승인·반려할 수 있다", async () => {
    mocks.ensure.mockRejectedValue(new Error("연결 실패"));
    mount();
    expect(await screen.findByRole("alert")).toHaveTextContent("연결 실패");
    expect(screen.getByText("S·1형식 — She")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "정답 다시 불러오기" })).toBeInTheDocument();
    expect(mocks.review).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "검토 후 스킵 승인" }));
    await waitFor(() => expect(mocks.review).toHaveBeenCalledWith("approved"));
  });
  it("학생 분석을 못 불러오면 안내와 재시도를 표시하고 승인·반려를 막는다", async () => {
    mocks.from.mockImplementation(() => {
      const query = { select: vi.fn(), eq: vi.fn(), maybeSingle: vi.fn().mockResolvedValue({ data: null, error: new Error("연결 실패") }), then: (resolve: (value: unknown) => void) => resolve({ data: null, error: new Error("연결 실패") }) };
      query.select.mockReturnValue(query); query.eq.mockReturnValue(query);
      return query;
    });
    mount();
    expect(await screen.findByRole("alert")).toHaveTextContent("연결 실패");
    expect(screen.queryByRole("button", { name: "검토 후 스킵 승인" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "학생 오답 · 반려" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "다시 불러오기" })).toBeInTheDocument();
  });
  it("이의제기 사유를 보여 주고 답변 후 검토 완료로 처리한다", async () => {
    mount({ request_kind: "review", student_note: "who 정답이 이상해요" });
    await screen.findByText("학생 채점에 쓰는 뼈대 정답");
    expect(screen.getByText("who 정답이 이상해요")).toBeInTheDocument();
    const done = screen.getByRole("button", { name: "검토 후 승인 · 한글해석 이동" });
    expect(done).toBeDisabled();
    expect(screen.queryByRole("button", { name: "검토 후 스킵 승인" })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("검토 답변"), { target: { value: "주격 관계대명사로 정답을 수정했어요" } });
    fireEvent.click(done);
    await waitFor(() => expect(mocks.review).toHaveBeenCalledWith("approved", "주격 관계대명사로 정답을 수정했어요"));
  });
  it("검토 후 승인은 명시적으로 눌렀을 때만 처리한다", async () => {
    mount();
    await screen.findByText("학생 채점에 쓰는 뼈대 정답");
    expect(mocks.review).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "검토 후 스킵 승인" }));
    await waitFor(() => expect(mocks.review).toHaveBeenCalledWith("approved"));
  });
});