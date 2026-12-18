import { beforeEach, describe, expect, it, vi } from "vitest";
const { query } = vi.hoisted(() => ({ query: { select: vi.fn(), eq: vi.fn(), gte: vi.fn(), order: vi.fn(), limit: vi.fn(), maybeSingle: vi.fn() } }));
vi.mock("@/lib/authState", () => ({ getCurrentUserId: vi.fn().mockResolvedValue("student-1") }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: vi.fn(() => query) } }));
import { fetchLatestWordPre } from "@/lib/wordPre";

describe("단어부터 재학습 완료 기록", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    for (const key of ["select", "eq", "gte", "order", "limit"] as const) query[key].mockReturnValue(query);
    query.maybeSingle.mockResolvedValue({ data: null, error: null });
  });
  it("재학습 요청보다 오래된 단어 완료 기록은 불러오지 않는다", async () => {
    await fetchLatestWordPre("sentence-1", "2026-12-18T08:00:00Z");
    expect(query.gte).toHaveBeenCalledWith("taken_at", "2026-12-18T08:00:00Z");
    expect(query.eq).toHaveBeenCalledWith("user_id", "student-1");
    expect(query.eq).toHaveBeenCalledWith("sentence_id", "sentence-1");
  });
  it("일반 학습에서는 기존 완료 조회를 유지한다", async () => {
    await fetchLatestWordPre("sentence-1");
    expect(query.gte).not.toHaveBeenCalled();
  });
});