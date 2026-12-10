import { supabase } from "@/integrations/supabase/client";
import type { PunctuationAnswer } from "@/lib/punctuationMarks";

export async function fetchPunctuationMarks(userId: string, sentenceId: string): Promise<PunctuationAnswer[]> {
  const { data, error } = await supabase.from("punctuation_marks").select("mark_index, mark, kind")
    .eq("user_id", userId).eq("sentence_id", sentenceId).order("mark_index");
  if (error) throw error;
  return (data ?? []).map((r) => ({ markIndex: r.mark_index, mark: r.mark, kind: r.kind }));
}

export async function savePunctuationMark(userId: string, sentenceId: string, a: PunctuationAnswer): Promise<void> {
  const { error } = await supabase.from("punctuation_marks").upsert({
    user_id: userId, sentence_id: sentenceId, mark_index: a.markIndex, mark: a.mark, kind: a.kind, updated_at: new Date().toISOString(),
  }, { onConflict: "user_id,sentence_id,mark_index" });
  if (error) throw error;
}
