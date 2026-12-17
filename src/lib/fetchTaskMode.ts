// ============================================================
// fetchTaskModeForSentence — DB에서 task_mode resolve 입력 수집
// ============================================================
import { supabase } from "@/integrations/supabase/client";
import { getCurrentUserId } from "@/lib/authState";
import {
  DEFAULT_TASK_MODE,
  resolveTaskMode,
  type TaskMode,
  type TaskModeAssignmentRow,
} from "@/lib/taskMode";

export interface SentenceTaskContext {
  taskMode: TaskMode;
  unitId: string | null;
  unitDefault: TaskMode;
  passageTaskMode: TaskMode | null;
}

export async function fetchTaskModeForSentence(
  sentenceId: string,
): Promise<SentenceTaskContext> {
  const userId = await getCurrentUserId();

  const { data: passageRow } = await supabase
    .from("textbook_passages")
    .select("unit_id, task_mode, mem_status")
    .eq("code", sentenceId)
    .maybeSingle();

  const rec = passageRow as {
    unit_id: string;
    task_mode: TaskMode | null;
    mem_status: string | null;
  } | null;
  const unitId = rec?.unit_id ?? null;
  const passageTaskMode = rec?.task_mode ?? null;
  // 암기 데이터가 준비(ready)되지 않은 지문은 문장암기 단계를 노출하지 않는다.
  const memReady = rec?.mem_status === "ready";

  // 유닛 기본값·학생 지정·과제 지정은 서로 의존하지 않으므로 함께 읽는다.
  const unitRequest = unitId
    ? supabase.from("textbook_units").select("default_task_mode").eq("id", unitId).maybeSingle()
    : Promise.resolve({ data: null });
  const overrideRequest = userId
    ? supabase
        .from("student_passage_overrides")
        .select("task_mode")
        .eq("user_id", userId)
        .eq("sentence_id", sentenceId)
        .maybeSingle()
    : Promise.resolve({ data: null });
  let assignQuery = supabase
    .from("assignments")
    .select("sentence_id, unit_id, task_mode, due_at");
  assignQuery = userId
    ? assignQuery.or(`student_id.eq.${userId},student_id.is.null`)
    : assignQuery.is("student_id", null);

  const [unitResult, overrideResult, assignResult] = await Promise.all([
    unitRequest,
    overrideRequest,
    assignQuery,
  ]);
  const unitDefault =
    ((unitResult.data as { default_task_mode?: TaskMode } | null)?.default_task_mode) ??
    DEFAULT_TASK_MODE;
  const studentOverride =
    ((overrideResult.data as { task_mode: TaskMode | null } | null)?.task_mode) ?? null;
  const assignRows = assignResult.data;
  const assignments = ((assignRows ?? []) as TaskModeAssignmentRow[]).filter(
    (a) =>
      a.task_mode &&
      (a.sentence_id === sentenceId ||
        (unitId && a.unit_id === unitId && !a.sentence_id)),
  );

  const resolved = resolveTaskMode({
    unitDefault,
    passageTaskMode,
    studentOverride,
    assignments,
    sentenceId,
    unitId,
  });
  const taskMode: TaskMode = memReady ? resolved : "analysis_only";

  return { taskMode, unitId, unitDefault, passageTaskMode };
}

export async function fetchTaskModesForSentences(
  sentenceIds: string[],
): Promise<Record<string, TaskMode>> {
  const out: Record<string, TaskMode> = {};
  await Promise.all(
    sentenceIds.map(async (id) => {
      const ctx = await fetchTaskModeForSentence(id);
      out[id] = ctx.taskMode;
    }),
  );
  return out;
}
