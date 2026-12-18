import { describe, it, expect, vi, beforeEach } from "vitest";

type Builder = { table: string; ops: unknown[][] };
const log: Builder[] = [];
const has = (b: Builder, op: string) => b.ops.some((o) => o[0] === op);
const resultOf = (b: Builder) => {
  if (b.table === "sentence_approvals" && has(b, "update")) return { data: { assignment_id: "a1" }, error: null };
  if (b.table === "sentence_approvals") return { data: [{ id: "old", status: "held", grade: null, held_at: "t" }], error: null };
  if (b.table === "sentence_progress") return { data: [{ user_id: "u1" }], error: null };
  return { data: null, error: null };
};
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (table: string) => {
      const b: any = { table, ops: [] };
      for (const m of ["select", "update", "insert", "eq", "neq", "is", "order"]) {
        b[m] = (...args: unknown[]) => { b.ops.push([m, ...args]); return b; };
      }
      b.maybeSingle = () => Promise.resolve(resultOf(b));
      b.then = (ok: any, fail: any) => Promise.resolve(resultOf(b)).then(ok, fail);
      log.push(b);
      return b;
    },
  },
}));
vi.mock("@/lib/authState", () => ({ getCurrentUserId: async () => "teacher" }));

import { approveSentenceRequest, holdApprovalRequest } from "@/lib/sentenceApprovals";

describe("승인 저장 (대기 단계 축소 후에도 같은 기록을 남긴다)", () => {
  beforeEach(() => { log.length = 0; });

  it("승인 → 같은 회차 진도 통과 → 학생 알림을 4번의 요청으로 끝낸다", async () => {
    await approveSentenceRequest({ approvalId: "ap1", sentenceId: "s1", grade: "good", memo: "", studentUserId: "u1" });
    expect(log.map((b) => b.table)).toEqual(["sentence_approvals", "sentence_approvals", "sentence_progress", "student_notifications"]);
    const approval = log.find((b) => b.table === "sentence_approvals" && has(b, "update"))!;
    expect(approval.ops[0][1]).toMatchObject({ status: "approved", grade: "good", approved_by: "teacher" });
    const progress = log.find((b) => b.table === "sentence_progress")!;
    expect(progress.ops[0][1]).toMatchObject({ status: "pass", last_grade: "good", redo_requested_at: null });
    expect(progress.ops).toContainEqual(["eq", "assignment_id", "a1"]);
    const note = log.find((b) => b.table === "student_notifications")!;
    expect(note.ops[0][1]).toMatchObject({ user_id: "u1", approval_id: "ap1", grade: "good" });
    expect((note.ops[0][1] as { body: string }).body).toContain("재학습 1회 끝에 통과");
  });

  it("재학습 지정은 통과 기록을 건드리지 않고 재학습 요청만 켠다", async () => {
    await approveSentenceRequest({ approvalId: "ap1", sentenceId: "s1", grade: "redo", memo: "", studentUserId: "u1" });
    const progress = log.find((b) => b.table === "sentence_progress")!;
    const update = progress.ops[0][1] as Record<string, unknown>;
    expect(update.redo_requested_at).toBeTruthy();
    expect(update).not.toHaveProperty("status");
    expect(log.filter((b) => b.table === "student_notifications")).toHaveLength(1);
  });

  it.each(["pre", "analysis", "translation"] as const)("재학습 시작 %s를 승인 기록과 학생 알림에 저장한다", async (step) => {
    await approveSentenceRequest({ approvalId: "ap1", sentenceId: "s1", grade: "redo", studentUserId: "u1", redoStartStep: step });
    const approval = log.find((b) => b.table === "sentence_approvals" && has(b, "update"))!;
    expect(approval.ops[0][1]).toMatchObject({ redo_start_step: step });
    const progress = log.find((b) => b.table === "sentence_progress")!;
    expect(progress.ops).toContainEqual(["eq", "assignment_id", "a1"]);
    expect(progress.ops[0][1]).not.toHaveProperty("status");
    const note = log.find((b) => b.table === "student_notifications")!;
    expect((note.ops[0][1] as { body: string }).body).toContain("재학습 시작:");
  });

  it("보류는 담당 선생님을 기록하고 학생 진도를 임시 통과시킨다", async () => {
    await holdApprovalRequest({ approvalId: "ap1", heldTeacherId: "t2", studentUserId: "u1", sentenceId: "s1", memo: "" });
    expect(log.map((b) => b.table)).toEqual(["sentence_approvals", "sentence_progress", "student_notifications"]);
    expect(log[0].ops[0][1]).toMatchObject({ status: "held", held_teacher_id: "t2", held_by: "teacher" });
    expect(log[1].ops[0][1]).toMatchObject({ status: "pass" });
    expect(log[1].ops).toContainEqual(["eq", "assignment_id", "a1"]);
  });
});
