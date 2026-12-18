// ============================================================
// sentenceApprovals.ts — 한글해석 제출 후 선생님 승인 게이트 CRUD + 구독
// ============================================================
import { supabase } from "@/integrations/supabase/client";
import { getCurrentUserId } from "@/lib/authState";
import { createNotification } from "@/lib/studentNotifications";
import { memoToPlainText } from "@/lib/approvalMemo";
import { pickPraise, pickComebackPraise } from "@/lib/praisePhrases";
import { GRADE_LABEL, GRADE_ORDER, type ApprovalGrade } from "./gradeMeta";
import { fetchAllPages, fetchInChunks } from "./paginatedQuery";
import { fetchHeldTeachers } from "./heldTeachers";
import { excludeWithdrawn, withdrawnStudentIds, type EnrollmentRow } from "./withdrawnStudents";
import { requestNotificationsRefresh } from "./studentInbox";
import { excludeClassQueued, fetchOpenClassReviewMarks } from "./classReview";
import { type RelearningStep, RELEARNING_STEP_LABELS } from "./learningStepPolicy";

export type ApprovalStatus = "pending" | "approved" | "held";

// 등급 라벨/순서는 gradeMeta 가 단일 출처 (인쇄 워크북과 공유)
export { GRADE_LABEL, GRADE_ORDER };
export type { ApprovalGrade };

export const GRADE_BADGE_CLASS: Record<ApprovalGrade, string> = {
  excellent: "bg-emerald-500 text-white border-emerald-600",
  good: "bg-sky-500 text-white border-sky-600",
  fair: "bg-amber-500 text-white border-amber-600",
  poor: "bg-orange-500 text-white border-orange-600",
  redo: "bg-rose-500 text-white border-rose-600",
  coach: "bg-violet-500 text-white border-violet-600",
  resolved: "bg-teal-600 text-white border-teal-700",
};


export interface SentenceApproval {
  id: string;
  user_id: string;
  sentence_id: string;
  attempt_no: number;
  status: ApprovalStatus;
  grade: ApprovalGrade | null;
  memo: string | null;
  approved_by: string | null;
  requested_at: string;
  approved_at: string | null;
  created_at: string;
  updated_at: string;
  held_at?: string | null;
  held_by?: string | null;
  held_teacher_id?: string | null;
  held_memo?: string | null;
  /** 회독(특별과제) 격리 키. null/미지정 = 레거시 진도 */
  assignment_id?: string | null;
  /** 선생님이 직접 적은 칭찬 한 줄 (excellent/good). */
  praise_text?: string | null;
  /** 승인 시 이전 첨삭 항목을 "해결됨"으로 체크했는지 — 재학습 해결 칭찬 트리거 */
  resolved_feedback?: boolean | null;
  /** 선생님 수동 복붙 의심 표시 (재학습도 허용). */
  manual_copy_suspect?: boolean;
  redo_start_step?: RelearningStep | null;
}

/** 본 학생의 해당 문장 최신 행.
 *  - assignmentId 문자열: 해당 회독만
 *  - null: 레거시(assignment_id IS NULL)만
 *  - undefined: 회독 무관 최신 1건
 */
export const fetchLatestApproval = async (
  sentenceId: string,
  userId?: string,
  assignmentId?: string | null,
): Promise<SentenceApproval | null> => {
  const uid = userId ?? (await getCurrentUserId());
  if (!uid) return null;
  let q = supabase
    .from("sentence_approvals")
    .select("*")
    .eq("user_id", uid)
    .eq("sentence_id", sentenceId)
    .order("attempt_no", { ascending: false })
    .limit(1);
  if (assignmentId === null) q = q.is("assignment_id", null);
  else if (assignmentId) q = q.eq("assignment_id", assignmentId);
  const { data } = await q.maybeSingle();
  return (data as SentenceApproval) ?? null;
};

