import { supabase } from "@/integrations/supabase/client";
import { getCurrentUserId } from "@/lib/authState";
import { fetchUnitWorkflow } from "@/lib/unitWorkflow";

const materialViewRequests = () =>
  (supabase as unknown as { from: (table: "material_view_requests") => any }).from("material_view_requests");

export type MaterialViewStatus = "pending" | "approved" | "rejected";

export interface MaterialViewRequest {
  id: string;
  user_id: string;
  unit_id: string;
  status: MaterialViewStatus;
  requested_at: string;
  responded_at: string | null;
  responded_by: string | null;
}

export async function fetchMyMaterialViewRequests(
  userId: string,
): Promise<Record<string, MaterialViewRequest>> {
  const { data } = await materialViewRequests()
    .select("*")
    .eq("user_id", userId)
    .order("requested_at", { ascending: false });
  const map: Record<string, MaterialViewRequest> = {};
  ((data ?? []) as MaterialViewRequest[]).forEach((r) => {
    if (!map[r.unit_id] || r.requested_at > map[r.unit_id].requested_at) {
      map[r.unit_id] = r;
    }
  });
  return map;
}

export async function fetchPendingMaterialViewRequests(): Promise<MaterialViewRequest[]> {
  const { data, error } = await materialViewRequests()
    .select("*")
    .eq("status", "pending")
    .order("requested_at", { ascending: true });
  if (error) throw error;
  return (data ?? []) as MaterialViewRequest[];
}

/** 요청확인 처리완료함: 승인·반려된 자료열람 */
export async function fetchHandledMaterialViewRequests(
  limit = 100,
): Promise<MaterialViewRequest[]> {
  const { data, error } = await materialViewRequests()
    .select("*")
    .in("status", ["approved", "rejected"])
    .order("responded_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []) as MaterialViewRequest[];
}

/**
 * 유닛 완료 시 자동 등록용. 이 유닛에 요청 기록(대기·승인·반려)이 하나라도 있으면 새로 만들지 않는다.
 * 반려된 요청을 자동으로 되살리지 않기 위해서다. 새로 등록했으면 true.
 */
export async function registerMaterialViewRequest(userId: string, unitId: string): Promise<boolean> {
  const { data: existing, error: readError } = await materialViewRequests()
    .select("id")
    .eq("user_id", userId)
    .eq("unit_id", unitId)
    .limit(1);
  if (readError) throw readError;
  if ((existing ?? []).length > 0) return false;
  const { error } = await materialViewRequests().insert({ user_id: userId, unit_id: unitId });
  // 다른 탭에서 동시에 등록된 경우(대기 중복)는 이미 등록된 것으로 본다.
  if (error && error.code !== "23505") throw error;
  return !error;
}

/** 유닛 학습 완료(인쇄 요청 이후) 자료열람 요청 */
export async function requestMaterialView(userId: string, unitId: string): Promise<MaterialViewRequest> {
  const wf = await fetchUnitWorkflow(userId, unitId);
  if (!wf || wf.status === "learning") {
    throw new Error("유닛 학습을 모두 마친 후 자료열람을 요청할 수 있습니다.");
  }

  const { data: existing } = await materialViewRequests()
    .select("*")
    .eq("user_id", userId)
    .eq("unit_id", unitId)
    .eq("status", "pending")
    .maybeSingle();
  if (existing) return existing as unknown as MaterialViewRequest;

  const { data: approved } = await materialViewRequests()
    .select("*")
    .eq("user_id", userId)
    .eq("unit_id", unitId)
    .eq("status", "approved")
    .maybeSingle();
  if (approved) return approved as unknown as MaterialViewRequest;

  const { data, error } = await materialViewRequests()
    .insert({ user_id: userId, unit_id: unitId })
    .select("*")
    .single();
  if (error) throw error;
  return data as unknown as MaterialViewRequest;
}

export async function cancelMaterialViewRequest(id: string): Promise<void> {
  const { error } = await materialViewRequests()
    .delete()
    .eq("id", id)
    .eq("status", "pending");
  if (error) throw error;
}

export async function approveMaterialViewRequest(id: string): Promise<void> {
  const teacherId = await getCurrentUserId();
  const { error } = await materialViewRequests()
    .update({
      status: "approved",
      responded_at: new Date().toISOString(),
      responded_by: teacherId,
    })
    .eq("id", id)
    .eq("status", "pending");
  if (error) throw error;
}

export async function rejectMaterialViewRequest(id: string): Promise<void> {
  const teacherId = await getCurrentUserId();
  const { error } = await materialViewRequests()
    .update({
      status: "rejected",
      responded_at: new Date().toISOString(),
      responded_by: teacherId,
    })
    .eq("id", id)
    .eq("status", "pending");
  if (error) throw error;
}

export async function fetchApprovedMaterialUnits(userId: string): Promise<string[]> {
  const { data } = await materialViewRequests()
    .select("unit_id")
    .eq("user_id", userId)
    .eq("status", "approved");
  return ((data ?? []) as unknown as { unit_id: string }[]).map((r) => r.unit_id);
}

export function subscribeToMaterialViewRequests(onChange: () => void) {
  const ch = supabase
    .channel(`material_view_requests_${Math.random().toString(36).slice(2)}`)
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "material_view_requests" },
      () => onChange(),
    )
    .subscribe();
  return () => {
    void supabase.removeChannel(ch);
  };
}
