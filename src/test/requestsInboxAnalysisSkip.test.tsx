import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { AnalysisSkipRequest } from "@/lib/analysisSkipRequests";
import type { WordLearningSkipRequest } from "@/lib/wordLearningSkipRequests";

const mocks = vi.hoisted(() => ({
  pending: [] as AnalysisSkipRequest[],
  handled: [] as AnalysisSkipRequest[],
  review: vi.fn(),
  wordPending: [] as WordLearningSkipRequest[],
  wordHandled: [] as WordLearningSkipRequest[],
  wordReview: vi.fn(),
  toast: vi.fn(),
}));

vi.mock("@/components/teacher/TeacherLayout", () => ({
  TeacherLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/components/teacher/AnalysisSkipReviewDialog", () => ({
  AnalysisSkipReviewDialog: ({ onReview }: { onReview: (decision: string) => void }) => <button onClick={() => onReview("approved")}>검토 후 스킵 승인</button>,
}));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ roles: ["admin"] }) }));
vi.mock("@/hooks/use-toast", () => ({ toast: mocks.toast }));
vi.mock("@/lib/printRequests", () => ({
  fetchPendingPrintRequests: async () => [], fetchHandledPrintRequests: async () => [],
  subscribeToPrintRequests: () => () => {}, markPrintRequestHandled: vi.fn(),
  unmarkPrintRequestHandled: vi.fn(), deletePrintRequest: vi.fn(),
}));
vi.mock("@/lib/analysisReview", () => ({
  fetchInboxReviewRequests: async () => [], subscribeToReviewRequests: () => () => {},
  approveReviewRequest: vi.fn(), rejectReviewRequest: vi.fn(), deleteReviewRequest: vi.fn(),
}));
vi.mock("@/lib/unitWorkflow", () => ({
  fetchPendingUnitPrintWorkflows: async () => [], fetchRecentlyPrintedUnitWorkflows: async () => [],
  markUnitPrinted: vi.fn(), unmarkUnitPrinted: vi.fn(), subscribeToUnitWorkflows: () => () => {},
}));
vi.mock("@/lib/materialViewRequests", () => ({
  fetchPendingMaterialViewRequests: async () => [], fetchHandledMaterialViewRequests: async () => [],
  approveMaterialViewRequest: vi.fn(), rejectMaterialViewRequest: vi.fn(),
  subscribeToMaterialViewRequests: () => () => {},
}));
vi.mock("@/lib/analysisSkipRequests", async () => {
  const actual = await vi.importActual<typeof import("@/lib/analysisSkipRequests")>("@/lib/analysisSkipRequests");
  return {
    ...actual,
    fetchPendingAnalysisSkipRequests: async () => mocks.pending,
    fetchHandledAnalysisSkipRequests: async () => mocks.handled,
    reviewAnalysisSkipRequest: mocks.review,
    subscribeToAnalysisSkipRequests: () => () => {},
  };
});
vi.mock("@/lib/wordLearningSkipRequests", () => ({
  fetchPendingWordLearningSkipRequests: async () => mocks.wordPending,
  fetchHandledWordLearningSkipRequests: async () => mocks.wordHandled,
  reviewWordLearningSkipRequest: mocks.wordReview,
  subscribeToWordLearningSkipRequests: () => () => {},
  wordLearningSkipTargetLabel: (request: WordLearningSkipRequest) =>
    request.scope === "remaining" ? `${request.word}부터 남은 발화 전체 (${request.word_set.length}개)` : `${request.word} · ${request.stage === "speak" ? "발화" : "의미인출"}`,
}));
vi.mock("@/lib/masterAvailability", () => ({ fetchMasterAvailability: async () => ({}) }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => ({
      select: () => ({
        in: async () => ({
          data: [
            { user_id: "student-1", display_name: "김나연", student_no: "gwj0211" },
            { user_id: "student-2", display_name: "박시우", student_no: "gwj0323" },
          ],
          error: null,
        }),
      }),
    }),
  },
}));

import RequestsInbox from "@/pages/teacher/RequestsInbox";

