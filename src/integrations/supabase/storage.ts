// ============================================================
// storage.ts — Supabase CRUD wrappers for all learning data
// Anonymous-friendly: user_id is null when not logged in.
// ============================================================
import { supabase } from "./client";
import { getCurrentUserId } from "@/lib/authState";

const getUserId = async (): Promise<string | null> => {
  return getCurrentUserId();
};

const requireUserId = async (): Promise<string> => {
  const userId = await getUserId();
  if (!userId) {
    throw new Error("로그인이 확인되지 않아 저장할 수 없습니다. 다시 로그인해 주세요.");
  }
  return userId;
};

// ---------- sentence_progress ----------
export type SentenceProgressStatus = "pending" | "pass" | "fail" | "hold";

export interface SentenceProgressRow {
  sentence_id: string;
  pre_done: boolean;
  analysis_done: boolean;
  translation_done: boolean;
  word_test_done: boolean;
  status: SentenceProgressStatus;
  passed_at: string | null;
  analysis_match_rate: number | null;
  last_activity_at: string | null;
  redo_requested_at?: string | null;
  last_redo_memo?: string | null;
  last_grade?: string | null;
  last_memo?: string | null;
  mem_listen_done?: boolean;
  mem_scramble_done?: boolean;
  mem_cloze_done?: boolean;
  mem_dictation_done?: boolean;
  mem_interpret_done?: boolean;
  mem_translate_done?: boolean;
  mem_speech_done?: boolean;
  mem_record_done?: boolean;
  mem_ko_to_en_done?: boolean;
  mem_en_to_ko_done?: boolean;
  mem_direction?: string | null;
  mem_passed_at?: string | null;
  mem_attempt_count?: number;
  mem_dictation_score?: number | null;
  mem_interpret_score?: number | null;
  mem_translate_score?: number | null;
}


export const fetchSentenceProgress = async (
  sentenceId: string,
  assignmentId?: string | null,
): Promise<SentenceProgressRow | null> => {
  const userId = await getUserId();
  let q = supabase
    .from("sentence_progress")
    .select("*")
    .eq("sentence_id", sentenceId)
    .order("updated_at", { ascending: false })
    .limit(1);
  q = userId ? q.eq("user_id", userId) : q.is("user_id", null);
  // 라운드 모델: assignmentId 가 명시되면 해당 라운드의 행만 대상으로 한다.
  // (다른 회독의 완료 상태가 새 라운드로 새어들지 않도록 격리)
  if (assignmentId === null) q = q.is("assignment_id", null);
  else if (assignmentId) q = q.eq("assignment_id", assignmentId);
  const { data, error } = await q;
  if (error) throw error;
  return ((data?.[0] as SentenceProgressRow) ?? null);
};

export const upsertSentenceProgress = async (
  sentenceId: string,
  patch: Partial<Omit<SentenceProgressRow, "sentence_id">> & {
    touchActivity?: boolean;
    assignmentId?: string | null;
  },
): Promise<void> => {
  const userId = await requireUserId();
  const { touchActivity, assignmentId, ...rest } = patch;

  // 라운드 모델: 같은 (user, sentence) 조합이라도 assignment_id 별로 다른 행이 유지되어야 한다.
  // assignmentId 가 지정되면 해당 라운드 행만 대상으로 잡는다.
  let readQ = supabase
    .from("sentence_progress")
    .select("*")
    .eq("user_id", userId)
    .eq("sentence_id", sentenceId)
    .order("updated_at", { ascending: false })
    .limit(1);
  if (assignmentId === null) readQ = readQ.is("assignment_id", null);
  else if (assignmentId) readQ = readQ.eq("assignment_id", assignmentId);

  const { data: existingRows, error: readErr } = await readQ;
  if (readErr) {
    console.error("[upsertSentenceProgress] read failed", readErr);
    throw readErr;
  }
  const existingRow = (existingRows?.[0] as (SentenceProgressRow & { id?: string }) | undefined) ?? null;

  const isProgressPatch =
    touchActivity ||
    "pre_done" in rest ||
    "analysis_done" in rest ||
    "translation_done" in rest ||
    "word_test_done" in rest ||
    "analysis_match_rate" in rest ||
    "status" in rest ||
    "mem_listen_done" in rest ||
    "mem_scramble_done" in rest ||
    "mem_cloze_done" in rest ||
    "mem_dictation_done" in rest ||
    "mem_interpret_done" in rest ||
    "mem_translate_done" in rest ||
    "mem_speech_done" in rest ||
    "mem_record_done" in rest ||
    "mem_ko_to_en_done" in rest ||
    "mem_en_to_ko_done" in rest ||
    "mem_passed_at" in rest ||
    "mem_attempt_count" in rest ||
    "mem_dictation_score" in rest ||
    "mem_interpret_score" in rest ||
    "mem_translate_score" in rest;

  if (existingRow?.id) {
    const update: Record<string, unknown> = { ...rest };
    if (isProgressPatch) update.last_activity_at = new Date().toISOString();
    const { data: updated, error } = await supabase
      .from("sentence_progress")
      .update(update as never)
      .eq("id", existingRow.id)
      .select("id");
    if (error) {
      console.error("[upsertSentenceProgress] update failed", error, { id: existingRow.id, patch });
      throw error;
    }
    if (updated && updated.length > 0) return;
    console.warn("[upsertSentenceProgress] update touched 0 rows, falling back to insert");
  }

  const insertRow: Record<string, unknown> = {
    user_id: userId,
    sentence_id: sentenceId,
    pre_done: false,
    analysis_done: false,
    translation_done: false,
    word_test_done: false,
    status: "pending",
    passed_at: null,
    analysis_match_rate: null,
    mem_listen_done: false,
    mem_scramble_done: false,
    mem_cloze_done: false,
    mem_dictation_done: false,
    mem_interpret_done: false,
    mem_translate_done: false,
    mem_speech_done: false,
    mem_record_done: false,
    mem_ko_to_en_done: false,
    mem_en_to_ko_done: false,
    mem_direction: null,
    mem_passed_at: null,
    mem_attempt_count: 0,
    mem_dictation_score: null,
    mem_interpret_score: null,
    mem_translate_score: null,
    ...(assignmentId ? { assignment_id: assignmentId } : {}),
    ...rest,
  };
  if (isProgressPatch) insertRow.last_activity_at = new Date().toISOString();
  const { error } = await supabase.from("sentence_progress").insert(insertRow as never);
  if (error) {
    console.error("[upsertSentenceProgress] insert failed", error, insertRow);
    throw error;
  }
};

