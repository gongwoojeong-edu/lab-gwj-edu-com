import { describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ from: vi.fn(), upsert: vi.fn(), select: vi.fn(), eq: vi.fn(), order: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: mocks.from } }));
import { PREVIOUS_SENTENCE_SITUATION } from "@/lib/pronounReferents";
import { fetchReferents, saveReferentAnswer } from "@/lib/pronounReferentStore";

describe("앞문장 전체 상황 저장", () => {
  it("기존 문장 밖 지시어 저장·조회로 선택을 그대로 복원한다", async () => {
    const answer = { wordIndex: 0, word: "This", kind: "outside" as const, outsideText: PREVIOUS_SENTENCE_SITUATION };
    mocks.from.mockReturnValue({ upsert: mocks.upsert, select: mocks.select });
    mocks.upsert.mockResolvedValue({ error: null });
    await saveReferentAnswer("student-a", "sentence-a", answer);
    expect(mocks.upsert).toHaveBeenCalledWith(expect.objectContaining({
      user_id: "student-a", sentence_id: "sentence-a", word_index: 0,
      kind: "outside", outside_text: "the entire previous sentence (situation)", target_index: null,
    }), { onConflict: "user_id,sentence_id,word_index" });
    mocks.select.mockReturnValue({ eq: mocks.eq });
    mocks.eq.mockReturnValue({ eq: mocks.eq, order: mocks.order });
    mocks.order.mockResolvedValue({ data: [{
      user_id: "student-a", word_index: 0, word: "This", kind: "outside",
      outside_text: PREVIOUS_SENTENCE_SITUATION, target_index: null, non_pronoun_type: null,
    }], error: null });
    expect(await fetchReferents("student-a", "sentence-a")).toEqual([{ ...answer, targetIndex: null, nonPronounType: null }]);
  });
});