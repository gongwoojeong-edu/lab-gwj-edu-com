export interface OrbitSubjectTeacher {
  student_id: string;
  teacher_id: string;
  subject: string;
}
export interface OrbitLearningEnrollment {
  student_id: string;
  active: boolean;
  classes: { subject: string; teacher_id?: string | null; teacher_ids?: string[] | null } | null;
}

/** Only trusted active staff mappings grant access; neither co nor assistant becomes admin. */
export function orbitLearningTeachers(
  studentId: string,
  subjects: OrbitSubjectTeacher[],
  enrollments: OrbitLearningEnrollment[],
  activeStaff: Map<string, string>,
): string[] {
  const staffIds = subjects.filter((s) => s.student_id === studentId && s.subject === "영어").map((s) => s.teacher_id);
  for (const enrollment of enrollments) {
    if (enrollment.student_id !== studentId || !enrollment.active || enrollment.classes?.subject !== "영어") continue;
    if (enrollment.classes.teacher_id) staffIds.push(enrollment.classes.teacher_id);
    staffIds.push(...(enrollment.classes.teacher_ids ?? []));
  }
  return [...new Set(staffIds.flatMap((id) => activeStaff.has(id) ? [activeStaff.get(id)!] : []))].sort();
}