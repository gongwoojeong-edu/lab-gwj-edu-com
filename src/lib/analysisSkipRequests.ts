import { supabase } from "@/integrations/supabase/client";
import { getCurrentUserId } from "@/lib/authState";
import { fetchAllPages } from "@/lib/paginatedQuery";

export type AnalysisSkipRequestStatus = "pending" | "approved" | "rejected";

export interface AnalysisSkipRequest {
  id: string;
  user_id: string;
  sentence_id: string;
  status: AnalysisSkipRequestStatus;
  requested_at: string;
  reviewed_at: string | null;
  reviewed_by: string | null;
  review_note: string | null;
  request_kind?: "skip" | "review";
  student_note?: string | null;
}

const SELECT = "id, user_id, sentence_id, status, requested_at, reviewed_at, reviewed_by, review_note, request_kind, student_note";

export async function fetchMyAnalysisSkipRequest(sentenceId: string): Promise<AnalysisSkipRequest | null> {
  const userId = await getCurrentUserId();
  if (!userId) throw new Error("로그인 정보를 확인해 주세요.");
  const { data, error } = await supabase
    .from("analysis_skip_requests")
    .select(SELECT)
    .eq("user_id", userId)
    .eq("sentence_id", sentenceId)
    .order("requested_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(1);
  if (error) throw error;
  return ((data?.[0] ?? null) as AnalysisSkipRequest | null);
}

export async function requestAnalysisSkip(sentenceId: string, details?: { request_kind: "review"; student_note: string }): Promise<AnalysisSkipRequest> {
  const userId = await getCurrentUserId();
  if (!userId) throw new Error("로그인 정보를 확인해 주세요.");
  if (details && (!details.student_note.trim() || details.student_note.length > 1000)) throw new Error("검토 이유를 1~1000자로 입력해 주세요.");
  const { data, error } = await supabase
    .from("analysis_skip_requests")
    .insert({ user_id: userId, sentence_id: sentenceId, ...(details ? { ...details, student_note: details.student_note.trim() } : {}) })
    .select(SELECT)
    .single();
  if (!error) return data as AnalysisSkipRequest;
  // 같은 문장에 이미 대기 중인 요청이 있으면 그 요청을 그대로 보여 준다.
  if (error.code === "23505") {
    const existing = await fetchMyAnalysisSkipRequest(sentenceId);
    if (existing?.status === "pending") return existing;
  }
  throw error;
}

export async function fetchPendingAnalysisSkipRequests(): Promise<AnalysisSkipRequest[]> {
  const rows = await fetchAllPages((from, to) => supabase
    .from("analysis_skip_requests")
    .select(SELECT)
    .eq("status", "pending")
    .order("requested_at", { ascending: true })
    .order("id", { ascending: true })
    .range(from, to));
  return rows as AnalysisSkipRequest[];
}

/** 요청확인 처리완료함: 승인·반려된 분석 스킵 요청 */
export async function fetchHandledAnalysisSkipRequests(limit = 100): Promise<AnalysisSkipRequest[]> {
  const { data, error } = await supabase
    .from("analysis_skip_requests")
    .select(SELECT)
    .in("status", ["approved", "rejected"])
    .order("reviewed_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []) as AnalysisSkipRequest[];
}

export function subscribeToAnalysisSkipRequests(onChange: () => void) {
  const channel = supabase
    .channel(`analysis_skip_requests_inbox_${Math.random().toString(36).slice(2)}`)
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "analysis_skip_requests" },
      () => onChange(),
    )
    .subscribe();
  return () => {
    void supabase.removeChannel(channel);
  };
}

export async function reviewAnalysisSkipRequest(
  id: string,
  status: Exclude<AnalysisSkipRequestStatus, "pending">,
  note?: string,
): Promise<void> {
  const reviewerId = await getCurrentUserId();
  if (!reviewerId) throw new Error("로그인 정보를 확인해 주세요.");
  const { data, error } = await supabase
    .from("analysis_skip_requests")
    .update({ status, reviewed_at: new Date().toISOString(), reviewed_by: reviewerId, ...(note !== undefined ? { review_note: note.trim() } : {}) })
    .eq("id", id)
    .eq("status", "pending")
    .select("id");
  if (error) throw error;
  if (!data?.length) throw new Error("이미 처리됐거나 볼 수 없는 요청입니다. 목록을 새로고침해 주세요.");
}
