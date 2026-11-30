import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
const api = vi.hoisted(() => ({ groups: vi.fn(), students: vi.fn(), complete: vi.fn() }));
vi.mock("@/lib/classReview", () => ({
  fetchClassReviewGroups: api.groups, fetchClassReviewStudents: api.students,
  completeClassReviewAttendance: api.complete,
  filterGroupsByStudent: (groups: unknown[]) => groups,
  removeClassReview: vi.fn(), setClassReviewStatus: vi.fn(),
}));
vi.mock("@/lib/classSlideExport", () => ({ deliverFile: vi.fn(), slidesToPdf: vi.fn(), slidesToPng: vi.fn() }));
import { ClassReviewBox } from "@/components/teacher/ClassReviewBox";

describe("수업 완료 학생 선택", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.groups.mockResolvedValue([{
      sentenceId: "sentence-1", itemIds: ["mark-1", "mark-2"], studentIds: ["u1", "u2"],
      teacherIds: ["teacher"], notes: [], english: "A class sentence.",
      students: [{ userId: "u1", name: "참여학생" }, { userId: "u2", name: "미참여학생" }],
    }]);
    api.students.mockResolvedValue([
      { user_id: "u1", display_name: "참여학생", student_no: "001" },
      { user_id: "u2", display_name: "미참여학생", student_no: "002" },
    ]);
    api.complete.mockResolvedValue(undefined);
  });
  it("자동 참여 처리 없이 직접 체크한 학생만 완료·재학습 요청한다", async () => {
    render(<ClassReviewBox isAdmin={false} viewerId="teacher" teachers={[]} />);
    fireEvent.click(await screen.findByRole("checkbox", { name: "선택" }));
    fireEvent.click(screen.getByRole("button", { name: "수업 완료" }));
    const first = await screen.findByRole("checkbox", { name: "참여학생 참여" });
    const second = screen.getByRole("checkbox", { name: "미참여학생 참여" });
    expect(first).not.toBeChecked();
    expect(second).not.toBeChecked();
    fireEvent.click(first);
    fireEvent.click(screen.getByRole("button", { name: "완료 → 재학습 · 1명" }));
    await waitFor(() => expect(api.complete).toHaveBeenCalledWith(["mark-1", "mark-2"], ["u1"]));
  });
});