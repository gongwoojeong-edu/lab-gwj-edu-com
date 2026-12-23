import { describe, expect, it, vi } from "vitest";
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import { completedDeckCodes } from "@/lib/deckCompletion";

describe("deck continuation after assignment submission", () => {
  it("does not repeat Ha-yul's first-round assignment sentences in the subdeck", () => {
    expect([...completedDeckCodes([
      { sentence_id: "1-4", assignment_id: "a", status: "pass" },
      { sentence_id: "2-alt2-2", assignment_id: "b", status: "pass" },
    ], [
      { id: "a", sentence_id: "1-4", round_no: 1 },
      { id: "b", sentence_id: "2-alt2-2", round_no: 1 },
    ])]).toEqual(["1-4", "2-alt2-2"]);
  });
  it("does not turn incomplete or later-round assignment evidence into deck completion", () => {
    expect([...completedDeckCodes([
      { sentence_id: "pending", assignment_id: "a", status: "pending" },
      { sentence_id: "repeat", assignment_id: "b", status: "pass" },
      { sentence_id: "failed", assignment_id: "c", status: "fail" },
      { sentence_id: "missing", assignment_id: "unknown", status: "pass" },
    ], [
      { id: "a", sentence_id: "pending", round_no: 1 },
      { id: "b", sentence_id: "repeat", round_no: 2 },
      { id: "c", sentence_id: "failed", round_no: 1 },
    ])]).toEqual([]);
  });
  it("retains legacy deck pass/fail and does not let an incomplete duplicate erase a completed sentence", () => {
    expect([...completedDeckCodes([
      { sentence_id: "done", assignment_id: null, status: "pass" },
      { sentence_id: "done", assignment_id: "a", status: "pending" },
      { sentence_id: "legacy", assignment_id: null, status: "fail" },
    ], [{ id: "a", sentence_id: "done", round_no: 1 }])]).toEqual(["done", "legacy"]);
  });
});