/** 학생: 새 승인 요청 생성. 이미 pending/held 행이 있으면 그대로 반환. */
export const createApprovalRequest = async (
  sentenceId: string,
  assignmentId?: string | null,
): Promise<SentenceApproval> => {
  const userId = await getCurrentUserId();
  if (!userId) throw new Error("로그인이 필요합니다");

  const latest = await fetchLatestApproval(sentenceId, userId, assignmentId ?? null);
  if (latest && (latest.status === "pending" || latest.status === "held")) {
    requestNotificationsRefresh();
    return latest;
  }

  const nextAttempt = (latest?.attempt_no ?? 0) + 1;
  const payload: Record<string, unknown> = {
    user_id: userId,
    sentence_id: sentenceId,
    attempt_no: nextAttempt,
    status: "pending",
  };
  if (assignmentId) payload.assignment_id = assignmentId;
  const { data, error } = await supabase
    .from("sentence_approvals")
    .insert(payload as never)
    .select()
    .single();
  if (error) {
    console.error("[createApprovalRequest] insert failed", error, payload);
    throw error;
  }

  // 학생이 재학습을 실제로 다시 제출했으므로 진도 잠금을 해제한다.
  let clearQ = supabase
    .from("sentence_progress")
    .update({ redo_requested_at: null } as never)
    .eq("user_id", userId)
    .eq("sentence_id", sentenceId);
  if (assignmentId) clearQ = clearQ.eq("assignment_id", assignmentId);
  else clearQ = clearQ.is("assignment_id", null);
  const { error: clearErr } = await clearQ;
  if (clearErr) console.warn("[createApprovalRequest] redo flag clear failed", clearErr);
  // 재제출 완료 → 알림함의 재학습 알림을 '완료'로 다시 계산
  requestNotificationsRefresh();

  return data as SentenceApproval;

};

/** 선생님(또는 PIN 통과 후 현재 세션): 승인 + 등급/메모 기록.
 *  학원 공용 PC 트래픽 패턴 — 학생 세션에서 RLS 정책으로 자기 행을 approved 로 전환 가능.
 *  동시에 sentence_progress 의 status=pass, last_grade/last_memo 갱신. */
