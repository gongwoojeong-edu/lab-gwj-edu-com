import { describe, it, expect } from "vitest";
import { koreanDate, submissionWeek, shiftSubmissionWeek, visibleWeeklyStudents, mergeWeeklySubmissions, summarizeWeeklySubmissions, type WeeklySubmission, type WeeklyStudent } from "@/lib/weeklySubmissions";
const row = (overrides: Partial<WeeklySubmission> = {}): WeeklySubmission => ({ user_id: "a", sentence_id: "s1", attempt_no: 1, assignment_id: null, submitted_at: "2026-12-07T00:00:00Z", ...overrides });
const student = (overrides: Partial<WeeklyStudent> = {}): WeeklyStudent => ({ user_id: "a", display_name: "학생", student_no: "gwjs001", teacher_id: "teacher", orbit_enrollment_active: true, ...overrides });
describe("강사용 주간 제출 요약", () => {
  it("한국 시간 월요일부터 다음 월요일 직전까지 묶는다", () => {
    expect(submissionWeek("2026-12-12")).toEqual({ startDate: "2026-12-07", endDate: "2026-12-13", start: "2026-12-06T15:00:00.000Z", end: "2026-12-13T15:00:00.000Z" });
    expect(koreanDate(new Date("2026-12-06T15:00:00Z"))).toBe("2026-12-07");
    expect(submissionWeek(koreanDate(new Date("2026-12-06T14:59:59Z"))).startDate).toBe("2026-11-30");
  });
  it("연도 경계를 넘어서 이전 주로 이동한다", () => {
    expect(shiftSubmissionWeek("2027-01-04", -1)).toBe("2026-12-28");
  });
  it("학습 로그와 같은 회차 승인 요청은 한 번만 센다", () => {
    const merged = mergeWeeklySubmissions([row({ translation_text: "나는 간다." })], [row({ status: "approved" })]);
    expect(merged).toHaveLength(1);
    expect(merged[0]).toMatchObject({ status: "approved", translation_text: "나는 간다." });
  });
  it("로그 없는 해석 제출도 포함하고 새 학습·재학습 문장 수는 중복 제외한다", () => {
    const merged = mergeWeeklySubmissions([row(), row({ attempt_no: 2 }), row({ attempt_no: 3 })], [row({ sentence_id: "s2", status: "pending" })]);
    expect(summarizeWeeklySubmissions(merged)[0]).toMatchObject({ total: 4, fresh: 2, relearn: 1, pending: 1, activeDays: 1 });
  });
  it("같은 문장을 다른 과제 회차에서 제출하면 별도 제출로 보존한다", () => {
    expect(mergeWeeklySubmissions([row(), row({ assignment_id: "round2" })], [])).toHaveLength(2);
  });
  it("오답복습용 가상 문장을 제출 수에서 제외한다", () => {
    expect(mergeWeeklySubmissions([row({ sentence_id: "s1__remediation_2" })], [])).toEqual([]);
  });
  it("강사는 담당 학생만 보며 미배정·퇴원생은 제외한다", () => {
    const students = [student(), student({ user_id: "b", teacher_id: null }), student({ user_id: "c", teacher_id: "other" }), student({ user_id: "d", orbit_enrollment_active: false })];
    expect(visibleWeeklyStudents(students, "teacher", false).map(s => s.user_id)).toEqual(["a"]);
    expect(visibleWeeklyStudents(students, "teacher", true).map(s => s.user_id)).toEqual(["a", "b", "c"]);
    expect(visibleWeeklyStudents(students, null, false)).toEqual([]);
  });
  it("학습일 수는 한국 날짜로 센다", () => {
    expect(summarizeWeeklySubmissions(mergeWeeklySubmissions([row({ submitted_at: "2026-12-07T14:59:00Z" }), row({ sentence_id: "s2", submitted_at: "2026-12-07T15:01:00Z" })], []))[0].activeDays).toBe(2);
  });
  it("오르빗 공동 담당의 주간 기록을 포함하고 퇴원·다른 담당 기록은 제외한다", () => {
    const students = [
      student({ user_id: "co", teacher_id: "primary", learning_teacher_ids: ["teacher"] }),
      student({ user_id: "withdrawn", teacher_id: "primary", learning_teacher_ids: ["teacher"], orbit_enrollment_active: false }),
      student({ user_id: "other", teacher_id: "primary", learning_teacher_ids: ["other"] }),
    ];
    expect(visibleWeeklyStudents(students, "teacher", false).map(s => s.user_id)).toEqual(["co"]);
  });
});
