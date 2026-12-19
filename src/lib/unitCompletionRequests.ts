// 유닛의 마지막 문장을 제출하면 인쇄 요청과 자료열람 요청을 자동 등록한다.
// 승인·인쇄는 선생님이 요청확인에서 처리한다. 이미 요청·처리된 건은 건드리지 않는다.
import { supabase } from "@/integrations/supabase/client";
import { summarizeUnitProgress } from "@/lib/unitWorkbook";
import { fetchUnitWorkflow, registerUnitPrintRequest } from "@/lib/unitWorkflow";
import { registerMaterialViewRequest } from "@/lib/materialViewRequests";

export interface UnitCompletionRequestResult {
  unitId: string | null;
  unitComplete: boolean;
  printRequested: boolean;
  materialRequested: boolean;
}

const NOTHING: UnitCompletionRequestResult = {
  unitId: null, unitComplete: false, printRequested: false, materialRequested: false,
};

export async function autoRegisterUnitCompletionRequests(
  userId: string,
  sentenceCode: string,
): Promise<UnitCompletionRequestResult> {
  const { data: passage, error } = await supabase
    .from("textbook_passages")
    .select("unit_id")
    .eq("code", sentenceCode)
    .maybeSingle();
  if (error) throw error;
  const unitId = (passage?.unit_id as string | null) ?? null;
  if (!unitId) return NOTHING;

  const summary = await summarizeUnitProgress(unitId, userId);
  if (summary.totalPassages === 0 || summary.pendingCodes.length > 0) {
    return { ...NOTHING, unitId };
  }

  const workflow = await fetchUnitWorkflow(userId, unitId);
  // 선생님이 이미 인쇄·완료 처리한 유닛은 다시 요청하지 않는다.
  if (workflow && workflow.status !== "learning") {
    return { unitId, unitComplete: true, printRequested: false, materialRequested: false };
  }
  const [printResult, materialResult] = await Promise.allSettled([
    registerUnitPrintRequest(userId, unitId),
    registerMaterialViewRequest(userId, unitId),
  ]);
  // 한쪽이 실패해도 다른 요청은 등록되도록 둘 다 시도한 뒤 실패를 알린다.
  if (printResult.status === "rejected") throw printResult.reason;
  if (materialResult.status === "rejected") throw materialResult.reason;
  return {
    unitId,
    unitComplete: true,
    printRequested: true,
    materialRequested: materialResult.value,
  };
}
