import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ from: vi.fn((_table: string) => null as unknown) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: mocks }));

import { loadSentencesByCodes } from "@/lib/sentenceSource";

const rows = Array.from({ length: 216 }, (_, index) => ({
  id: `p${index}`,
  textbook_id: "book-1",
  passage_no: index + 1,
  code: `batch-s${index}`,
  english: `Sentence ${index} works.`,
  korean: null,
  tokens: null,
  analysis_status: "ready",
  textbook: { level: "L09" },
}));

describe("배정 문장 묶음 조회", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.from.mockImplementation(() => {
      let selectedCodes: string[] = [];
      const query = {
        select: vi.fn(),
        in: vi.fn(),
        order: vi.fn(),
        range: vi.fn(async (from: number, to: number) => ({
          data: rows.filter((row) => selectedCodes.includes(row.code)).slice(from, to + 1),
          error: null,
        })),
      };
      query.select.mockReturnValue(query);
      query.in.mockImplementation((_column: string, codes: string[]) => { selectedCodes = codes; return query; });
      query.order.mockReturnValue(query);
      return query;
    });
  });

  it("216개 문장을 100개씩 세 번 조회하고 모두 반환한다", async () => {
    const result = await loadSentencesByCodes(rows.map((row) => row.code));
    expect(mocks.from).toHaveBeenCalledTimes(3);
    expect(result).toHaveLength(216);
    expect(result[0].id).toBe("batch-s0");
    expect(result[215].id).toBe("batch-s215");
  });
});
