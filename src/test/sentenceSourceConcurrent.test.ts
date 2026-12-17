import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ from: vi.fn((_table: string) => null as unknown) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: mocks }));

import { SENTENCES } from "@/data/sentences";
import { hydrateSentencesFromDb, invalidateSentenceCache } from "@/lib/sentenceSource";

const levelBook = { id: "level-book", level: "L09", unit_no: 1 };
const levelPassage = {
  id: "level-passage",
  textbook_id: "level-book",
  passage_no: 1,
  code: "level-first-sentence",
  english: "The current level arrives first.",
  korean: null,
  analysis_status: "ready",
};

describe("교재 범위별 비동기 적재", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    invalidateSentenceCache();
    sessionStorage.clear();
  });

  it("전체 교재가 늦어도 현재 레벨 적재는 먼저 끝난다", async () => {
    let finishAll!: (value: { data: unknown[] }) => void;
    const allTextbooks = new Promise<{ data: unknown[] }>((resolve) => { finishAll = resolve; });
    const allQuery = {
      select: vi.fn(),
      then: allTextbooks.then.bind(allTextbooks),
    };
    allQuery.select.mockReturnValue(allQuery);

    const levelQuery = {
      select: vi.fn(),
      in: vi.fn(async () => ({ data: [levelBook], error: null })),
    };
    levelQuery.select.mockReturnValue(levelQuery);

    const passageQuery = {
      select: vi.fn(),
      in: vi.fn(async () => ({ data: [levelPassage], error: null })),
    };
    passageQuery.select.mockReturnValue(passageQuery);

    // 전체 조회는 select 결과 자체를 await 하고, 레벨 조회는 in()까지 이어진다.
    let textbookCall = 0;
    mocks.from.mockImplementation((table: string) => {
      if (table === "textbook_passages") return passageQuery;
      if (table === "textbooks") {
        textbookCall += 1;
        return textbookCall === 1 ? allQuery : levelQuery;
      }
      return null;
    });

    const all = hydrateSentencesFromDb();
    const level = hydrateSentencesFromDb(false, { levels: ["L09"] });
    await level;

    expect(SENTENCES.some((sentence) => sentence.id === levelPassage.code)).toBe(true);
    expect(levelQuery.in).toHaveBeenCalledWith("level", ["L09"]);
    finishAll({ data: [] });
    await all;
  });
});
