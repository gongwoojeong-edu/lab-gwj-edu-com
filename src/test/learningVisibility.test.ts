import { describe, expect, it } from "vitest";
import { canViewHeldApproval, canViewLearningStudent, scopeLearningProfiles } from "@/lib/learningVisibility";

describe("학습이력 열람", () => {
  const teacher = { viewerId: "teacher-a", isAdmin: false };
  it("강사는 담당 학생만 열람한다", () => {
    expect(canViewLearningStudent("teacher-a", teacher)).toBe(true);
    expect(canViewLearningStudent("teacher-b", teacher)).toBe(false);
  });
  it("미배정 및 프로필 누락 학생은 강사에게 노출하지 않는다", () => {
    expect(canViewLearningStudent(null, teacher)).toBe(false);
    expect(canViewLearningStudent(undefined, teacher)).toBe(false);
  });
  it("어드민은 다른 담당과 미배정 학생도 모두 본다", () => {
    for (const id of ["teacher-a", "teacher-b", null, undefined]) {
      expect(canViewLearningStudent(id, { viewerId: null, isAdmin: true })).toBe(true);
    }
  });
  it("강사 신원이 없으면 목록을 열지 않는다", () => {
    expect(canViewLearningStudent(null, { viewerId: null, isAdmin: false })).toBe(false);
    expect(canViewLearningStudent("teacher-a", { viewerId: null, isAdmin: false })).toBe(false);
  });
  it("조회에 담당 강사 조건을 적용하고 어드민 조회는 유지한다", () => {
    const conditions: unknown[] = [];
    const query = { or: (condition: string) => { conditions.push(condition); return query; } };
    scopeLearningProfiles(query, teacher);
    expect(conditions).toEqual(["teacher_id.eq.teacher-a,learning_teacher_ids.cs.{teacher-a}"]);
    scopeLearningProfiles(query, { viewerId: null, isAdmin: true });
    expect(conditions).toHaveLength(1);
  });
  it("보류함은 학생의 담당과 무관하게 보류 담당 강사에게 표시한다", () => {
    expect(canViewHeldApproval("teacher-a", teacher)).toBe(true);
    expect(canViewHeldApproval("teacher-b", teacher)).toBe(false);
    expect(canViewHeldApproval(null, teacher)).toBe(false);
    expect(canViewHeldApproval("teacher-a", { viewerId: null, isAdmin: true })).toBe(true);
  });
  it("보류 담당 예외가 일반 승인 대기의 담당 학생 조건을 바꾸지 않는다", () => {
    expect(canViewHeldApproval("teacher-a", teacher)).toBe(true);
    expect(canViewLearningStudent("teacher-b", teacher)).toBe(false);
    expect(canViewLearningStudent(null, teacher)).toBe(false);
  });
  it("오르빗 공동 담당도 열람하되 다른 선생님과 미확정 신원은 제외한다", () => {
    expect(canViewLearningStudent("primary", teacher, ["teacher-a"])).toBe(true);
    expect(canViewLearningStudent(null, teacher, ["teacher-a"])).toBe(true);
    expect(canViewLearningStudent("primary", teacher, ["teacher-b"])).toBe(false);
    expect(canViewLearningStudent(null, { viewerId: null, isAdmin: false }, ["teacher-a"])).toBe(false);
  });
});