// ---------- sentence_attempt_logs ----------
export type AttemptSource = "regular" | "review" | "assignment" | "test";

export interface AttemptLogInput {
  sentence_id: string;
  attempt_no: number;
  analysis_match_rate: number;
  analysis_passed: boolean;
  word_test_score: number;
  word_test_passed: boolean;
  owner_diff: unknown;
  translation_text?: string | null;
  started_at?: string | null;
  completed_at?: string | null;
  attempt_source?: AttemptSource;
}

export interface AttemptLogRow {
  id: string;
  user_id: string;
  sentence_id: string;
  attempt_no: number;
  analysis_match_rate: number;
  analysis_passed: boolean;
  word_test_score: number;
  word_test_passed: boolean;
  owner_diff: unknown;
  translation_text: string | null;
  started_at: string | null;
  completed_at: string;
  created_at: string;
}

export const insertAttemptLog = async (input: AttemptLogInput): Promise<void> => {
  const userId = await requireUserId();
  const payload = {
    user_id: userId,
    sentence_id: input.sentence_id,
    attempt_no: input.attempt_no,
    analysis_match_rate: input.analysis_match_rate,
    analysis_passed: input.analysis_passed,
    word_test_score: input.word_test_score,
    word_test_passed: input.word_test_passed,
    owner_diff: (input.owner_diff ?? []) as never,
    translation_text: input.translation_text ?? null,
    started_at: input.started_at ?? null,
    completed_at: input.completed_at ?? new Date().toISOString(),
    attempt_source: input.attempt_source ?? "regular",
  };
  const { error } = await supabase.from("sentence_attempt_logs").insert(payload);
  if (error) throw error;
};

export const fetchAttemptLogs = async (sentenceId: string, userId?: string): Promise<AttemptLogRow[]> => {
  const uid = userId ?? (await getUserId());
  if (!uid) return [];
  const { data } = await supabase
    .from("sentence_attempt_logs")
    .select("*")
    .eq("sentence_id", sentenceId)
    .eq("user_id", uid)
    .order("completed_at", { ascending: false });
  return (data as AttemptLogRow[]) ?? [];
};

export const fetchAttemptCount = async (sentenceId: string): Promise<number> => {
  const userId = await getUserId();
  if (!userId) return 0;
  const { count } = await supabase
    .from("sentence_attempt_logs")
    .select("id", { count: "exact", head: true })
    .eq("sentence_id", sentenceId)
    .eq("user_id", userId);
  return count ?? 0;
};

// ---------- owner_progress ----------
export interface OwnerProgressRow {
  sentence_id: string;
  owner_id: string;
  progress: unknown;
  custom_answer: unknown;
  completed: boolean;
}

export const fetchOwnerProgressForSentence = async (
  sentenceId: string,
  userIdOverride?: string,
): Promise<OwnerProgressRow[]> => {
  const userId = userIdOverride ?? (await getUserId());
  let q = supabase.from("owner_progress").select("*").eq("sentence_id", sentenceId);
  q = userId ? q.eq("user_id", userId) : q.is("user_id", null);
  // A failed read must not look like "nothing saved": callers show a retry banner instead of an empty analysis.
  const { data, error } = await q;
  if (error) throw error;
  return (data as OwnerProgressRow[]) ?? [];
};

