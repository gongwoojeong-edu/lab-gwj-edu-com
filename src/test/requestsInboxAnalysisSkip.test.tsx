import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { AnalysisSkipRequest } from "@/lib/analysisSkipRequests";

const mocks = vi.hoisted(() => ({
  pending: [] as AnalysisSkipRequest[],
  handled: [] as AnalysisSkipRequest[],
  review: vi.fn(),
  toast: vi.fn(),
}));

vi.mock("@/components/teacher/TeacherLayout", () => ({
  TeacherLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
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
vi.mock("@/lib/masterAvailability", () => ({ fetchMasterAvailability: async () => ({}) }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => ({
      select: () => ({
        in: async () => ({
          data: [{ user_id: "student-1", display_name: "김나연", student_no: "gwj0211" }],
          error: null,
        }),
      }),
    }),
  },
}));

import RequestsInbox from "@/pages/teacher/RequestsInbox";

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
    mocks.review.mockReset();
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

    fireEvent.click(screen.getByRole("button", { name: "스킵 승인" }));

    expect(mocks.review).toHaveBeenCalledWith("skip-1", "approved");
    expect(await screen.findByText("승인됨")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "처리완료함 1" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "대기 0" })).toBeInTheDocument();
  });
});
