import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ from: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: mocks.from } }));
vi.mock("@/lib/authState", () => ({ getCurrentUserId: async () => "teacher-1" }));

import { fetchHandledAnalysisSkipRequests, requestAnalysisSkip, reviewAnalysisSkipRequest } from "@/lib/analysisSkipRequests";

describe("분석 스킵 요청·승인", () => {
  beforeEach(() => vi.clearAllMocks());

  it("같은 문장에 대기 요청이 있으면 중복으로 만들지 않고 기존 요청을 사용한다", async () => {
    const pending = {
      id: "request-1", user_id: "teacher-1", sentence_id: "sentence-1", status: "pending",
      requested_at: "2026-12-16T09:00:00Z", reviewed_at: null, reviewed_by: null, review_note: null,
    };
    const insertQuery = { insert: vi.fn(), select: vi.fn(), single: vi.fn().mockResolvedValue({ data: null, error: { code: "23505" } }) };
    insertQuery.insert.mockReturnValue(insertQuery); insertQuery.select.mockReturnValue(insertQuery);
    const readQuery = { select: vi.fn(), eq: vi.fn(), order: vi.fn(), limit: vi.fn().mockResolvedValue({ data: [pending], error: null }) };
    readQuery.select.mockReturnValue(readQuery); readQuery.eq.mockReturnValue(readQuery); readQuery.order.mockReturnValue(readQuery);
    mocks.from.mockReturnValueOnce(insertQuery).mockReturnValueOnce(readQuery);

    await expect(requestAnalysisSkip("sentence-1")).resolves.toEqual(pending);
    expect(insertQuery.insert).toHaveBeenCalledWith({ user_id: "teacher-1", sentence_id: "sentence-1" });
    expect(readQuery.eq).toHaveBeenCalledWith("sentence_id", "sentence-1");
  });

  it("처리완료함은 승인·반려 요청을 처리 시각 최신순으로 읽는다", async () => {
    const handled = [{ id: "request-2", status: "approved" }];
    const query = { select: vi.fn(), in: vi.fn(), order: vi.fn(), limit: vi.fn().mockResolvedValue({ data: handled, error: null }) };
    query.select.mockReturnValue(query); query.in.mockReturnValue(query); query.order.mockReturnValue(query);
    mocks.from.mockReturnValue(query);

    await expect(fetchHandledAnalysisSkipRequests()).resolves.toEqual(handled);
    expect(query.in).toHaveBeenCalledWith("status", ["approved", "rejected"]);
    expect(query.order).toHaveBeenCalledWith("reviewed_at", { ascending: false });
    expect(query.order).toHaveBeenCalledWith("id", { ascending: false });
    expect(query.limit).toHaveBeenCalledWith(100);
  });

  it("선생님 승인은 대기 요청에만 처리자와 처리 시각을 기록한다", async () => {
    const query = { update: vi.fn(), eq: vi.fn(), select: vi.fn().mockResolvedValue({ data: [{ id: "request-1" }], error: null }) };
    query.update.mockReturnValue(query); query.eq.mockReturnValue(query);
    mocks.from.mockReturnValue(query);

    await reviewAnalysisSkipRequest("request-1", "approved");
    expect(query.update).toHaveBeenCalledWith(expect.objectContaining({ status: "approved", reviewed_by: "teacher-1", reviewed_at: expect.any(String) }));
    expect(query.eq).toHaveBeenCalledWith("id", "request-1");
    expect(query.eq).toHaveBeenCalledWith("status", "pending");
  });

  it("이미 처리됐거나 권한이 없는 요청은 성공으로 표시하지 않는다", async () => {
    const query = { update: vi.fn(), eq: vi.fn(), select: vi.fn().mockResolvedValue({ data: [], error: null }) };
    query.update.mockReturnValue(query); query.eq.mockReturnValue(query);
    mocks.from.mockReturnValue(query);
    await expect(reviewAnalysisSkipRequest("request-1", "rejected")).rejects.toThrow("이미 처리됐거나");
  });
});
