import { supabase } from "@/integrations/supabase/client";
import type { PunctuationAnswer } from "@/lib/punctuationMarks";

export async function fetchPunctuationMarks(userId: string, sentenceId: string): Promise<PunctuationAnswer[]> {
  const { data, error } = await supabase.from("punctuation_marks").select("mark_index, mark, kind")
    .eq("user_id", userId).eq("sentence_id", sentenceId).order("mark_index");
  if (error) throw error;
  return (data ?? []).map((r) => ({ markIndex: r.mark_index, mark: r.mark, kind: r.kind }));
}

/** 제출 직후·승인창에서 같은 판정을 요청한다. 원장 정답이 없는 항목만 서버에서 AI 판정한다. */
export async function requestPunctuationAiReview(approvalId: string): Promise<PunctuationAnswerReview> {
  const { data, error } = await supabase.functions.invoke("review-punctuation", { body: { approvalId } });
  if (error || data?.ok === false) throw new Error(error?.message ?? data?.error ?? "문장부호 판정에 실패했어요");
  return (data?.review ?? { items: data?.items ?? [] }) as PunctuationAnswerReview;
}

export interface PunctuationAnswerReview {
  items: { mark_index: number; verdict: "correct" | "wrong" | "uncertain"; correct_kind: string; reason: string }[];
}

export async function savePunctuationMark(userId: string, sentenceId: string, a: PunctuationAnswer): Promise<void> {
  const { error } = await supabase.from("punctuation_marks").upsert({
    user_id: userId, sentence_id: sentenceId, mark_index: a.markIndex, mark: a.mark, kind: a.kind, updated_at: new Date().toISOString(),
  }, { onConflict: "user_id,sentence_id,mark_index" });
  if (error) throw error;
}
