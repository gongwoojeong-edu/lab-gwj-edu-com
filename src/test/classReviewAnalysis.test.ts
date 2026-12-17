import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ from: vi.fn(), analysisError: false, filters: [] as unknown[][] }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: mocks.from } }));
import { fetchClassReviewGroups } from "@/lib/classReview";

beforeEach(() => {
  mocks.analysisError = false;
  mocks.filters = [];
  const tables: Record<string, unknown[]> = {
    class_review_items: ["u1", "u2"].map((user_id, i) => ({ id: `mark${i}`, user_id, sentence_id: "s1", teacher_id: "t1", created_at: "2026-12-17", note: null })),
    textbook_passages: [{ code: "s1", english: "She works.", unit_id: "unit1" }],
    textbook_units: [{ id: "unit1", textbook_id: "book1" }],
    textbooks: [{ id: "book1", series_id: "series1" }],
    textbook_series: [{ id: "series1" }],
    student_profiles: ["u1", "u2"].map(user_id => ({ user_id, student_no: user_id })),
    sentence_translations: [],
    owner_progress: [
      { sentence_id: "s1", user_id: "u1", owner_id: "w0::0", progress: { pos: "명사", element: "S" } },
      { sentence_id: "s1", user_id: "u2", owner_id: "w1::1", progress: { pos: "동사" } },
    ],
  };
  mocks.from.mockImplementation((table: string) => {
    const q: Record<string, unknown> = {};
    for (const method of ["select", "eq", "in", "order", "range"]) q[method] = (...args: unknown[]) => {
      if (table === "owner_progress") mocks.filters.push([method, ...args]);
      return q;
    };
    q.then = (resolve: (value: unknown) => unknown) => Promise.resolve({ data: tables[table], error: table === "owner_progress" && mocks.analysisError ? new Error("분석 조회 실패") : null }).then(resolve);
    return q;
  });
});

it("프로젝터 분석은 문장과 학생별로 분리하고 완료 답안만 묶어 조회한다", async () => {
  const groups = await fetchClassReviewGroups("open");
  expect(groups[0].students.map(st => st.analysis)).toEqual([
    { "w0::0": { pos: "명사", element: "S" } },
    { "w1::1": { pos: "동사" } },
  ]);
  expect(mocks.filters).toContainEqual(["eq", "completed", true]);
  expect(mocks.filters).toContainEqual(["in", "sentence_id", ["s1"]]);
  expect(mocks.filters).toContainEqual(["in", "user_id", ["u1", "u2"]]);
  expect(mocks.from.mock.calls.filter(([table]) => table === "owner_progress")).toHaveLength(1);
});

it("분석 조회 실패는 빈 답안으로 숨기지 않는다", async () => {
  mocks.analysisError = true;
  await expect(fetchClassReviewGroups("open")).rejects.toThrow("분석 조회 실패");
});