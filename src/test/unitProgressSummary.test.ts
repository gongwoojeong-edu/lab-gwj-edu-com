import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ from: vi.fn((_table: string) => null as unknown) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: mocks }));

import { buildUnitProgressSummaries, summarizeUnitProgressMany } from "@/lib/unitProgressSummary";

const passageRows = Array.from({ length: 40 }, (_, index) => ({
  id: `p${index}`,
  code: `s${index}`,
  unit_id: `u${index}`,
}));
const progressRows = passageRows.map((row, index) => ({
  sentence_id: row.code,
  word_test_done: true,
  translation_done: true,
  analysis_done: index !== 3,
}));

function mockQueries() {
  mocks.from.mockImplementation((table: string) => {
    const rows = table === "textbook_passages" ? passageRows : progressRows;
    const query = {
      select: vi.fn(),
      in: vi.fn(),
      eq: vi.fn(),
      order: vi.fn(),
      range: vi.fn(async (from: number, to: number) => ({ data: rows.slice(from, to + 1), error: null })),
    };
    query.select.mockReturnValue(query);
    query.in.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    query.order.mockReturnValue(query);
    return query;
  });
}

describe("유닛 진도 묶음 조회", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockQueries();
  });

  it("40개 유닛도 지문 한 번과 진도 한 번만 조회한다", async () => {
    const result = await summarizeUnitProgressMany(passageRows.map((row) => row.unit_id!), "student-1");
    expect(mocks.from.mock.calls.filter(([table]) => table === "textbook_passages")).toHaveLength(1);
    expect(mocks.from.mock.calls.filter(([table]) => table === "sentence_progress")).toHaveLength(1);
    expect(Object.keys(result)).toHaveLength(40);
    expect(result.u0.completedCodes).toEqual(["s0"]);
    expect(result.u3.pendingCodes).toEqual(["s3"]);
  });

  it("세 단계를 모두 마친 문장만 완료로 계산한다", () => {
    const result = buildUnitProgressSummaries(
      ["u1"],
      [{ code: "s1", unit_id: "u1" }, { code: "s2", unit_id: "u1" }],
      [{ sentence_id: "s1", word_test_done: true, translation_done: true, analysis_done: true }],
    );
    expect(result.u1).toEqual({ totalPassages: 2, completedCodes: ["s1"], pendingCodes: ["s2"] });
  });
});