export const approveSentenceRequest = async (input: {
  approvalId: string;
  sentenceId: string;
  grade: ApprovalGrade;
  memo?: string;
  /** 선생님이 직접 적은 칭찬 한 줄 (excellent/good일 때 학생 화면에 우선 표시). */
  praise?: string;
  /** 대상 학생 user_id. 선생님이 승인하는 경우 반드시 전달.
   *  미전달 시 현재 세션 사용자(학생 본인 PIN 흐름)로 폴백. */
  studentUserId?: string;
  /** 승인창에서 이전 첨삭 항목을 "해결됨"으로 체크하고 승인한 경우 true.
   *  재학습 해결 칭찬(comeback) 트리거. */
  resolvedFeedback?: boolean;
  redoStartStep?: RelearningStep;
}): Promise<void> => {
  const approverId = await getCurrentUserId();
  const nowIso = new Date().toISOString();

  const historyUserId = input.studentUserId ?? approverId;
  // 이전 보류/재학습 이력은 이번 승인 행과 무관하므로 승인 저장과 동시에 읽는다 (대기 시간 단축).
  const priorRoundsPromise: Promise<number> =
    input.grade !== "redo" && historyUserId
      ? Promise.resolve(
          supabase
            .from("sentence_approvals")
            .select("id,status,grade,held_at")
            .eq("user_id", historyUserId)
            .eq("sentence_id", input.sentenceId)
            .neq("id", input.approvalId),
        ).then(({ data: history }) =>
          (history ?? []).filter(
            (r) =>
              (r as { status: string | null }).status === "held" ||
              (r as { grade: string | null }).grade === "redo" ||
              !!(r as { held_at: string | null }).held_at,
          ).length,
        ).catch((e) => {
          console.warn("[sentenceApprovals] history lookup failed", e);
          return 0;
        })
      : Promise.resolve(0);

  // 1) 승인 행 갱신 — 라운드 격리에 쓰는 assignment_id 를 같은 요청으로 돌려받는다.
  const praiseTrimmed = input.praise?.trim() || null;
  const { data: approvalRow, error: apErr } = await supabase
    .from("sentence_approvals")
    .update({
      status: "approved",
      grade: input.grade,
      redo_start_step: input.grade === "redo" ? input.redoStartStep ?? null : null,
      memo: input.memo?.trim() || null,
      praise_text: praiseTrimmed,
      resolved_feedback: !!input.resolvedFeedback,
      approved_by: approverId,
      approved_at: nowIso,
    } as never)
    .eq("id", input.approvalId)
    .select("assignment_id")
    .maybeSingle();
  if (apErr) throw apErr;
  const assignmentId =
    (approvalRow as { assignment_id: string | null } | null)?.assignment_id ?? null;

  // 2) sentence_progress 갱신
  //    redo(추가학습) 등급: 기존 통과 기록은 보존하고 redo_requested_at 만 켠다.
  //    다른 등급: 통과 처리 + 이전에 켜져있던 추가학습 요청은 해제.
  const isRedo = input.grade === "redo";
  // coach(코칭): 통과 처리하되 워크북 복습 대상으로 표시한다.
  const isCoach = input.grade === "coach";
  const targetUserId = input.studentUserId ?? approverId;
  if (!targetUserId) return;

  const memoTrimmed = input.memo?.trim() || null;
  const baseUpdate: Record<string, unknown> = {
    last_grade: input.grade as string,
    last_memo: memoTrimmed,
  };
  const update: Record<string, unknown> = isRedo
    ? {
        ...baseUpdate,
        // status / passed_at / *_done 는 절대 손대지 않음 — 기존 통과 기록 유지
        redo_requested_at: nowIso,
        last_redo_memo: memoTrimmed,
      }
    : {
        ...baseUpdate,
        status: "pass",
        passed_at: nowIso,
        pre_done: true,
        translation_done: true,
        analysis_done: true,
        word_test_done: true,
        // 다른 등급으로 승인되면 추가학습 요청은 충족된 것으로 보고 해제
        redo_requested_at: null,
        ...(isCoach
          ? { coach_flagged_at: nowIso, last_coach_memo: memoTrimmed }
          : {}),
      };

  let updateQ = supabase
    .from("sentence_progress")
    .update(update as never)
    .eq("user_id", targetUserId)
    .eq("sentence_id", input.sentenceId);
  // 라운드 격리: 같은 (user, sentence) 여도 assignment_id 가 다른 행은 건드리지 않는다.
  if (assignmentId) updateQ = updateQ.eq("assignment_id", assignmentId);
  else updateQ = updateQ.is("assignment_id", null);
  const { data: updatedRows, error: progErr } = await updateQ.select("user_id");
  if (progErr) throw progErr;

  if (!updatedRows?.length) {
    const { error: insErr } = await supabase.from("sentence_progress").insert({
      user_id: targetUserId,
      sentence_id: input.sentenceId,
      ...(assignmentId ? { assignment_id: assignmentId } : {}),
      pre_done: !isRedo,
      analysis_done: !isRedo,
      translation_done: !isRedo,
      word_test_done: !isRedo,
      status: isRedo ? "pending" : "pass",
      passed_at: isRedo ? null : nowIso,
      ...update,
    } as never);
    if (insErr) throw insErr;
  }


  // 3) 학생 알림함에 평가 전송 (실패해도 승인 흐름은 진행)
  //    보류/재학습 이력이 있던 문장을 최종 승인하면 "첨삭 해결 축하" 메시지를 함께 보낸다.
  const priorRounds = await priorRoundsPromise;

  const memoText = memoToPlainText(memoTrimmed) || null;
  // 선생님이 "해결됨" 체크 후 승인했거나 이전 보류/재학습 이력이 있으면 재학습 해결 칭찬.
  const isComebackApproval = !isRedo && (input.resolvedFeedback || priorRounds > 0);
  const congrats = isComebackApproval
    ? priorRounds > 0
      ? `🎉 첨삭 지적 사항을 모두 해결했어요! (재학습 ${priorRounds}회 끝에 통과)`
      : "🎉 첨삭 지적 사항을 해결했어요!"
    : null;

  // excellent/good 칭찬 문구 (선생님 직접 칭찬 우선, 없으면 자동 랜덤)
  // 재학습 지정(redo)에는 회차 멘트("다시"/"견뎌")가 칭찬 한 줄로 그대로 전달된다.
  const praiseLine = isRedo
    ? praiseTrimmed
    : isCoach
      ? null
      : isComebackApproval
        ? pickComebackPraise(praiseTrimmed)
        : pickPraise(input.grade, praiseTrimmed);

  try {
    await createNotification({
      userId: targetUserId,
      kind: "evaluation",
      title: isRedo
        ? praiseLine
          ? `${praiseLine} — 선생님 추가학습 요청`
          : "선생님 추가학습 요청 — 한 번 더 제출해주세요"
        : isCoach
          ? "선생님 코칭 — 워크북에서 다시 써보세요"
          : congrats
            ? `${praiseLine ?? "첨삭 해결 완료"} · 최종 승인: ${GRADE_LABEL[input.grade]}`
            : praiseLine
              ? `${praiseLine} · ${GRADE_LABEL[input.grade]}`
              : `선생님 학습평가: ${GRADE_LABEL[input.grade]}`,
      body: [isRedo && input.redoStartStep ? `재학습 시작: ${RELEARNING_STEP_LABELS[input.redoStartStep]}` : null, congrats, memoText]
        .filter(Boolean)
        .join("\n\n") || null,
      grade: input.grade,
      sentenceId: input.sentenceId,
      approvalId: input.approvalId,
    });
  } catch (e) {
    console.warn("[sentenceApprovals] notification insert failed", e);
  }

};

