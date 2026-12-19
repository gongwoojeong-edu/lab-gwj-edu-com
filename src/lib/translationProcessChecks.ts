import { supabase } from "@/integrations/supabase/client";
import { fetchAllPages } from "./paginatedQuery";
import { fetchOwnCompletedAnalysis, type TranslationAnalysisAnswers } from "./translationAnalysis";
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

export interface ProcessCheckSummary { state: "waiting" | "answered"; answers: string[]; note: string }

/** 승인 대기 목록에 붙일 질문 상태. 열람 범위는 저장소 권한이 정한다. */
export async function fetchProcessCheckSummaries(): Promise<Record<string, ProcessCheckSummary>> {
  const rows = await fetchAllPages<{ approval_id: string; answers: string[] | null; student_note: string | null; answered_at: string | null }>((from, to) => supabase
    .from("translation_process_checks").select("approval_id, answers, student_note, answered_at").order("id").range(from, to));
  const result: Record<string, ProcessCheckSummary> = {};
  rows.forEach(row => { result[row.approval_id] = { state: row.answered_at ? "answered" : "waiting", answers: row.answers ?? [], note: row.student_note ?? "" }; });
  return result;
}

/** 여러 제출에 같은 질문을 보낸다. 실패한 건은 남겨 다시 보낼 수 있게 한다. */
export async function sendProcessChecks(approvalIds: string[], message: string): Promise<{ sent: string[]; failed: string[] }> {
  const sent: string[] = [];
  const failed: string[] = [];
  for (const id of approvalIds) {
    try { await sendProcessCheck(id, message); sent.push(id); } catch { failed.push(id); }
  }
  return { sent, failed };
}

export interface OwnCheckWork { translation: string | null; analysis: TranslationAnalysisAnswers }

/** 학생이 답변할 때 함께 보는 본인의 해석과 분석 */
export async function fetchOwnCheckWork(check: Pick<TranslationProcessCheck, "user_id" | "sentence_id">): Promise<OwnCheckWork> {
  const [translation, analysis] = await Promise.all([
    supabase.from("sentence_translations").select("text").eq("user_id", check.user_id).eq("sentence_id", check.sentence_id)
      .order("submitted_at", { ascending: false }).limit(1).maybeSingle(),
    fetchOwnCompletedAnalysis(check.sentence_id),
  ]);
  if (translation.error) throw translation.error;
  return { translation: translation.data?.text ?? null, analysis };
}
