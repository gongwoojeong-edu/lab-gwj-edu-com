import { supabase } from "@/integrations/supabase/client";
import { getCurrentUserId } from "@/lib/authState";

export type AssistEntry = {
  word: string;
  stage: "syllable" | "speak" | "spell" | "meaning";
  type: "stuck" | "teacher_skip";
  attempts: number;
  lastHeard?: string;
};

export interface WordPreResult {
  sentence_id: string;
  known_words: string[];
  unknown_words: string[];
  completed: boolean;
}

export const insertWordPreResult = async (
  sentenceId: string,
  known: string[],
  unknown: string[],
  assistLog: AssistEntry[] = [],
): Promise<void> => {
  const userId = await getCurrentUserId();
  if (!userId) return;
  await supabase.from("word_pre_results").insert({
    user_id: userId,
    sentence_id: sentenceId,
    known_words: known,
    unknown_words: unknown,
    completed: true,
    assist_log: assistLog as unknown as never,
  });
};

export const fetchLatestWordPre = async (sentenceId: string, completedAfter?: string): Promise<WordPreResult | null> => {
  const userId = await getCurrentUserId();
  if (!userId) return null;
  let query = supabase
    .from("word_pre_results")
    .select("sentence_id, known_words, unknown_words, completed")
    .eq("user_id", userId)
    .eq("sentence_id", sentenceId);
  if (completedAfter) query = query.gte("taken_at", completedAfter);
  const { data } = await query.order("taken_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return (data as WordPreResult) ?? null;
};