/** 학생 본인 세션: 승인 행을 sentence_progress에 반영 (선생님 UPDATE 실패 시 보완) */
export async function applyApprovalToMyProgress(
  approval: SentenceApproval,
  fallbackAssignmentId?: string | null,
): Promise<void> {
  const userId = await getCurrentUserId();
  if (!userId || approval.user_id !== userId) return;
  // 보류(held)도 "선생님이 확인함"으로 간주해 다음 학습을 막지 않는다.
  const isHeld = approval.status === "held";
  if (!isHeld && (approval.status !== "approved" || !approval.grade)) return;

  const { upsertSentenceProgress } = await import("@/integrations/supabase/storage");
  const isRedo = !isHeld && approval.grade === "redo";
  const nowIso = new Date().toISOString();
  const memoTrimmed = (isHeld ? approval.held_memo : approval.memo)?.trim() || null;
  const assignmentId = approval.assignment_id ?? fallbackAssignmentId ?? null;

  // 수업 완료 코칭은 통과가 아닌 재제출 요청이다. 기존 코칭 승인은 그대로 유지한다.
  if (!isHeld && approval.grade === "coach") {
    let q = supabase.from("sentence_progress").select("redo_requested_at")
      .eq("user_id", userId).eq("sentence_id", approval.sentence_id);
    q = assignmentId ? q.eq("assignment_id", assignmentId) : q.is("assignment_id", null);
    const { data, error } = await q.maybeSingle();
    if (error) throw error;
    if (data?.redo_requested_at) return;
  }

  if (isRedo) {
    await upsertSentenceProgress(approval.sentence_id, {
      last_grade: approval.grade,
      last_memo: memoTrimmed,
      redo_requested_at: nowIso,
      last_redo_memo: memoTrimmed,
      touchActivity: true,
      assignmentId,
    });
    return;
  }

  const isCoach = !isHeld && approval.grade === "coach";
  await upsertSentenceProgress(approval.sentence_id, {
    last_grade: isHeld ? null : approval.grade,
    last_memo: memoTrimmed,
    status: "pass",
    passed_at: (isHeld ? approval.held_at : approval.approved_at) ?? nowIso,
    pre_done: true,
    translation_done: true,
    analysis_done: true,
    word_test_done: true,
    redo_requested_at: null,
    ...(isCoach
      ? { coach_flagged_at: approval.approved_at ?? nowIso, last_coach_memo: memoTrimmed }
      : {}),
    touchActivity: true,
    assignmentId,
  });
}

/**
 * 이어하기 직전: 승인만 되고 progress가 안 바뀐 문장을 pass로 맞춘 뒤
 * 실제 다음 미완료 문장(+회독)을 반환한다. (같은 문장 반복 방지)
 */
