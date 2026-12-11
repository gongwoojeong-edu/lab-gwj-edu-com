export function isTimeToTopStudent(loginId: string | null): boolean {
  return /^gwjs\d{3}$/.test(String(loginId ?? "").trim().toLowerCase());
}

export function isSupportedStudentLogin(loginId: string | null): boolean {
  const normalized = String(loginId ?? "").trim().toLowerCase();
  return /^gwjt?\d{3,4}$/.test(normalized) || isTimeToTopStudent(normalized);
}

/** TimeToTop and teacher-test learner records do not require an English class enrollment.
 * This only controls learner synchronization, never teacher/admin privileges.
 */
export function isEnglishSyncEligible(
  student: { id: string; hakbun: string | null; subjects: string[] | null },
  englishIds: Set<string>,
): boolean {
  const loginId = String(student.hakbun ?? "").trim().toLowerCase();
  if (isTimeToTopStudent(loginId)) return true;
  if (/^gwjt\d{3}$/.test(loginId)) return true;
  return (student.subjects ?? []).includes("영어") || englishIds.has(student.id);
}

/** Classless TimeToTop learners use the trusted synced English staff directory. */
export function timeToTopTeacherLogin(loginId: string | null): string | null {
  return isTimeToTopStudent(loginId) ? "gwjt900" : null;
}

export function studentClassFields(loginId: string, englishClass: {
  class_id: string; class_name: string; filter_label: string;
  days?: string[] | null; times?: Record<string, string> | null;
} | null) {
  const cls = isTimeToTopStudent(loginId) ? null : englishClass;
  return {
    orbit_class_id: cls?.class_id ?? null,
    orbit_class_name: cls?.class_name ?? cls?.filter_label ?? null,
    orbit_class_days: cls?.days?.length ? cls.days : null,
    orbit_class_schedule: cls?.times && Object.keys(cls.times).length ? cls.times : null,
  };
}

/** Explicitly requested mock-teaching staff; do not exempt unrelated staff. */
export function isMockTeachingStaff(loginId: string | null): boolean {
  const normalized = String(loginId ?? "").trim().toLowerCase();
  return normalized === "gwjt011" || normalized === "gwjt012";
}

export function isStaffSyncEligible(staff: { employee_no: string | null; subjects: string[] | null }): boolean {
  // Explicit English assignment supplied by the operator; caller fetches active staff only.
  const timeToTopTeacher = String(staff.employee_no ?? "").trim().toLowerCase() === "gwjt900";
  return (staff.subjects ?? []).includes("영어") || isMockTeachingStaff(staff.employee_no) || timeToTopTeacher;
}