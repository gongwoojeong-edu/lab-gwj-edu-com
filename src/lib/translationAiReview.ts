import { supabase } from "@/integrations/supabase/client";

export type TranslationAiReviewStatus = "needs_review" | "looks_good" | "uncertain" | "failed";

export interface TranslationAiReview {
  id: string;
  approval_id: string;
  user_id: string;
  sentence_id: string;
  source_submitted_at: string;
  status: TranslationAiReviewStatus;
  reason: string | null;
  model: string | null;
  reviewed_at: string;
}

const validStatuses = new Set<TranslationAiReviewStatus>(["needs_review", "looks_good", "uncertain", "failed"]);

function asReview(value: unknown): TranslationAiReview {
  const row = value as TranslationAiReview | null;
  if (!row || !validStatuses.has(row.status)) throw new Error("AI 검수 결과를 읽지 못했어요");
  return row;
}

export async function fetchTranslationAiReview(approvalId: string): Promise<TranslationAiReview | null> {
  const { data, error } = await supabase
    .from("translation_ai_reviews")
    .select("id, approval_id, user_id, sentence_id, source_submitted_at, status, reason, model, reviewed_at")
    .eq("approval_id", approvalId)
    .maybeSingle();
  if (error) throw error;
  return data ? asReview(data) : null;
}

/** 새 해석 제출 또는 선생님의 실패 재시도. 최종 승인·등급에는 관여하지 않는다. */
export async function requestTranslationAiReview(approvalId: string): Promise<TranslationAiReview> {
  const { data, error } = await supabase.functions.invoke("review-translation", {
    body: { approvalId },
  });
  if (error) throw error;
  if (data?.error) throw new Error(data.error);
  return asReview(data?.review);
}