export async function resolveContinueSentenceId(
  sentenceId: string,
  assignmentId?: string | null,
): Promise<{ sentenceId: string; assignmentId: string | null }> {
  const userId = await getCurrentUserId();
  if (!userId) {
    return { sentenceId, assignmentId: assignmentId ?? null };
  }

  let latest = await fetchLatestApproval(sentenceId, userId, assignmentId);
  // 회독 키 없이 승인된 레거시 행도 잡는다
  if (!latest && assignmentId) {
    latest = await fetchLatestApproval(sentenceId, userId, undefined);
  }
  if (
    latest?.status === "held" ||
    (latest?.status === "approved" && latest.grade && latest.grade !== "redo")
  ) {
    await applyApprovalToMyProgress(latest, assignmentId);
  }

  const { resolveNextAfterPass } = await import("@/lib/nextSentence");
  const next = await resolveNextAfterPass(sentenceId, assignmentId);
  if (next.sentence?.id && next.sentence.id !== sentenceId) {
    return {
      sentenceId: next.sentence.id,
      assignmentId: next.assignmentId ?? null,
    };
  }
  return { sentenceId, assignmentId: assignmentId ?? null };
}



/** 선생님 대시보드: 특정 상태 승인 목록 (기본 pending) */
export const fetchApprovalsByStatus = async (
  status: ApprovalStatus = "pending",
): Promise<SentenceApproval[]> => {
  const rows = await fetchAllPages((from, to) => supabase
    .from("sentence_approvals")
    .select("*")
    .eq("status", status)
    .order(status === "held" ? "held_at" : "requested_at", { ascending: false })
    .order("id", { ascending: true })
    .range(from, to));
  // 퇴원생 제출은 승인 대기·보류함·배지 모두에서 뺀다 (기록은 보존).
  const enrolled = await excludeWithdrawnApprovals(rows as SentenceApproval[]);
  if (status !== "pending") return enrolled;
  // 수업으로 지정된 제출은 승인 대기에서 빼고 수업 자료함에서만 보인다 (목록·배지 공통).
  const marks = await fetchOpenClassReviewMarks();
  return excludeClassQueued(enrolled, marks);
};

async function excludeWithdrawnApprovals(rows: SentenceApproval[]): Promise<SentenceApproval[]> {
  const userIds = [...new Set(rows.map(r => r.user_id))];
  if (!userIds.length) return rows;
  const [profiles, staff] = await Promise.all([
    fetchInChunks(userIds, ids => fetchAllPages<EnrollmentRow>((from, to) => supabase
      .from("student_profiles").select("user_id, orbit_enrollment_active")
      .in("user_id", ids).order("user_id").range(from, to) as never)),
    fetchHeldTeachers(),
  ]);
  return excludeWithdrawn(rows, withdrawnStudentIds(profiles, staff.map(t => t.id)));
}

/** 선생님 대시보드: 여러 승인 요청을 한꺼번에 삭제 — 100건씩 나눠 보내고 실패는 그대로 알린다. */
export const deleteApprovals = async (ids: string[]): Promise<number> => {
  const unique = [...new Set(ids)];
  if (!unique.length) return 0;
  await fetchInChunks(unique, async (chunk) => {
    const { error } = await supabase.from("sentence_approvals").delete().in("id", chunk);
    if (error) throw error;
    return [];
  });
  return unique.length;
};

/** 선생님 대시보드: pending 상태 전체 목록 (호환용) */
export const fetchPendingApprovals = async (): Promise<SentenceApproval[]> => {
  return fetchApprovalsByStatus("pending");
};

/** 선생님: 승인을 "보류" 상태로 넘김. 상세 첨삭은 나중에 진행.
 *  학생이 다음 문장으로 넘어갈 수 있도록 sentence_progress 는 통과(pass)로 임시 처리한다.
 *  (등급은 비워두고, 선생님이 나중에 최종 등급을 확정) */
