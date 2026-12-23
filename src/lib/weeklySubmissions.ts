import { countLearningSentences, type LearningSubmission } from "./learningSentenceCounts";
import { canViewLearningStudent } from "./learningVisibility";

const DAY = 86_400_000;
const KST = 9 * 3_600_000;
export const koreanDate = (date = new Date()) => new Date(date.getTime() + KST).toISOString().slice(0, 10);

/** Monday to Sunday, independent of the browser's timezone. */
export function submissionWeek(date: string) {
  const day = new Date(`${date}T00:00:00Z`);
  const monday = new Date(day.getTime() - ((day.getUTCDay() + 6) % 7) * DAY);
  const next = new Date(monday.getTime() + 7 * DAY);
  const startDate = monday.toISOString().slice(0, 10);
  return {
    startDate,
    endDate: new Date(next.getTime() - DAY).toISOString().slice(0, 10),
    start: new Date(monday.getTime() - KST).toISOString(),
    end: new Date(next.getTime() - KST).toISOString(),
  };
}
export function shiftSubmissionWeek(date: string, offset: number) {
  return new Date(new Date(`${date}T00:00:00Z`).getTime() + offset * 7 * DAY).toISOString().slice(0, 10);
}
export interface WeeklySubmission extends LearningSubmission {
  assignment_id: string | null;
  submitted_at: string;
  translation_text?: string | null;
  status?: string;
}
export interface WeeklyStudent {
  user_id: string;
  display_name: string | null;
  student_no: string;
  teacher_id: string | null;
  learning_teacher_ids?: string[];
  orbit_enrollment_active: boolean;
}
export function visibleWeeklyStudents(students: WeeklyStudent[], viewerId: string | null, isAdmin: boolean) {
  if (!isAdmin && !viewerId) return [];
  return students.filter(s => s.orbit_enrollment_active && canViewLearningStudent(s.teacher_id, { viewerId, isAdmin }, s.learning_teacher_ids));
}
const submissionKey = (row: WeeklySubmission) => JSON.stringify([row.user_id, row.sentence_id, row.attempt_no, row.assignment_id]);

/** Approval rows supply missing submissions, never a second count for the same round. */
export function mergeWeeklySubmissions(attempts: WeeklySubmission[], approvals: WeeklySubmission[]) {
  const rows = new Map<string, WeeklySubmission>();
  for (const row of [...attempts, ...approvals]) {
    if (/__remediation_\d+$/.test(row.sentence_id)) continue;
    const key = submissionKey(row);
    const previous = rows.get(key);
    rows.set(key, previous ? {
      ...previous,
      status: row.status ?? previous.status,
      translation_text: row.translation_text ?? previous.translation_text,
      submitted_at: previous.submitted_at > row.submitted_at ? previous.submitted_at : row.submitted_at,
    } : row);
  }
  return [...rows.values()].sort((a, b) => b.submitted_at.localeCompare(a.submitted_at));
}
export function summarizeWeeklySubmissions(rows: WeeklySubmission[]) {
  const counts = countLearningSentences(rows);
  return Object.entries(counts).map(([userId, count]) => {
    const submissions = rows.filter(r => r.user_id === userId);
    return {
      userId, ...count, total: submissions.length,
      activeDays: new Set(submissions.map(r => koreanDate(new Date(r.submitted_at)))).size,
      pending: submissions.filter(r => r.status === "pending").length,
      held: submissions.filter(r => r.status === "held").length,
      approved: submissions.filter(r => r.status === "approved").length,
      lastSubmittedAt: submissions[0]?.submitted_at ?? "",
      submissions,
    };
  }).sort((a, b) => b.total - a.total || a.userId.localeCompare(b.userId));
}
