import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ from: vi.fn(), upsert: vi.fn(), fetchInChunks: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: mocks.from } }));
vi.mock("@/lib/paginatedQuery", () => ({ fetchAllPages: vi.fn(), fetchInChunks: mocks.fetchInChunks }));
import { addClassReviewBatch } from "@/lib/classReview";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.from.mockReturnValue({ upsert: mocks.upsert });
  mocks.upsert.mockResolvedValue({ error: null });
  mocks.fetchInChunks.mockResolvedValue([]);
});

describe("승인 대기 복수 수업 지정", () => {
  it("선택한 학생·문장·제출과 코칭 메모를 한 선생님에게 함께 저장한다", async () => {
    expect(await addClassReviewBatch([
      { userId: "u1", sentenceId: "s1", approvalId: "selected1", coachMemo: "주어 찾기" },
      { userId: "u2", sentenceId: "s1", approvalId: "selected2" },
    ], "teacher", "공통 설명")).toBe(2);
    expect(mocks.from).toHaveBeenCalledTimes(1);
    expect(mocks.from).toHaveBeenCalledWith("class_review_items");
    expect(mocks.upsert).toHaveBeenCalledWith([
      expect.objectContaining({ user_id: "u1", sentence_id: "s1", approval_id: "selected1", teacher_id: "teacher", note: "공통 설명", status: "open", coach_memo: "주어 찾기" }),
      expect.objectContaining({ user_id: "u2", approval_id: "selected2", teacher_id: "teacher", status: "open" }),
    ], { onConflict: "sentence_id,user_id,teacher_id" });
    expect(mocks.fetchInChunks).toHaveBeenCalledWith([], expect.any(Function));
  });
  it("같은 학생·문장은 하나로 담되 마지막 선택 제출을 보존한다", async () => {
    expect(await addClassReviewBatch([
      { userId: "u1", sentenceId: "s1", approvalId: "old" },
      { userId: "u1", sentenceId: "s1", approvalId: "new" },
    ], "teacher")).toBe(1);
    expect(mocks.upsert.mock.calls[0][0]).toEqual([expect.objectContaining({ approval_id: "new" })]);
  });
  it("저장 실패를 성공으로 처리하지 않고 재시도할 수 있도록 오류를 전달한다", async () => {
    mocks.upsert.mockResolvedValueOnce({ error: new Error("저장 실패") });
    await expect(addClassReviewBatch([{ userId: "u1", sentenceId: "s1", approvalId: "selected" }], "teacher")).rejects.toThrow("저장 실패");
  });
  it("기존 재학습 점검의 제출 id 없는 입력은 최신 승인 조회를 유지한다", async () => {
    mocks.fetchInChunks.mockResolvedValueOnce([{ id: "latest", user_id: "u1", sentence_id: "s1", requested_at: "2026-12-14", attempt_no: 2 }]);
    await addClassReviewBatch([{ userId: "u1", sentenceId: "s1" }], "teacher");
    expect(mocks.fetchInChunks).toHaveBeenCalledWith(["s1"], expect.any(Function));
    expect(mocks.upsert.mock.calls[0][0]).toEqual([expect.objectContaining({ approval_id: "latest" })]);
  });
});