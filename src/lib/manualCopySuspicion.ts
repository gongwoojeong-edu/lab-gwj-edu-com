import { supabase } from "@/integrations/supabase/client";

/** 승인 상태·AI 분류·학생 답안은 변경하지 않고 제출별 수동 표시만 저장한다. */
export async function setManualCopySuspicion(approvalId: string, marked: boolean): Promise<boolean> {
  const { data, error } = await supabase.from("sentence_approvals")
    .update({ manual_copy_suspect: marked })
    .eq("id", approvalId)
    .select("id, manual_copy_suspect")
    .single();
  if (error) throw new Error(error.message);
  if (!data || data.manual_copy_suspect !== marked) throw new Error("수동 지정이 저장되지 않았습니다.");
  return data.manual_copy_suspect;
}