export const upsertOwnerProgress = async (row: OwnerProgressRow): Promise<void> => {
  const userId = await requireUserId();
  const payload = { user_id: userId, ...row } as never;
  const { error } = await supabase.from("owner_progress").upsert(payload, { onConflict: "user_id,sentence_id,owner_id" });
  if (error) throw error;
};

export const deleteOwnerProgress = async (sentenceId: string, ownerId: string): Promise<void> => {
  const userId = await getUserId();
  let q = supabase.from("owner_progress").delete().eq("sentence_id", sentenceId).eq("owner_id", ownerId);
  q = userId ? q.eq("user_id", userId) : q.is("user_id", null);
  const { error } = await q;
  if (error) throw error;
};

// ---------- sentence_translations ----------
export const fetchTranslation = async (sentenceId: string): Promise<string | null> => {
  const userId = await getUserId();
  let q = supabase
    .from("sentence_translations")
    .select("text")
    .eq("sentence_id", sentenceId)
    .order("submitted_at", { ascending: false })
    .limit(1);
  q = userId ? q.eq("user_id", userId) : q.is("user_id", null);
  const { data } = await q.maybeSingle();
  return (data?.text as string) ?? null;
};

export const upsertTranslation = async (sentenceId: string, text: string): Promise<void> => {
  const userId = await getUserId();
  const { error } = await supabase.from("sentence_translations").upsert(
    { user_id: userId, sentence_id: sentenceId, text, submitted_at: new Date().toISOString() },
    { onConflict: "user_id,sentence_id" },
  );
  if (error) throw error;
};

/** 선생님/관리자가 특정 학생의 한글해석을 직접 수정할 때 사용 */
export const upsertTranslationFor = async (
  userId: string,
  sentenceId: string,
  text: string,
): Promise<void> => {
  const { error } = await supabase.from("sentence_translations").upsert(
    { user_id: userId, sentence_id: sentenceId, text, submitted_at: new Date().toISOString() },
    { onConflict: "user_id,sentence_id" },
  );
  if (error) throw error;
};

// ---------- word_test_results ----------
export interface WordTestItem {
  word: string;
  expected: string;
  given: string;
  correct: boolean;
}

export interface WrongWord {
  word: string;
  expected: string;
  given: string;
}

export const insertWordTestResult = async (
  sentenceId: string,
  items: WordTestItem[],
  score: number,
  passed: boolean,
  extras?: {
    mode?: "spell" | "meaning" | "mixed";
    attempt_no?: number;
    wrong_words?: WrongWord[];
    remediation_done?: boolean;
  },
): Promise<void> => {
  const userId = await getUserId();
  const payload = {
    user_id: userId,
    sentence_id: sentenceId,
    items: items as unknown as object,
    score,
    passed,
    mode: extras?.mode ?? "mixed",
    attempt_no: extras?.attempt_no ?? 1,
    wrong_words: (extras?.wrong_words ?? []) as unknown as object,
    remediation_done: extras?.remediation_done ?? false,
  } as never;
  await supabase.from("word_test_results").insert(payload);
};

export const fetchLatestWordTest = async (sentenceId: string) => {
  const userId = await getUserId();
  let q = supabase.from("word_test_results").select("*").eq("sentence_id", sentenceId);
  q = userId ? q.eq("user_id", userId) : q.is("user_id", null);
  const { data } = await q.order("taken_at", { ascending: false }).limit(1).maybeSingle();
  return data;
};

export const fetchWordTestAttemptCount = async (sentenceId: string): Promise<number> => {
  const userId = await getUserId();
  let q = supabase
    .from("word_test_results")
    .select("id", { count: "exact", head: true })
    .eq("sentence_id", sentenceId);
  q = userId ? q.eq("user_id", userId) : q.is("user_id", null);
  const { count } = await q;
  return count ?? 0;
};

/** Returns the set of word-test modes that have at least one PASS for this sentence/user. */
export const fetchPassedWordTestModes = async (sentenceId: string): Promise<string[]> => {
  const userId = await getUserId();
  let q = supabase
    .from("word_test_results")
    .select("mode,passed")
    .eq("sentence_id", sentenceId)
    .eq("passed", true);
  q = userId ? q.eq("user_id", userId) : q.is("user_id", null);
  const { data } = await q;
  return Array.from(new Set((data ?? []).map((r) => r.mode as string)));
};

