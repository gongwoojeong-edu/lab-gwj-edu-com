import { describe, expect, it } from "vitest";
import { isEnglishSyncEligible, isMockTeachingStaff, isStaffSyncEligible, isSupportedStudentLogin, isTimeToTopStudent, studentClassFields, timeToTopTeacherLogin } from "../../supabase/functions/sync-orbit-english/eligibilityPolicy";

describe("Orbit teacher-test learner enrollment", () => {
  it.each(["gwjs001", "gwjs002", "gwjs003", "gwjs004", "gwjs005"])("accepts %s without classes or subjects in import and cleanup eligibility", (hakbun) => {
    expect(isSupportedStudentLogin(hakbun)).toBe(true);
    expect(isEnglishSyncEligible({ id: hakbun, hakbun, subjects: null }, new Set())).toBe(true);
  });
  it.each(["gwjs01", "gwjs0001", "gwjsabc"])("rejects invalid TimeToTop number %s", (hakbun) => {
    expect(isSupportedStudentLogin(hakbun)).toBe(false);
    expect(isTimeToTopStudent(hakbun)).toBe(false);
  });
  it("assigns TimeToTop learners to gwjt900 without granting staff eligibility", () => {
    expect(timeToTopTeacherLogin("gwjs001")).toBe("gwjt900");
    expect(timeToTopTeacherLogin("gwj0001")).toBeNull();
    expect(isStaffSyncEligible({ employee_no: "gwjs001", subjects: [] })).toBe(false);
  });
  it("imports explicitly designated gwjt900 from active staff even without subject metadata", () => {
    expect(isStaffSyncEligible({ employee_no: "gwjt900", subjects: [] })).toBe(true);
    expect(isStaffSyncEligible({ employee_no: "gwjt901", subjects: [] })).toBe(false);
    expect(isMockTeachingStaff("gwjt900")).toBe(false);
  });
  it("leaves all TimeToTop class and timetable fields empty even with a source class", () => {
    expect(studentClassFields("gwjs005", { class_id: "class", class_name: "반", filter_label: "반", days: ["MON"], times: { MON: "14:00" } })).toEqual({
      orbit_class_id: null, orbit_class_name: null, orbit_class_days: null, orbit_class_schedule: null,
    });
  });
  it.each(["gwjt011", "gwjt012"])("imports active staff %s without English subjects and enables mock learning", (employee_no) => {
    expect(isStaffSyncEligible({ employee_no, subjects: [] })).toBe(true);
    expect(isMockTeachingStaff(employee_no)).toBe(true);
  });
  it("does not exempt unrelated non-English staff", () => {
    expect(isStaffSyncEligible({ employee_no: "gwjt013", subjects: [] })).toBe(false);
    expect(isMockTeachingStaff("gwjt013")).toBe(false);
  });
  it.each(["gwjt011", "gwjt012"])("syncs %s without English subjects or classes", (hakbun) => {
    expect(isEnglishSyncEligible({ id: "test", hakbun, subjects: [] }, new Set())).toBe(true);
  });
  it("keeps ordinary students outside English excluded", () => {
    expect(isEnglishSyncEligible({ id: "student", hakbun: "gwj0011", subjects: [] }, new Set())).toBe(false);
  });
  it("keeps English class membership eligible for ordinary students", () => {
    expect(isEnglishSyncEligible({ id: "student", hakbun: "gwj0011", subjects: [] }, new Set(["student"]))).toBe(true);
  });
});