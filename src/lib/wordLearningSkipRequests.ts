import { supabase } from "@/integrations/supabase/client";
import { getCurrentUserId } from "@/lib/authState";
import { fetchAllPages } from "@/lib/paginatedQuery";

export type WordLearningSkipStatus = "pending" | "approved" | "rejected";
export type WordLearningSkipStage = "speak" | "meaning";
export type WordLearningSkipScope = "single" | "remaining";

export interface WordLearningSkipRequest {
  id: string;
  user_id: string;
  sentence_id: string;
  activity_id: string;
  word: string;
  word_set: string[];
  stage: WordLearningSkipStage;
  scope: WordLearningSkipScope;
  status: WordLearningSkipStatus;
  requested_at: string;
  reviewed_at: string | null;
  reviewed_by: string | null;
  review_note: string | null;
}

export interface WordLearningSkipTarget {
  sentenceId: string;
  activityId: string;
  word: string;
  wordSet: string[];
  stage: WordLearningSkipStage;
  scope: WordLearningSkipScope;
}

const SELECT = "id, user_id, sentence_id, activity_id, word, word_set, stage, scope, status, requested_at, reviewed_at, reviewed_by, review_note";

export const wordLearningSkipStageLabel = (stage: WordLearningSkipStage): string =>
  stage === "speak" ? "발화" : "의미인출";

export const wordLearningSkipTargetLabel = (
  request: Pick<WordLearningSkipRequest, "word" | "word_set" | "stage" | "scope">,
): string =>
  request.scope === "remaining"
    ? `${request.word}부터 남은 발화 전체 (${request.word_set.length}개)`
    : `${request.word} · ${wordLearningSkipStageLabel(request.stage)}`;

export async function fetchMyWordLearningSkipRequest(
  target: WordLearningSkipTarget,
): Promise<WordLearningSkipRequest | null> {
  const userId = await getCurrentUserId();
  if (!userId) throw new Error("로그인 정보를 확인해 주세요.");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);
  try {
    const { data, error } = await supabase
      .from("word_learning_skip_requests")
      .select(SELECT)
      .eq("user_id", userId)
      .eq("sentence_id", target.sentenceId)
      .eq("activity_id", target.activityId)
      .eq("word", target.word)
      .filter("word_set", "eq", `{${target.wordSet.map((word) => JSON.stringify(word)).join(",")}}`)
      .eq("stage", target.stage)
      .eq("scope", target.scope)
      .order("requested_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(1)
      .abortSignal(controller.signal);
    if (error) throw error;
    return (data?.[0] ?? null) as WordLearningSkipRequest | null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function requestWordLearningSkip(
  target: WordLearningSkipTarget,
): Promise<WordLearningSkipRequest> {
  const userId = await getCurrentUserId();
  if (!userId) throw new Error("로그인 정보를 확인해 주세요.");
  const { data, error } = await supabase
    .from("word_learning_skip_requests")
    .insert({
      user_id: userId,
      sentence_id: target.sentenceId,
      activity_id: target.activityId,
      word: target.word,
      word_set: target.wordSet,
      stage: target.stage,
      scope: target.scope,
    })
    .select(SELECT)
    .single();
  if (!error) return data as WordLearningSkipRequest;
  if (error.code === "23505") {
    const existing = await fetchMyWordLearningSkipRequest(target);
    if (existing?.status === "pending") return existing;
  }
  throw error;
}

export async function fetchPendingWordLearningSkipRequests(): Promise<WordLearningSkipRequest[]> {
  const rows = await fetchAllPages((from, to) => supabase
    .from("word_learning_skip_requests")
    .select(SELECT)
    .eq("status", "pending")
    .order("requested_at", { ascending: true })
    .order("id", { ascending: true })
    .range(from, to));
  return rows as WordLearningSkipRequest[];
}

export async function fetchHandledWordLearningSkipRequests(limit = 100): Promise<WordLearningSkipRequest[]> {
  const { data, error } = await supabase
    .from("word_learning_skip_requests")
    .select(SELECT)
    .in("status", ["approved", "rejected"])
    .order("reviewed_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []) as WordLearningSkipRequest[];
}

export function subscribeToWordLearningSkipRequests(onChange: () => void) {
  const channel = supabase
    .channel(`word_learning_skip_requests_inbox_${Math.random().toString(36).slice(2)}`)
    .on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "word_learning_skip_requests" },
      () => onChange(),
    )
    .on(
      "postgres_changes",
      { event: "UPDATE", schema: "public", table: "word_learning_skip_requests" },
      () => onChange(),
    )
    .subscribe();
  return () => {
    void supabase.removeChannel(channel);
  };
}

export async function reviewWordLearningSkipRequest(
  id: string,
  status: Exclude<WordLearningSkipStatus, "pending">,
): Promise<void> {
  const reviewerId = await getCurrentUserId();
  if (!reviewerId) throw new Error("로그인 정보를 확인해 주세요.");
  const { data, error } = await supabase
    .from("word_learning_skip_requests")
    .update({ status, reviewed_at: new Date().toISOString(), reviewed_by: reviewerId })
    .eq("id", id)
    .eq("status", "pending")
    .select("id");
  if (error) throw error;
  if (!data?.length) throw new Error("이미 처리됐거나 볼 수 없는 요청입니다. 목록을 새로고침해 주세요.");
}
