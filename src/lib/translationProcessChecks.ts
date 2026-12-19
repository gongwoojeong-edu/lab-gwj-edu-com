import { supabase } from "@/integrations/supabase/client";
import { PROCESS_CHECK_CHOICES, validateProcessAnswers } from "./translationProcessPolicy";

export interface TranslationProcessCheck {
  id: string;
  approval_id: string;
  user_id: string;
  teacher_id: string;
  student_name: string;
  sentence_id: string;
  english: string;
  message: string;
  choices: string[];
  answers: string[] | null;
  student_note: string | null;
  answered_at: string | null;
  created_at: string;
}

export async function fetchProcessCheck(approvalId: string): Promise<TranslationProcessCheck | null> {
  const { data, error } = await supabase.from("translation_process_checks").select("*").eq("approval_id", approvalId).maybeSingle();
  if (error) throw error;
  return data;
}

export async function fetchNextProcessCheck(userId: string): Promise<TranslationProcessCheck | null> {
  const { data, error } = await supabase.from("translation_process_checks").select("*").eq("user_id", userId).is("answered_at", null).order("created_at").order("id").limit(1).maybeSingle();
  if (error) throw error;
  return data;
}

export async function fetchProcessCheckPage(page: number): Promise<TranslationProcessCheck[]> {
  const { data, error } = await supabase.from("translation_process_checks").select("*").order("created_at", { ascending: false }).order("id").range(page * 50, page * 50 + 50);
  if (error) throw error;
  return data ?? [];
}

export async function sendProcessCheck(approvalId: string, message: string): Promise<void> {
  const { error } = await supabase.rpc("send_translation_process_check", { p_approval_id: approvalId, p_message: message, p_choices: PROCESS_CHECK_CHOICES });
  if (error) throw error;
}

export async function answerProcessCheck(check: TranslationProcessCheck, answers: string[], note: string): Promise<void> {
  const validation = validateProcessAnswers(answers, check.choices, note);
  if (validation) throw new Error(validation);
  const { error } = await supabase.rpc("answer_translation_process_check", { p_id: check.id, p_answers: answers, p_note: note });
  if (error) throw error;
}