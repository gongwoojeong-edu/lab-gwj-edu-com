import { fireEvent, render, screen, waitFor, cleanup } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const { approveGoodRequests } = vi.hoisted(() => ({ approveGoodRequests: vi.fn() }));
vi.mock("@/lib/bulkGoodApprovals", () => ({ approveGoodRequests }));
vi.mock("@/hooks/use-toast", () => ({ toast: vi.fn() }));
vi.mock("@/components/learning/PronounReferentReview", () => ({
  PronounReferentReview: ({ approvalId, onReviewChange }: any) => (
    <input type="checkbox" aria-label={`검토 ${approvalId}`} onChange={(e) => onReviewChange(e.target.checked)} />
  ),
}));
import { BulkGoodApprovalDialog } from "@/components/teacher/BulkGoodApprovalDialog";
const targets = ["a", "b", "c"].map((id) => ({ id, user_id: `u${id}`, sentence_id: `s${id}` }));
function setup() {
  const onOpenChange = vi.fn();
  const onItemApproved = vi.fn();
  render(<BulkGoodApprovalDialog targets={targets} onOpenChange={onOpenChange} onItemApproved={onItemApproved} onFinished={vi.fn()} />);
  return { onOpenChange, onItemApproved };
}
describe("검토 완료된 건만 복수 승인", () => {
  afterEach(cleanup);
  beforeEach(() => {
    approveGoodRequests.mockReset();
    approveGoodRequests.mockImplementation(async (items, success) => {
      items.forEach((item: any) => success(item.id));
      return { succeeded: items.map((item: any) => item.id), failures: [] };
    });
  });
  it("미검토가 섞여 있어도 완료된 두 건만 승인하고 나머지는 남긴다", async () => {
    const { onOpenChange, onItemApproved } = setup();
    expect(screen.getByTestId("bulk-good-approve-button")).toBeDisabled();
    fireEvent.click(screen.getByLabelText("검토 a"));
    fireEvent.click(screen.getByLabelText("검토 c"));
    fireEvent.click(screen.getByRole("button", { name: "검토 완료 2건 승인(잘함)" }));
    await waitFor(() => expect(onItemApproved).toHaveBeenCalledTimes(2));
    expect(approveGoodRequests.mock.calls[0][0].map((item: any) => item.id)).toEqual(["a", "c"]);
    expect(screen.getByLabelText("검토 b")).toBeInTheDocument();
    expect(screen.queryByLabelText("검토 a")).not.toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
    fireEvent.click(screen.getByLabelText("검토 b"));
    fireEvent.click(screen.getByRole("button", { name: "검토 완료 1건 승인(잘함)" }));
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  });
  it("검토 체크를 해제한 건은 승인 대상에서 제외한다", async () => {
    setup();
    fireEvent.click(screen.getByLabelText("검토 a"));
    fireEvent.click(screen.getByLabelText("검토 b"));
    fireEvent.click(screen.getByLabelText("검토 b"));
    fireEvent.click(screen.getByRole("button", { name: "검토 완료 1건 승인(잘함)" }));
    await waitFor(() => expect(approveGoodRequests).toHaveBeenCalledTimes(1));
    expect(approveGoodRequests.mock.calls[0][0].map((item: any) => item.id)).toEqual(["a"]);
  });
  it("실패 건과 미검토 건은 유지하고 재시도에서도 미검토 건을 보내지 않는다", async () => {
    approveGoodRequests.mockResolvedValueOnce({ succeeded: [], failures: [{ id: "a", message: "시험 오류" }] });
    const { onOpenChange } = setup();
    fireEvent.click(screen.getByLabelText("검토 a"));
    fireEvent.click(screen.getByRole("button", { name: "검토 완료 1건 승인(잘함)" }));
    await screen.findByRole("alert");
    expect(screen.getByLabelText("검토 a")).toBeChecked();
    expect(screen.getByLabelText("검토 b")).not.toBeChecked();
    fireEvent.click(screen.getByRole("button", { name: "검토 완료 1건 승인(잘함)" }));
    await waitFor(() => expect(approveGoodRequests).toHaveBeenCalledTimes(2));
    expect(approveGoodRequests.mock.calls[1][0].map((item: any) => item.id)).toEqual(["a"]);
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});