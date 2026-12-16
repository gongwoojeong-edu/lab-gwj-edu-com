export interface LearningViewer {
  viewerId: string | null;
  isAdmin: boolean;
}

/** Missing profiles and unassigned learners are never a teacher's learners. */
export function canViewLearningStudent(teacherId: string | null | undefined, viewer: LearningViewer) {
  return viewer.isAdmin || (!!viewer.viewerId && teacherId === viewer.viewerId);
}

/** Held coaching follows its assignee even when another teacher owns the student. */
export function canViewHeldApproval(heldTeacherId: string | null | undefined, viewer: LearningViewer) {
  return viewer.isAdmin || (!!viewer.viewerId && heldTeacherId === viewer.viewerId);
}

export function scopeLearningProfiles<T>(query: T, viewer: LearningViewer): T {
  if (viewer.isAdmin) return query;
  const filter = query as unknown as { eq: (column: string, value: string) => T };
  return filter.eq("teacher_id", viewer.viewerId ?? "00000000-0000-0000-0000-000000000000");
}