const wordRequest: WordLearningSkipRequest = {
  id: "word-skip-1",
  user_id: "student-1",
  sentence_id: "sentence-1",
  activity_id: "remediation_2",
  word: "provide",
  word_set: ["provide"],
  stage: "speak",
  scope: "single",
  status: "pending",
  requested_at: "2026-12-17T09:00:00.000Z",
  reviewed_at: null,
  reviewed_by: null,
  review_note: null,
};

const request: AnalysisSkipRequest = {
  id: "skip-1",
  user_id: "student-1",
  sentence_id: "L09-2-2026-NE-_-1-1-1-7418754384_47bc3-6",
  status: "pending",
  requested_at: "2026-12-16T13:41:18.123Z",
  reviewed_at: null,
  reviewed_by: null,
  review_note: null,
};

describe("요청확인함 분석 스킵", () => {
  beforeEach(() => {
    mocks.pending = [request];
    mocks.handled = [];
    mocks.wordPending = [];
    mocks.wordHandled = [];
    mocks.review.mockReset();
    mocks.wordReview.mockReset();
    mocks.wordReview.mockImplementation(async () => {
      mocks.wordPending = [];
      mocks.wordHandled = [{
        ...wordRequest,
        status: "approved",
        reviewed_at: "2026-12-17T09:05:00.000Z",
        reviewed_by: "teacher-1",
      }];
    });
    mocks.review.mockImplementation(async () => {
      mocks.pending = [];
      mocks.handled = [{
        ...request,
        status: "approved",
        reviewed_at: "2026-12-16T13:50:00.000Z",
        reviewed_by: "teacher-1",
      }];
    });
    mocks.toast.mockClear();
  });

  it("대기 요청을 표시하고 승인하면 처리완료함에서 승인됨을 보여 준다", async () => {
    render(<MemoryRouter><RequestsInbox /></MemoryRouter>);

    expect(await screen.findByText("김나연")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "대기 1" })).toBeInTheDocument();
    expect(screen.getByText(request.sentence_id)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "검토 후 스킵 승인" }));

    expect(mocks.review).toHaveBeenCalledWith("skip-1", "approved");
    expect(await screen.findByText("승인됨")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "처리완료함 1" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "대기 0" })).toBeInTheDocument();
  });

  it("학생 이름으로 모든 종류의 요청을 검색한다", async () => {
    mocks.pending = [request, { ...request, id: "skip-2", user_id: "student-2", sentence_id: "sentence-2" }];
    mocks.wordPending = [wordRequest];
    render(<MemoryRouter><RequestsInbox /></MemoryRouter>);

    expect(await screen.findByText(request.sentence_id)).toBeInTheDocument();
    expect(screen.getByText("sentence-2")).toBeInTheDocument();
    expect(screen.getByText("provide · 발화")).toBeInTheDocument();

    fireEvent.change(screen.getByRole("textbox", { name: "요청 학생 검색" }), {
      target: { value: "박시우" },
    });

    expect(screen.queryByText(request.sentence_id)).not.toBeInTheDocument();
    expect(screen.getByText("sentence-2")).toBeInTheDocument();
    expect(screen.queryByText("provide · 발화")).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "대기 3" })).toBeInTheDocument();
  });

  it("검색한 학생의 요청이 없으면 안내를 보여 준다", async () => {
    render(<MemoryRouter><RequestsInbox /></MemoryRouter>);

    expect(await screen.findByText(request.sentence_id)).toBeInTheDocument();
    fireEvent.change(screen.getByRole("textbox", { name: "요청 학생 검색" }), {
      target: { value: "없는학생" },
    });

    expect(screen.getByText("검색한 학생의 요청이 없습니다.")).toBeInTheDocument();
    expect(screen.queryByText(request.sentence_id)).not.toBeInTheDocument();
  });

  it("단어학습 요청의 단어와 활동을 보고 승인하면 처리완료함에 남긴다", async () => {
    mocks.pending = [];
    mocks.wordPending = [wordRequest];
    render(<MemoryRouter><RequestsInbox /></MemoryRouter>);

    expect(await screen.findByText("provide · 발화")).toBeInTheDocument();
    expect(screen.getByText("단어학습 스킵")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "대기 1" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "스킵 승인" }));

    expect(mocks.wordReview).toHaveBeenCalledWith("word-skip-1", "approved");
    expect(await screen.findByText("승인됨")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "처리완료함 1" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "대기 0" })).toBeInTheDocument();
  });
});
