import { describe, expect, it } from "vitest";
import { orbitLearningTeachers } from "../../supabase/functions/sync-orbit-english/learningTeachers";
describe("Orbit English teaching membership", () => {
  const active = new Map([["primary", "p"], ["co", "c"], ["assistant", "a"]]);
  it("keeps co and assistant teachers from subject and active class assignments without replacing the primary", () => {
    expect(orbitLearningTeachers("student", [
      { student_id: "student", teacher_id: "primary", subject: "영어" },
      { student_id: "student", teacher_id: "co", subject: "영어" },
    ], [{ student_id: "student", active: true, classes: { subject: "영어", teacher_id: "co", teacher_ids: ["co", "assistant"] } }], active)).toEqual(["a", "c", "p"]);
  });
  it("does not grant access through inactive staff, another subject/student or inactive enrollment", () => {
    expect(orbitLearningTeachers("student", [
      { student_id: "student", teacher_id: "inactive", subject: "영어" },
      { student_id: "other", teacher_id: "co", subject: "영어" },
      { student_id: "student", teacher_id: "primary", subject: "수학" },
    ], [{ student_id: "student", active: false, classes: { subject: "영어", teacher_ids: ["assistant"] } }], active)).toEqual([]);
  });
});