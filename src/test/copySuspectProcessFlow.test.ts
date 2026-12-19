import { describe, expect, it, vi, beforeEach } from "vitest";
const api = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: api }));
import { countTranslationCopySuspects, filterTranslationReviewInbox, getTranslationReviewGroup, isCopySuspect } from "@/lib/translationReviewInbox";
import { matchesAnswerFilter } from "@/lib/approvalAnswerClassification";
import { sendProcessChecks } from "@/lib/translationProcessChecks";

const suspect = { manual_copy_suspect: true, aiReview: { status: "needs_review" as const, reason: "" } };
const correct = { referents: "correct" as const, punctuation: "none" as const };
beforeEach(() => { vi.clearAllMocks(); });

describe("복붙 의심 → 학생 답변 → 승인가능", () => {
  it("질문 전과 응답 대기 중에는 복붙 의심함에 남고 승인가능에 들어가지 않는다", () => {
    for (const process_check of [undefined, "waiting" as const]) {
      const item = { ...suspect, process_check };
      expect(filterTranslationReviewInbox([item], "copy_suspect")).toHaveLength(1);
      expect(getTranslationReviewGroup(item)).toBe("needs_review");
      expect(matchesAnswerFilter(correct, "ready", true)).toBe(false);
      expect(matchesAnswerFilter(correct, "review", true)).toBe(true);
    }
  });
  it("학생이 답하면 복붙 의심함에서 빠지고 양호함의 승인가능으로 이동한다", () => {
    const item = { ...suspect, process_check: "answered" as const };
    expect(filterTranslationReviewInbox([item], "copy_suspect")).toHaveLength(0);
    expect(countTranslationCopySuspects([item])).toBe(0);
    expect(filterTranslationReviewInbox([item], "looks_good")).toHaveLength(1);
    expect(isCopySuspect(item)).toBe(true);
    expect(matchesAnswerFilter(correct, "ready", false)).toBe(true);
  });
  it("답한 뒤에도 지시어가 틀린 문장은 검토필요에 남는다", () => {
    expect(matchesAnswerFilter({ referents: "wrong", punctuation: "none" }, "ready", false)).toBe(false);
  });
  it("복붙 의심이 아닌 제출은 답변이 있어도 원래 분류를 유지한다", () => {
    expect(getTranslationReviewGroup({ aiReview: { status: "needs_review", reason: "" }, process_check: "answered" })).toBe("needs_review");
  });
  it("복수 전송에서 실패한 건만 남기고 나머지는 보낸다", async () => {
    api.rpc.mockResolvedValueOnce({ error: null }).mockResolvedValueOnce({ error: new Error("실패") }).mockResolvedValueOnce({ error: null });
    expect(await sendProcessChecks(["a", "b", "c"], "안내")).toEqual({ sent: ["a", "c"], failed: ["b"] });
  });
});
