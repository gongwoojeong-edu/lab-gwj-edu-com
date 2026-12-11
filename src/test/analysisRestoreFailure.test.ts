import { describe, it, expect, vi, beforeEach } from "vitest";

const fetchOwnerProgressForSentence = vi.fn();
vi.mock("@/integrations/supabase/storage", () => ({
  fetchOwnerProgressForSentence: (...a: unknown[]) => fetchOwnerProgressForSentence(...a),
  upsertOwnerProgress: vi.fn(),
  deleteOwnerProgress: vi.fn(),
}));

import { hydrateCustomAnswersFromCloud, setLocalStorageDisabled } from "@/lib/customAnswers";

describe("저장된 분석 불러오기 실패", () => {
  beforeEach(() => { fetchOwnerProgressForSentence.mockReset(); });

  it("학생 모드에서 불러오기에 실패하면 빈 분석으로 바꾸지 않고 오류를 알린다", async () => {
    setLocalStorageDisabled(true);
    fetchOwnerProgressForSentence.mockImplementation(async () => { throw new Error("network"); });
    let outcome: unknown = "no error";
    try { outcome = await hydrateCustomAnswersFromCloud("s1"); } catch (e) { outcome = e; }
    expect(outcome).toBeInstanceOf(Error);
  });

  it("학생 모드에서 불러오기에 성공하면 저장된 분석을 그대로 돌려준다", async () => {
    setLocalStorageDisabled(true);
    fetchOwnerProgressForSentence.mockResolvedValue([{ sentence_id: "s1", owner_id: "w0::0", progress: { pos: "명사" }, custom_answer: { pos: "명사", role: "주어" }, completed: true }]);
    await expect(hydrateCustomAnswersFromCloud("s1")).resolves.toEqual({ "w0::0": { pos: "명사", role: "주어" } });
  });
});
