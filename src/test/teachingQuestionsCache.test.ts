import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  limit: vi.fn(),
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: mocks.from } }));
vi.mock("@/lib/authState", () => ({ getCurrentUserId: vi.fn(async () => "student-1") }));

import {
  fetchOpenQuestionsForStudent,
  invalidateOpenQuestionsCache,
} from "@/lib/teachingQuestions";

describe("첨삭 질문 조회 공유", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    invalidateOpenQuestionsCache();
    const query = {
      select: vi.fn(),
      eq: vi.fn(),
      or: vi.fn(),
      order: vi.fn(),
      limit: mocks.limit,
    };
    query.select.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    query.or.mockReturnValue(query);
    query.order.mockReturnValue(query);
    mocks.limit.mockResolvedValue({ data: [], error: null });
    mocks.from.mockReturnValue(query);
  });

  it("같은 학생의 동시·직후 조회는 한 번만 요청하고 변경 시 무효화한다", async () => {
    const [first, second] = await Promise.all([
      fetchOpenQuestionsForStudent("student-1"),
      fetchOpenQuestionsForStudent("student-1"),
    ]);
    await fetchOpenQuestionsForStudent("student-1");
    expect(first).toEqual(second);
    expect(mocks.from).toHaveBeenCalledTimes(1);

    invalidateOpenQuestionsCache("student-1");
    await fetchOpenQuestionsForStudent("student-1");
    expect(mocks.from).toHaveBeenCalledTimes(2);
  });
});