export const holdApprovalRequest = async (input: {
  approvalId: string;
  heldTeacherId: string;
  studentUserId?: string;
  sentenceId?: string;
  memo?: string;
}): Promise<void> => {
  if (!input.heldTeacherId) throw new Error("담당 선생님을 선택하세요");
  const approverId = await getCurrentUserId();
  const nowIso = new Date().toISOString();
  const memoTrimmed = input.memo?.trim() || null;

  // 라운드 격리에 쓰는 assignment_id 는 보류 저장과 같은 요청으로 돌려받는다.
  const { data: approvalRow, error } = await supabase
    .from("sentence_approvals")
    .update({
      status: "held",
      held_at: nowIso,
      held_by: approverId,
      held_teacher_id: input.heldTeacherId,
      held_memo: memoTrimmed,
    } as never)
    .eq("id", input.approvalId)
    .select("assignment_id")
    .maybeSingle();
  if (error) throw error;
  const assignmentId =
    (approvalRow as { assignment_id: string | null } | null)?.assignment_id ?? null;

  // sentence_progress 를 임시 통과 처리해 학생 학습 흐름을 잠그지 않는다.
  const targetUserId = input.studentUserId ?? approverId;
  if (targetUserId && input.sentenceId) {
    const progressUpdate = {
      status: "pass" as const,
      passed_at: nowIso,
      pre_done: true,
      translation_done: true,
      analysis_done: true,
      word_test_done: true,
      last_memo: memoTrimmed,
      redo_requested_at: null,
    };
    let updQ = supabase
      .from("sentence_progress")
      .update(progressUpdate as never)
      .eq("user_id", targetUserId)
      .eq("sentence_id", input.sentenceId);
    if (assignmentId) updQ = updQ.eq("assignment_id", assignmentId);
    else updQ = updQ.is("assignment_id", null);
    const { data: updated, error: progErr } = await updQ.select("user_id");
    if (progErr) {
      console.warn("[holdApprovalRequest] progress update failed", progErr);
    } else if (!updated?.length) {
      const { error: insErr } = await supabase.from("sentence_progress").insert({
        user_id: targetUserId,
        sentence_id: input.sentenceId,
        ...(assignmentId ? { assignment_id: assignmentId } : {}),
        ...progressUpdate,
      } as never);
      if (insErr) console.warn("[holdApprovalRequest] progress insert failed", insErr);
    }
  }


  if (input.studentUserId) {
    try {
      await createNotification({
        userId: input.studentUserId,
        kind: "evaluation",
        title: "선생님이 자세한 첨삭을 준비 중이에요 — 다음 문장 진행 가능",
        body: memoToPlainText(memoTrimmed) || "임시로 통과 처리했어요. 다음 문장으로 계속 학습하세요.",
        sentenceId: input.sentenceId,
        approvalId: input.approvalId,
      });
    } catch (e) {
      console.warn("[sentenceApprovals] hold notification insert failed", e);
    }
  }
};

/** 선생님: 보류 행을 삭제합니다. progress는 건드리지 않습니다. */
export const deleteApprovalRequest = async (approvalId: string): Promise<void> => {
  const { error } = await supabase.from("sentence_approvals").delete().eq("id", approvalId);
  if (error) throw error;
};


/** 선생님 대시보드 실시간 구독: 모든 변동 시 콜백 */
export const subscribeAllApprovals = (onChange: () => void) => {
  const channel = supabase
    .channel(`sa_all_${Math.random().toString(36).slice(2)}`)
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "sentence_approvals" },
      () => onChange(),
    )
    .subscribe();
  return () => {
    supabase.removeChannel(channel);
  };
};

/** 학생 화면용: 본인 해당 문장 변동 실시간 구독 */
export const subscribeMyApproval = (
  sentenceId: string,
  userId: string,
  onChange: (row: SentenceApproval) => void,
  assignmentId?: string | null,
) => {
  const channel = supabase
    .channel(`sa_my_${sentenceId}_${Math.random().toString(36).slice(2)}`)
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "sentence_approvals",
        filter: `sentence_id=eq.${sentenceId}`,
      },
      (payload) => {
        const row = (payload.new ?? payload.old) as SentenceApproval;
        if (!row || row.user_id !== userId) return;
        const rowAssignmentId = row.assignment_id ?? null;
        const targetAssignmentId = assignmentId ?? null;
        if (rowAssignmentId !== targetAssignmentId) return;
        onChange(row);
      },
    )
    .subscribe();
  return () => {
    supabase.removeChannel(channel);
  };
};

/** 캘린더용: 특정 사용자/기간 승인 행 일괄 조회 */
export const fetchApprovalsForUserInRange = async (
  userId: string,
  startIso: string,
  endIso: string,
): Promise<SentenceApproval[]> => {
  const { data } = await supabase
    .from("sentence_approvals")
    .select("*")
    .eq("user_id", userId)
    .gte("requested_at", startIso)
    .lt("requested_at", endIso);
  return (data ?? []) as SentenceApproval[];
};
