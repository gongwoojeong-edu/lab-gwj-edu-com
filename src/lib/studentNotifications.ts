// ============================================================
// studentNotifications.ts — 학생 알림함 CRUD + 구독
// ============================================================
import { supabase } from "@/integrations/supabase/client";
import { getCurrentUserId } from "@/lib/authState";

export type NotificationKind = "evaluation" | "system" | "retest" | "assignment" | "teaching";

export interface StudentNotification {
  id: string;
  user_id: string;
  kind: NotificationKind;
  title: string;
  body: string | null;
  grade: string | null;
  sentence_id: string | null;
  approval_id: string | null;
  sent_by: string | null;
  read_at: string | null;
  created_at: string;
  updated_at: string;
}

export const createNotification = async (input: {
  userId: string;
  kind?: NotificationKind;
  title: string;
  body?: string | null;
  grade?: string | null;
  sentenceId?: string | null;
  approvalId?: string | null;
}): Promise<void> => {
  const sender = await getCurrentUserId();
  const { error } = await supabase.from("student_notifications").insert({
    user_id: input.userId,
    kind: input.kind ?? "evaluation",
    title: input.title,
    body: input.body ?? null,
    grade: input.grade ?? null,
    sentence_id: input.sentenceId ?? null,
    approval_id: input.approvalId ?? null,
    sent_by: sender,
  });
  if (error) throw error;
};

export const fetchMyNotifications = async (
  limit = 100,
): Promise<StudentNotification[]> => {
  const uid = await getCurrentUserId();
  if (!uid) return [];
  const { data, error } = await supabase
    .from("student_notifications")
    .select("*")
    .eq("user_id", uid)
    .neq("kind", "teaching")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []) as StudentNotification[];
};

export const fetchMyUnreadNotifications = async (): Promise<StudentNotification[]> => {
  const uid = await getCurrentUserId();
  if (!uid) return [];
  const { data, error } = await supabase
    .from("student_notifications")
    .select("*")
    .eq("user_id", uid)
    .neq("kind", "teaching")
    .is("read_at", null)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as StudentNotification[];
};

export const markNotificationRead = async (id: string): Promise<void> => {
  const { error } = await supabase
    .from("student_notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw error;
};

export const markAllNotificationsRead = async (): Promise<void> => {
  const uid = await getCurrentUserId();
  if (!uid) return;
  await supabase
    .from("student_notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("user_id", uid)
    // 티칭 신호는 선생님이 끝낼 때만 읽음 처리한다 (학생 '모두 읽음'으로 꺼지면 안 됨)
    .neq("kind", "teaching")
    .is("read_at", null);
};

export const subscribeMyNotifications = (
  userId: string,
  onChange: () => void,
) => {
  let subscribedOnce = false;
  const channel = supabase
    .channel(`sn_${userId}_${Math.random().toString(36).slice(2)}`)
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "student_notifications",
        filter: `user_id=eq.${userId}`,
      },
      () => onChange(),
    )
    .subscribe((status) => {
      if (status !== "SUBSCRIBED") return;
      // 호출부는 구독 전에 이미 첫 조회를 한다. 재접속 때만 다시 읽어 중복 요청을 막는다.
      if (subscribedOnce) onChange();
      else subscribedOnce = true;
    });
  const refresh = () => onChange();
  window.addEventListener("focus", refresh);
  window.addEventListener("online", refresh);
  // 학생이 문장을 제출하면 재학습 알림 완료 여부를 바로 다시 계산한다.
  window.addEventListener("gwj:notifications-refresh", refresh);
  return () => {
    window.removeEventListener("focus", refresh);
    window.removeEventListener("online", refresh);
    window.removeEventListener("gwj:notifications-refresh", refresh);
    supabase.removeChannel(channel);
  };
};