export const markLatestRemediationDone = async (sentenceId: string): Promise<void> => {
  const userId = await getUserId();
  let q = supabase.from("word_test_results").select("id").eq("sentence_id", sentenceId);
  q = userId ? q.eq("user_id", userId) : q.is("user_id", null);
  const { data } = await q.order("taken_at", { ascending: false }).limit(1).maybeSingle();
  if (data?.id) {
    await supabase.from("word_test_results").update({ remediation_done: true }).eq("id", data.id);
  }
};

// ---------- badge_offsets ----------
export const fetchBadgeOffsets = async (
  sentenceId: string,
  userIdOverride?: string,
): Promise<Record<string, number>> => {
  const userId = userIdOverride ?? (await getUserId());
  let q = supabase.from("badge_offsets").select("owner_id, dx").eq("sentence_id", sentenceId);
  q = userId ? q.eq("user_id", userId) : q.is("user_id", null);
  const { data } = await q;
  const map: Record<string, number> = {};
  (data ?? []).forEach((r: { owner_id: string; dx: number }) => {
    map[r.owner_id] = r.dx;
  });
  return map;
};

export const upsertBadgeOffset = async (sentenceId: string, ownerId: string, dx: number): Promise<void> => {
  const userId = await getUserId();
  await supabase.from("badge_offsets").upsert(
    { user_id: userId, sentence_id: sentenceId, owner_id: ownerId, dx },
    { onConflict: "user_id,sentence_id,owner_id" },
  );
};

// ---------- modifier_relations ----------
export interface RelationRow {
  source_owner_id: string;
  target_owner_id: string;
}

export const fetchModifierRelations = async (
  sentenceId: string,
  userIdOverride?: string,
): Promise<RelationRow[]> => {
  const userId = userIdOverride ?? (await getUserId());
  let q = supabase.from("modifier_relations").select("source_owner_id, target_owner_id").eq("sentence_id", sentenceId);
  q = userId ? q.eq("user_id", userId) : q.is("user_id", null);
  const { data } = await q;
  return (data as RelationRow[]) ?? [];
};

export const upsertModifierRelation = async (sentenceId: string, rel: RelationRow): Promise<void> => {
  const userId = await getUserId();
  await supabase.from("modifier_relations").upsert(
    { user_id: userId, sentence_id: sentenceId, ...rel },
    { onConflict: "user_id,sentence_id,source_owner_id" },
  );
};

export const deleteModifierRelation = async (sentenceId: string, source: string): Promise<void> => {
  const userId = await getUserId();
  let q = supabase.from("modifier_relations").delete().eq("sentence_id", sentenceId).eq("source_owner_id", source);
  q = userId ? q.eq("user_id", userId) : q.is("user_id", null);
  await q;
};

// ---------- referent_relations ----------
export const fetchReferentRelations = async (
  sentenceId: string,
  userIdOverride?: string,
): Promise<RelationRow[]> => {
  const userId = userIdOverride ?? (await getUserId());
  let q = supabase.from("referent_relations").select("source_owner_id, target_owner_id").eq("sentence_id", sentenceId);
  q = userId ? q.eq("user_id", userId) : q.is("user_id", null);
  const { data } = await q;
  return (data as RelationRow[]) ?? [];
};

export const upsertReferentRelation = async (sentenceId: string, rel: RelationRow): Promise<void> => {
  const userId = await getUserId();
  await supabase.from("referent_relations").upsert(
    { user_id: userId, sentence_id: sentenceId, ...rel },
    { onConflict: "user_id,sentence_id,source_owner_id" },
  );
};

export const deleteReferentRelation = async (sentenceId: string, source: string): Promise<void> => {
  const userId = await getUserId();
  let q = supabase.from("referent_relations").delete().eq("sentence_id", sentenceId).eq("source_owner_id", source);
  q = userId ? q.eq("user_id", userId) : q.is("user_id", null);
  await q;
};

// ---------- idioms ----------
export interface IdiomRow {
  sentence_id: string;
  indices: number[];
  surface: string;
  meaning: string;
  created_at?: string;
}

export const fetchIdiomsAll = async (userIdOverride?: string): Promise<IdiomRow[]> => {
  const userId = userIdOverride ?? (await getUserId());
  let q = supabase.from("idioms").select("*");
  q = userId ? q.eq("user_id", userId) : q.is("user_id", null);
  const { data } = await q.order("created_at", { ascending: true });
  return (data as IdiomRow[]) ?? [];
};

export const upsertIdiomRow = async (row: IdiomRow): Promise<void> => {
  const userId = await getUserId();
  await supabase.from("idioms").upsert(
    { user_id: userId, ...row },
    { onConflict: "user_id,sentence_id,indices" },
  );
};

export const deleteIdiomRow = async (sentenceId: string, indices: number[]): Promise<void> => {
  const userId = await getUserId();
  let q = supabase.from("idioms").delete().eq("sentence_id", sentenceId).eq("indices", indices);
  q = userId ? q.eq("user_id", userId) : q.is("user_id", null);
  await q;
};
