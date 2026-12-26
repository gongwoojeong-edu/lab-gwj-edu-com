// ============================================================
// PendingApprovals — 선생님 화면: 한글해석 승인 대기 목록
// ============================================================
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { ApprovalAnswerTabs } from "@/components/teacher/ApprovalAnswerTabs";
import { fetchApprovalAnswerClassifications } from "@/lib/approvalAnswerClassificationStore";
import { normalizeAnswerFilter, answerKindLabel, matchesAnswerFilter, type AnswerFilter } from "@/lib/approvalAnswerClassification";
import { setManualCopySuspicion } from "@/lib/manualCopySuspicion";
import { TeacherLayout } from "@/components/teacher/TeacherLayout";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ShieldCheck, Inbox, RefreshCw, PauseCircle, Send, PenLine } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import {
  fetchApprovalsByStatus,
  subscribeAllApprovals,
  type SentenceApproval,
  type ApprovalStatus,
  deleteApprovals,
} from "@/lib/sentenceApprovals";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { addClassReviewBatch } from "@/lib/classReview";
import { TeacherApprovalDialog } from "@/components/learning/TeacherApprovalDialog";
import { AnalysisLabeledText } from "@/components/learning/AnalysisLabeledText";
import { StructuredMemoView } from "@/components/learning/StructuredMemoView";
import type { SentenceToken } from "@/data/sentences";
import type { TranslationAnalysisAnswers } from "@/lib/translationAnalysis";
import { toast } from "@/hooks/use-toast";
import { syncPendingApprovalsCount } from "@/hooks/usePendingApprovalsCount";
import { updatePassageKorean, fetchPassageSource, type PassageSource } from "@/lib/textbooks";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Pencil, Save, X, BookOpen, Trash2, Search, Eye, EyeOff } from "lucide-react";
import { ClassReviewBox } from "@/components/teacher/ClassReviewBox";
import { BulkGoodApprovalDialog } from "@/components/teacher/BulkGoodApprovalDialog";
import { TranslationProcessCheckDialog } from "@/components/teacher/TranslationProcessCheckDialog";
import { BulkProcessCheckDialog } from "@/components/teacher/BulkProcessCheckDialog";
import { fetchProcessCheckSummaries } from "@/lib/translationProcessChecks";
import { TranslationProcessCheckInbox } from "@/components/teacher/TranslationProcessCheckInbox";
import { WeeklySubmissionReview } from "@/components/teacher/WeeklySubmissionReview";
import { AnalysisSkipRequestInbox } from "@/components/teacher/AnalysisSkipRequestInbox";
import { Presentation } from "lucide-react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { fetchHeldTeachers, filterHeldByTeacher, type HeldTeacher } from "@/lib/heldTeachers";
import { useLearningViewer } from "@/hooks/useLearningViewer";
import { canViewHeldApproval, canViewLearningStudent } from "@/lib/learningVisibility";
import { fetchAllPages, fetchInChunks } from "@/lib/paginatedQuery";
import { useAuth } from "@/hooks/useAuth";
import type { TranslationAiReview } from "@/lib/translationAiReview";
import { getTranslationCopySimilarity } from "@/lib/translationCopySuspicion";
import {
  countTranslationCopySuspects,
  countTranslationReviewGroups,
  filterTranslationReviewInbox,
  getTranslationReviewGroup,
  isCopySuspect,
  TRANSLATION_REVIEW_FILTER_LABELS,
  TRANSLATION_REVIEW_GROUP_LABELS,
  type TranslationReviewFilter,
  isOpenCopySuspect,
} from "@/lib/translationReviewInbox";

import {
  fetchAnsweredUnjudgedQuestions,
  judgeTeachingQuestion,
  type TeachingQuestion,
} from "@/lib/teachingQuestions";
import { MessageCircleQuestion, Check } from "lucide-react";

/** 학생이 답한 첨삭 문답 — 선생님 O/X 판정 대기 목록 */
const QnaInbox = ({ onCount }: { onCount: (n: number) => void }) => {
  const [rows, setRows] = useState<TeachingQuestion[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [english, setEnglish] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const list = await fetchAnsweredUnjudgedQuestions();
      setRows(list);
      onCount(list.length);
      const ids = Array.from(new Set(list.map((r) => r.user_id)));
      const codes = Array.from(new Set(list.map((r) => r.sentence_id)));
      if (codes.length) {
        const { data: ps } = await supabase
          .from("textbook_passages")
          .select("code, english")
          .in("code", codes);
        const em: Record<string, string> = {};
        ((ps ?? []) as { code: string; english: string }[]).forEach((p) => (em[p.code] = p.english));
        setEnglish(em);
      }
      if (ids.length) {
        const { data } = await supabase
          .from("student_profiles")
          .select("user_id, student_no, display_name")
          .in("user_id", ids);
        const map: Record<string, string> = {};
        ((data ?? []) as { user_id: string; student_no: string; display_name: string | null }[]).forEach(
          (p) => (map[p.user_id] = `${p.display_name ?? p.student_no} (${p.student_no})`),
        );
        setNames(map);
      }
    } finally {
      setLoading(false);
    }
  }, [onCount]);

  useEffect(() => {
    void load();
  }, [load]);

  const judge = async (id: string, verdict: "correct" | "wrong") => {
    setBusyId(id);
    try {
      await judgeTeachingQuestion(id, verdict);
      // 판정한 건은 바로 빼고 목록은 그대로 둔 채 뒤에서 최신화한다
      setRows((prev) => prev.filter((r) => r.id !== id));
      void load(true).catch(() => toast({ title: "문답 목록을 새로 불러오지 못했어요", description: "새로고침해 주세요.", variant: "destructive" }));
    } catch (e: any) {
      toast({ title: "판정 저장 실패", description: e?.message ?? String(e), variant: "destructive" });
    } finally {
      setBusyId(null);
    }
  };

  if (loading) return <Card className="p-8 text-center text-muted-foreground">불러오는 중...</Card>;
  if (rows.length === 0)
    return (
      <Card className="p-10 text-center text-muted-foreground flex flex-col items-center gap-2">
        <MessageCircleQuestion className="w-8 h-8" />
        <div className="font-semibold">판정할 문답이 없어요</div>
        <div className="text-xs">승인창에서 보낸 질문에 학생이 답하면 이곳에 모입니다.</div>
      </Card>
    );

  return (
    <div className="space-y-3">
      {rows.map((r) => (
        <Card key={r.id} className="p-4 space-y-2">
          <div className="flex items-center gap-2 text-sm flex-wrap">
            <Badge>{names[r.user_id] ?? "학생"}</Badge>
            <span className="font-mono text-xs">{r.sentence_id}</span>
            <span className="text-xs text-muted-foreground">
              {r.answered_at ? new Date(r.answered_at).toLocaleString("ko-KR") : ""}
            </span>
          </div>
          <div className="rounded-md bg-muted/50 px-3 py-2 text-sm leading-snug">
            <div className="text-[11px] text-muted-foreground mb-0.5">원문</div>
            {english[r.sentence_id] ?? "(원문을 불러올 수 없음)"}
          </div>
          <div className="text-sm">
            <span className="text-[11px] font-bold text-muted-foreground mr-1.5">선생님</span>
            <span className="whitespace-pre-wrap font-medium">{r.question}</span>
          </div>
          <div className="text-sm">
            <span className="text-[11px] font-bold text-muted-foreground mr-1.5">학생</span>
            <span className="whitespace-pre-wrap">{r.answer}</span>
          </div>
          <div className="flex gap-2">
            <Button size="sm" disabled={busyId === r.id} onClick={() => judge(r.id, "correct")}>
              <Check className="w-4 h-4 mr-1" /> 정답
            </Button>
            <Button
              size="sm"
              variant="destructive"
              disabled={busyId === r.id}
              onClick={() => judge(r.id, "wrong")}
            >
              <X className="w-4 h-4 mr-1" /> 오답(다시 답하기)
            </Button>
          </div>
        </Card>
      ))}
    </div>
  );
};

interface Row extends SentenceApproval {
  student_no?: string | null;
  display_name?: string | null;
  english?: string | null;
  tokens?: SentenceToken[] | null;
  korean?: string | null;
  translation?: string | null;
  process_check?: "waiting" | "answered" | null;
  /** 해당 문장에 대해 학생이 해석을 제출한 총 횟수 */
  submit_count?: number;
  /** 선생님이 첨삭(메모/보류메모)을 남긴 총 횟수 */
  feedback_count?: number;
  /** 문장 출처(시리즈·권·유닛) */
  source?: PassageSource | null;
  /** 학생 제출 시 저장된 AI 1차 분류 — 최종 승인과는 독립적 */
  aiReview?: Pick<TranslationAiReview, "status" | "reason"> | null;
  /** 정답 해석과의 어순 무관 글자 일치율(0~1) — 복붙 의심 필터·배지 전용 */
  copySimilarity?: number | null;
}



/** 한 번에 그리는 카드 수 — 나머지는 [더 보기]로 */
const PAGE_SIZE = 50;
type ApprovalTab = ApprovalStatus | "qna" | "class" | "weekly" | "analysisSkip" | "processChecks";

const PendingApprovals = () => {
  const { viewerId: effectiveTeacherAuthUserId } = useLearningViewer();
  const { roles } = useAuth();
  // 관리자만 전체 열람. 선생님은 자기 담당 학생(teacher_id) 것만 본다.
  const isAdmin = roles.includes("admin");
  const [heldTeachers, setHeldTeachers] = useState<HeldTeacher[]>([]);
  const [heldFilter, setHeldFilter] = useState("mine");
  const [teachersError, setTeachersError] = useState(false);
  const [teachersReload, setTeachersReload] = useState(0);
  useEffect(() => {
    let alive = true;
    setTeachersError(false);
    fetchHeldTeachers().then(list => { if (alive) setHeldTeachers(list); }).catch(() => {
      if (!alive) return;
      setTeachersError(true);
      toast({ title: "보류함 선생님 목록을 불러오지 못했어요", variant: "destructive" });
    });
    return () => { alive = false; };
  }, [teachersReload]);
  const [rows, setRows] = useState<Row[]>([]);
  const [copyMarkError, setCopyMarkError] = useState<{ id: string; marked: boolean; message: string } | null>(null);
  const copyMarkMutation = useMutation({
    mutationFn: ({ id, marked }: { id: string; marked: boolean }) => setManualCopySuspicion(id, marked),
    onSuccess: (marked, { id }) => {
      setRows(previous => previous.map(row => row.id === id ? { ...row, manual_copy_suspect: marked } : row));
      setCopyMarkError(null);
      toast({ title: marked ? "복붙 의심함에 수동 지정했습니다" : "복붙 의심 수동 지정을 해제했습니다", description: marked ? "승인 상태와 기존 검수 분류는 그대로 유지됩니다." : "자동 판정 대상이면 복붙 의심 표시는 유지됩니다." });
    },
    onError: (error, variables) => {
      const message = error instanceof Error ? error.message : String(error);
      setCopyMarkError({ ...variables, message });
      toast({ title: "복붙 의심 지정 저장 실패", description: message, variant: "destructive" });
    },
  });
  const [analysisByApprovalId, setAnalysisByApprovalId] = useState<Record<string, TranslationAnalysisAnswers>>({});
  const [analysisLoading, setAnalysisLoading] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [analysisRetry, setAnalysisRetry] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [target, setTarget] = useState<Row | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState<ApprovalTab>("pending");
  const [qnaCount, setQnaCount] = useState(0);
  const [analysisSkipCount, setAnalysisSkipCount] = useState(0);
  const [heldCount, setHeldCount] = useState(0);
  const [pendingCount, setPendingCount] = useState(0);



  const startEdit = (row: Row) => {
    setEditingId(row.sentence_id);
    setDraft(row.korean ?? "");
  };
  const cancelEdit = () => {
    setEditingId(null);
    setDraft("");
  };
  const saveEdit = async (sentenceId: string) => {
    const val = draft.trim();
    if (!val) {
      toast({ title: "정답을 입력하세요", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      await updatePassageKorean(sentenceId, val);
      setRows((prev) =>
        prev.map((r) => (r.sentence_id === sentenceId
          ? { ...r, korean: val, copySimilarity: getTranslationCopySimilarity(r.translation, val) }
          : r)),
      );
      toast({ title: "정답이 저장되었습니다" });
      cancelEdit();
    } catch (e: any) {
      toast({ title: "저장 실패", description: e?.message ?? String(e), variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const [deleting, setDeleting] = useState(false);
  const [query, setQuery] = useState("");
  // 목록이 1000건을 넘으면 한 번에 다 그릴 때 화면이 수 초간 멈춘다 —
  // 검색은 입력을 막지 않게 늦춰 반영하고, 카드는 페이지 단위로 그린다.
  const deferredQuery = useDeferredValue(query);
  const [renderLimit, setRenderLimit] = useState(PAGE_SIZE);
  // 여러 건 한꺼번에 삭제 — 현재 검색·필터로 보이는 항목만 대상
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [classTargets, setClassTargets] = useState<Row[] | null>(null);
  const [classTeacherId, setClassTeacherId] = useState("");
  const [classNote, setClassNote] = useState("");
  const [classSaving, setClassSaving] = useState(false);
  const [classSaveError, setClassSaveError] = useState<string | null>(null);
  const [bulkGoodTargets, setBulkGoodTargets] = useState<Row[] | null>(null);
  // 책(시리즈)별 필터 — "level::seriesTitle" 키, "all"은 전체
  const [seriesFilter, setSeriesFilter] = useState("all");
  const [aiReviewFilter, setAiReviewFilter] = useState<TranslationReviewFilter>("all");

  // 프로젝터 프레젠테이션 모드 — 한글해석 정답만 가리기. 학생해석은 항상 표시. 선생님 설정이라 localStorage에 유지.
  const [hideKorean, setHideKorean] = useState<boolean>(() => {
    try {
      return localStorage.getItem("gwjt-approvals-hide-korean") === "1";
    } catch {
      return false;
    }
  });
  const [revealedIds, setRevealedIds] = useState<Set<string>>(new Set());

  const toggleHideKorean = () => {
    setHideKorean((v) => {
      const next = !v;
      try {
        localStorage.setItem("gwjt-approvals-hide-korean", next ? "1" : "0");
      } catch {
        /* noop */
      }
      return next;
    });
    setRevealedIds(new Set());
  };
  const revealRow = (id: string) =>
    setRevealedIds((prev) => {
      const n = new Set(prev);
      n.add(id);
      return n;
    });
  const concealRow = (id: string) =>
    setRevealedIds((prev) => {
      const n = new Set(prev);
      n.delete(id);
      return n;
    });

  const deleteRows = async (ids: string[], label: string) => {
    if (ids.length === 0) return;
    setDeleting(true);
    try {
      await deleteApprovals(ids);
      const gone = new Set(ids);
      setRows((prev) => prev.filter((r) => !gone.has(r.id)));
      setSelectedIds((prev) => new Set([...prev].filter((id) => !gone.has(id))));
      toast({ title: `🗑️ ${label} ${ids.length}건을 삭제했습니다` });
      void load({ silent: true });
    } catch (e: any) {
      toast({ title: "삭제 실패", description: e?.message ?? String(e), variant: "destructive" });
    } finally {
      setDeleting(false);
    }
  };

  /** 진행 중인 불러오기가 있으면 겹쳐 돌리지 않고 끝난 뒤 한 번만 더 돈다. */
  const loadBusyRef = useRef(false);
  const loadQueuedRef = useRef(false);
  const loadRef = useRef<(opts?: { silent?: boolean }) => Promise<void>>(async () => {});
  const tabRef = useRef(tab);
  tabRef.current = tab;
  const load = useCallback(async (opts?: { silent?: boolean }) => {
    if (tab === "qna" || tab === "class" || tab === "weekly" || tab === "analysisSkip" || tab === "processChecks") {
      setLoading(false);
      return;
    }
    if (loadBusyRef.current) {
      loadQueuedRef.current = true;
      return;
    }
    loadBusyRef.current = true;
    // silent: 목록을 그대로 둔 채 뒤에서만 최신화 (승인 직후·실시간 변동)
    if (opts?.silent !== true) setLoading(true);
    try {
      const [rawList, rawOtherList] = await Promise.all([
        fetchApprovalsByStatus(tab),
        fetchApprovalsByStatus(tab === "pending" ? "held" : "pending"),
      ]);

      // 승인 대기는 담당 학생, 보류함은 보류 담당 선생님 기준. 관리자는 전체 열람.
      const allUserIds: string[] = Array.from(
        new Set([...rawList, ...rawOtherList].map((r) => r.user_id)),
      );
      const scopeProfiles = await fetchInChunks(allUserIds, ids => fetchAllPages((from, to) =>
        supabase.from("student_profiles").select("user_id, teacher_id, learning_teacher_ids")
          .in("user_id", ids).order("user_id").range(from, to)));
      const teacherOf = new Map(
        ((scopeProfiles ?? []) as { user_id: string; teacher_id: string | null; learning_teacher_ids: string[] }[]).map(
          (p) => [p.user_id, p],
        ),
      );
      const myId = effectiveTeacherAuthUserId ?? "";
      const scopeRows = <T extends { user_id: string; held_teacher_id?: string | null }>(
        rowsIn: T[],
        status: ApprovalStatus,
      ): T[] => {
        if (isAdmin) return rowsIn;
        if (status === "held") {
          // 보류함은 학생 담당과 무관하게 보류 담당 선생님 기준 — 내 보류함만
          return rowsIn.filter((r) => canViewHeldApproval(r.held_teacher_id, { viewerId: myId, isAdmin }));
        }
        return rowsIn.filter((r) => {
          const t = teacherOf.get(r.user_id);
          return canViewLearningStudent(t?.teacher_id, { viewerId: myId, isAdmin }, t?.learning_teacher_ids);
        });
      };
      const list = scopeRows(rawList, tab);
      const otherList = scopeRows(rawOtherList, tab === "pending" ? "held" : "pending");

      // update counters + 사이드바/헤더 배지와 즉시 동기화 (스코핑 후 건수)
      if (tab === "pending") {
        setPendingCount(list.length);
        setHeldCount(otherList.length);
        syncPendingApprovalsCount(list.length);
      } else {
        setHeldCount(list.length);
        setPendingCount(otherList.length);
        syncPendingApprovalsCount(otherList.length);
      }
      if (tabRef.current !== tab) return; // 그 사이 탭이 바뀌었으면 이전 탭 결과는 버린다
      if (list.length === 0) {
        setRows([]);
        setLoadError(null);
        return;
      }
      const userIds: string[] = Array.from(new Set(list.map((r) => r.user_id)));
      const sentenceIds: string[] = Array.from(new Set(list.map((r) => r.sentence_id)));
      const approvalIds: string[] = list.map((r) => r.id);

      const [profiles, passages, translations, history, units, textbooks, seriesList, aiReviews] = await Promise.all([
        fetchInChunks(userIds, ids => fetchAllPages((from, to) => supabase
          .from("student_profiles").select("user_id, student_no, display_name")
          .in("user_id", ids).order("user_id").range(from, to))),
        fetchInChunks(sentenceIds, ids => fetchAllPages((from, to) => supabase
          .from("textbook_passages").select("code, english, korean, tokens, unit_id, passage_no")
          .in("code", ids).order("id").range(from, to))),
        fetchInChunks(userIds, users => fetchInChunks(sentenceIds, codes => fetchAllPages((from, to) => supabase
          .from("sentence_translations").select("user_id, sentence_id, text, submitted_at")
          .in("user_id", users).in("sentence_id", codes)
          .order("submitted_at", { ascending: false }).order("id").range(from, to)))),
        fetchInChunks(userIds, users => fetchInChunks(sentenceIds, codes => fetchAllPages((from, to) => supabase
          .from("sentence_approvals").select("user_id, sentence_id, attempt_no, memo, held_memo")
          .in("user_id", users).in("sentence_id", codes).order("id").range(from, to)))),
        fetchAllPages((from, to) => supabase.from("textbook_units")
          .select("id, textbook_id, unit_no, title").order("id").range(from, to)),
        fetchAllPages((from, to) => supabase.from("textbooks")
          .select("id, series_id, volume_no, title").order("id").range(from, to)),
        fetchAllPages((from, to) => supabase.from("textbook_series")
          .select("id, level, series_no, title").order("id").range(from, to)),
        fetchInChunks(approvalIds, ids => fetchAllPages((from, to) => supabase
          .from("translation_ai_reviews").select("approval_id, status, reason")
          .in("approval_id", ids).order("approval_id").range(from, to))),
      ]);

      const aiReviewMap = new Map<string, NonNullable<Row["aiReview"]>>(
        (aiReviews ?? []).map((review) => [
          review.approval_id,
          { status: review.status as TranslationAiReview["status"], reason: review.reason },
        ]),
      );
      const pMap = new Map(
        (profiles ?? []).map((p: any) => [p.user_id, p]),
      );
      const sMap = new Map(
        (passages ?? []).map((p: any) => [p.code, p]),
      );
      // 최신 제출(desc 정렬) 기준 첫 항목만 채택 — 마지막 해석이 보이도록
      const tMap = new Map<string, string>();
      (translations ?? []).forEach((t: any) => {
        const key = `${t.user_id}::${t.sentence_id}`;
        if (!tMap.has(key)) tMap.set(key, t.text as string);
      });
      const uMap = new Map((units ?? []).map((u: any) => [u.id, u]));
      const tbMap = new Map((textbooks ?? []).map((t: any) => [t.id, t]));
      const srMap = new Map((seriesList ?? []).map((s: any) => [s.id, s]));
      const sourceByCode = new Map<string, PassageSource | null>();
      (passages ?? []).forEach((p: any) => {
        const unit = uMap.get(p.unit_id);
        const textbook = unit ? tbMap.get(unit.textbook_id) : null;
        const series = textbook ? srMap.get(textbook.series_id) : null;
        sourceByCode.set(p.code, {
          level: series?.level ?? null,
          seriesTitle: series?.title ?? null,
          seriesNo: series?.series_no ?? null,
          textbookTitle: textbook?.title ?? null,
          volumeNo: textbook?.volume_no ?? null,
          unitTitle: unit?.title ?? null,
          unitNo: unit?.unit_no ?? null,
          passageNo: p.passage_no ?? null,
          code: p.code,
        });
      });
      // key -> { submits, feedbacks }

      const cMap = new Map<string, { submits: number; feedbacks: number }>();
      (history ?? []).forEach((h: any) => {
        const key = `${h.user_id}::${h.sentence_id}`;
        const cur = cMap.get(key) ?? { submits: 0, feedbacks: 0 };
        cur.submits = Math.max(cur.submits + 1, Number(h.attempt_no) || 1);
        if ((h.memo ?? "").trim() || (h.held_memo ?? "").trim()) cur.feedbacks += 1;
        cMap.set(key, cur);
      });

      const merged: Row[] = list.map((r) => ({
        ...r,
        student_no: pMap.get(r.user_id)?.student_no ?? null,
        display_name: pMap.get(r.user_id)?.display_name ?? null,
        english: (sMap.get(r.sentence_id) as any)?.english ?? null,
        tokens: ((sMap.get(r.sentence_id) as any)?.tokens ?? null) as SentenceToken[] | null,
        korean: (sMap.get(r.sentence_id) as any)?.korean ?? null,
        translation: tMap.get(`${r.user_id}::${r.sentence_id}`) ?? null,
        submit_count: cMap.get(`${r.user_id}::${r.sentence_id}`)?.submits ?? r.attempt_no ?? 1,
        feedback_count: cMap.get(`${r.user_id}::${r.sentence_id}`)?.feedbacks ?? 0,
        source: sourceByCode.get(r.sentence_id) ?? null,
        aiReview: aiReviewMap.get(r.id) ?? null,
        copySimilarity: getTranslationCopySimilarity(
          tMap.get(`${r.user_id}::${r.sentence_id}`),
          (sMap.get(r.sentence_id) as any)?.korean,
        ),
      }));

      if (tabRef.current !== tab) return;
      setRows(merged);
      setLoadError(null);

    } catch (e: any) {
      setLoadError(e?.message ?? String(e));
      toast({
        title: "승인 대기 목록 불러오기 실패",
        description: e?.message ?? String(e),
        variant: "destructive",
      });
    } finally {
      loadBusyRef.current = false;
      setLoading(false);
      if (loadQueuedRef.current) {
        loadQueuedRef.current = false;
        void loadRef.current({ silent: true });
      }
    }
  }, [tab, isAdmin, effectiveTeacherAuthUserId]);
  loadRef.current = load;

  // 프로젝터 수업 중에는 실시간 새로고침을 멈춘다 (판서가 끊기지 않도록)
  const projectorOpenRef = useRef(false);
  const handleProjectingChange = useCallback((open: boolean) => {
    projectorOpenRef.current = open;
    if (!open) void load(); // 닫힐 때 한 번 최신 상태로 따라잡기
  }, [load]);

  useEffect(() => {
    void load();
    // 학생 제출이 몰릴 때 변동마다 전체를 다시 읽지 않도록 잠깐 모아서 한 번만 조용히 최신화한다.
    let timer: ReturnType<typeof setTimeout> | null = null;
    const unsub = subscribeAllApprovals(() => {
      if (projectorOpenRef.current) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => { timer = null; void loadRef.current({ silent: true }); }, 1200);
    });
    return () => { if (timer) clearTimeout(timer); unsub(); };
  }, [load]);

  // 문답 탭 배지 — 다른 탭에 있어도 개수는 보이도록
  useEffect(() => {
    void fetchAnsweredUnjudgedQuestions().then((list) => setQnaCount(list.length));
  }, [tab]);

  const orphanIds = useMemo(
    () => rows.filter((r) => !r.english?.trim()).map((r) => r.id),
    [rows],
  );

  // 현재 목록에 등장하는 책(시리즈) 목록 — 드롭다운 옵션
  const seriesOptions = useMemo(() => {
    const map = new Map<string, string>();
    rows.forEach((r) => {
      const s = r.source;
      if (!s?.seriesTitle) return;
      const key = `${s.level ?? ""}::${s.seriesTitle}`;
      if (!map.has(key)) map.set(key, [s.level, s.seriesTitle].filter(Boolean).join(" "));
    });
    return Array.from(map.entries())
      .map(([key, label]) => ({ key, label }))
      .sort((a, b) => a.label.localeCompare(b.label, "ko"));
  }, [rows]);

  const [answerParams, setAnswerParams] = useSearchParams();
  const readAnswerFilter = (key: string): AnswerFilter => {
    return normalizeAnswerFilter(answerParams.get(key));
  };
  const answerFilter = readAnswerFilter("answers");
  const setAnswerFilter = (key: string, value: AnswerFilter) => setAnswerParams(previous => {
    const next = new URLSearchParams(previous);
    next.delete("referents"); next.delete("punctuation");
    if (value === "all") next.delete(key); else next.set(key, value);
    return next;
  }, { replace: true });
  // 해석 과정 질문 상태: 답변한 복붙 의심 제출은 양호함(승인가능 판단)으로 옮긴다.
  const checkSummaries = useQuery({
    queryKey: ["translation-process-check", "summaries", effectiveTeacherAuthUserId],
    queryFn: fetchProcessCheckSummaries,
    enabled: tab === "pending",
    retry: false,
    refetchInterval: 30_000,
  });
  const checkedRows = useMemo<Row[]>(() => rows.map(row => {
    const summary = checkSummaries.data?.[row.id];
    return summary ? { ...row, process_check: summary.state } : row;
  }), [rows, checkSummaries.data]);
  const [bulkCheckTargets, setBulkCheckTargets] = useState<Row[] | null>(null);
  const goodRows = useMemo(() => filterTranslationReviewInbox(checkedRows, "looks_good"), [checkedRows]);
  const answerGroups = useQuery({
    queryKey: ["approval-answer-classifications", effectiveTeacherAuthUserId, isAdmin, goodRows],
    enabled: tab === "pending" && aiReviewFilter === "looks_good" && goodRows.length > 0,
    queryFn: () => fetchApprovalAnswerClassifications(goodRows),
    retry: false,
  });
  const classifiedGoodRows = goodRows.filter(row => answerGroups.data?.[row.id]);
  const answerValues = classifiedGoodRows.map(row => answerGroups.data![row.id]);
  const answerOpenCopySuspects = classifiedGoodRows.map(isOpenCopySuspect);

  const aiReviewCounts = useMemo(() => countTranslationReviewGroups(checkedRows), [checkedRows]);
  const copySuspectCount = useMemo(() => countTranslationCopySuspects(checkedRows), [checkedRows]);

  const filteredRows = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    // 보류함: 관리자는 드롭다운으로 범위 선택, 선생님은 load 단계에서 이미 내 보류함만 스코핑됨
    let scoped =
      tab === "held" && isAdmin
        ? filterHeldByTeacher(checkedRows, heldFilter === "mine" ? effectiveTeacherAuthUserId ?? "" : heldFilter)
        : checkedRows;
    if (tab === "pending") scoped = filterTranslationReviewInbox(scoped, aiReviewFilter);
    if (tab === "pending" && aiReviewFilter === "looks_good") {
      scoped = scoped.filter(row => matchesAnswerFilter(answerGroups.data?.[row.id], answerFilter, isOpenCopySuspect(row)));
    }
    if (seriesFilter !== "all") {
      scoped = scoped.filter(
        (r) => r.source?.seriesTitle && `${r.source.level ?? ""}::${r.source.seriesTitle}` === seriesFilter,
      );
    }
    if (!q) return scoped;
    return scoped.filter(
      (r) =>
        (r.display_name ?? "").toLowerCase().includes(q) ||
        (r.student_no ?? "").toLowerCase().includes(q) ||
        r.sentence_id.toLowerCase().includes(q),
    );
  }, [checkedRows, deferredQuery, seriesFilter, aiReviewFilter, tab, heldFilter, effectiveTeacherAuthUserId, isAdmin, answerGroups.data, answerFilter]);

  // 검색어·AI 검수함·책·탭이 바뀌면 다시 첫 페이지부터
  useEffect(() => { setRenderLimit(PAGE_SIZE); }, [deferredQuery, aiReviewFilter, seriesFilter, tab, heldFilter, answerFilter]);
  const renderedRows = useMemo(() => filteredRows.slice(0, renderLimit), [filteredRows, renderLimit]);

  // 대기 전체의 분석을 한꺼번에 읽으면 다시 느려지므로 화면에 보이는 카드만 불러온다.
  useEffect(() => {
    const targets = renderedRows.filter((row) => row.english?.trim() && analysisByApprovalId[row.id] === undefined);
    setAnalysisError(null);
    if (targets.length === 0 || tab === "qna" || tab === "class" || tab === "weekly" || tab === "analysisSkip" || tab === "processChecks") {
      setAnalysisLoading(false);
      return;
    }
    let alive = true;
    setAnalysisLoading(true);
    const userIds = Array.from(new Set(targets.map((row) => row.user_id)));
    const sentenceIds = Array.from(new Set(targets.map((row) => row.sentence_id)));
    fetchInChunks(userIds, users => fetchInChunks(sentenceIds, codes => fetchAllPages((from, to) => supabase
      .from("owner_progress")
      .select("user_id, sentence_id, owner_id, progress")
      .in("user_id", users).in("sentence_id", codes).eq("completed", true)
      .order("id").range(from, to))))
      .then((progressRows) => {
        if (!alive) return;
        const byPair = new Map<string, TranslationAnalysisAnswers>();
        (progressRows ?? []).forEach((item: any) => {
          if (!item.progress || typeof item.progress !== "object") return;
          const key = `${item.user_id}::${item.sentence_id}`;
          const answers = byPair.get(key) ?? {};
          answers[item.owner_id] = item.progress as TranslationAnalysisAnswers[string];
          byPair.set(key, answers);
        });
        const next: Record<string, TranslationAnalysisAnswers> = {};
        targets.forEach((row) => {
          next[row.id] = byPair.get(`${row.user_id}::${row.sentence_id}`) ?? {};
        });
        setAnalysisByApprovalId((prev) => ({ ...prev, ...next }));
      })
      .catch((error: any) => {
        if (!alive) return;
        const message = error?.message ?? String(error);
        setAnalysisError(message);
        toast({ title: "학생 분석을 불러오지 못했어요", description: message, variant: "destructive" });
      })
      .finally(() => { if (alive) setAnalysisLoading(false); });
    return () => { alive = false; };
  }, [renderedRows, tab, analysisByApprovalId, analysisRetry]);

  const searchPending = query !== deferredQuery;
  useEffect(() => { setSelectedIds(new Set()); }, [tab, aiReviewFilter, answerFilter]);
  useEffect(() => {
    if (tab !== "pending") setAiReviewFilter("all");
  }, [tab]);
  const selectedVisibleIds = useMemo(
    () => filteredRows.filter((r) => selectedIds.has(r.id)).map((r) => r.id),
    [filteredRows, selectedIds],
  );
  const allVisibleSelected = filteredRows.length > 0 && selectedVisibleIds.length === filteredRows.length;
  const toggleSelected = (id: string) =>
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  const toggleAllVisible = () =>
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) filteredRows.forEach((r) => next.delete(r.id));
      else filteredRows.forEach((r) => next.add(r.id));
      return next;
    });

  const countLabel = useMemo(
    () => tab === "analysisSkip" ? `${analysisSkipCount}건 대기` : `${filteredRows.length}건 ${tab === "held" ? "보류" : "대기"}`,
    [analysisSkipCount, filteredRows.length, tab],
  );

  const openClassDialog = () => {
    setClassTargets(filteredRows.filter(r => selectedIds.has(r.id)));
    let preferred = effectiveTeacherAuthUserId ?? "";
    try { preferred = localStorage.getItem("gwjt_last_class_review_teacher_id") || preferred; } catch { /* optional preference */ }
    setClassTeacherId(heldTeachers.some(t => t.id === preferred) ? preferred : heldTeachers[0]?.id ?? "");
    setClassNote("");
    setClassSaveError(null);
  };
  const saveClassTargets = async () => {
    if (!classTargets?.length || !heldTeachers.some(t => t.id === classTeacherId) || classSaving) return;
    setClassSaving(true);
    setClassSaveError(null);
    try {
      // One mark per student/sentence: retain the newest of the selected submissions, never an unselected round.
      const targets = [...classTargets].sort((a, b) => a.requested_at.localeCompare(b.requested_at) || a.attempt_no - b.attempt_no);
      const count = await addClassReviewBatch(targets.map(r => ({
        sentenceId: r.sentence_id, userId: r.user_id, approvalId: r.id, coachMemo: r.held_memo || r.memo,
      })), classTeacherId, classNote);
      try { localStorage.setItem("gwjt_last_class_review_teacher_id", classTeacherId); } catch { /* optional preference */ }
      const ids = new Set(classTargets.map(r => r.id));
      setSelectedIds(prev => new Set([...prev].filter(id => !ids.has(id))));
      setClassTargets(null);
      if (tab === "pending") setRows(prev => prev.filter(r => !ids.has(r.id)));
      toast({ title: `${heldTeachers.find(t => t.id === classTeacherId)?.name ?? "선생님"} 수업 자료함에 ${count}건을 담았어요` });
      void load({ silent: true });
    } catch (e) {
      const message = e && typeof e === "object" && "message" in e ? String(e.message) : String(e);
      setClassSaveError(message);
      toast({ title: "수업 자료함에 담지 못했어요", description: message, variant: "destructive" });
      // A large batch may have saved earlier chunks; refresh without discarding the retry targets.
      void load({ silent: true });
    } finally { setClassSaving(false); }
  };

  return (
    <TeacherLayout>
      <div className="p-6 space-y-4 max-w-5xl mx-auto">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-6 h-6 text-primary" />
            <h1 className="text-2xl font-bold">{tab === "weekly" ? "학생 주간 제출 검토" : tab === "analysisSkip" ? "분석 검토·스킵 요청" : "한글해석 승인 대기"}</h1>
            {tab !== "weekly" && <Badge variant="secondary">{countLabel}</Badge>}
          </div>
          <div className={tab === "weekly" || tab === "analysisSkip" || tab === "processChecks" ? "hidden" : "flex items-center gap-2"}>
            {orphanIds.length > 0 && (
              <Button
                variant="outline"
                size="sm"
                className="text-destructive border-destructive/40 hover:bg-destructive/10"
                disabled={deleting}
                onClick={() => {
                  if (
                    window.confirm(
                      `원문이 사라진 항목 ${orphanIds.length}건을 삭제할까요? (지문 삭제·합치기로 남은 찌꺼기)`,
                    )
                  )
                    void deleteRows(orphanIds, "원문 없는 항목");
                }}
              >
                <Trash2 className="w-4 h-4 mr-1" />
                원문 없는 항목 {orphanIds.length}건 삭제
              </Button>
            )}
            <Button
              variant={hideKorean ? "default" : "outline"}
              size="sm"
              className="h-9 w-9 p-0"
              onClick={toggleHideKorean}
              title={
                hideKorean
                  ? "한글해석 정답이 가려져 있어요 — 누르면 모두 보입니다"
                  : "한글해석 정답 가리기"
              }
              aria-label={hideKorean ? "정답 가림 해제" : "한글해석 정답 가리기"}
            >
              {hideKorean ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </Button>

            <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
              <RefreshCw className={loading ? "w-4 h-4 mr-1 animate-spin" : "w-4 h-4 mr-1"} />
              새로고침
            </Button>
          </div>
        </div>

        {tab !== "weekly" && tab !== "analysisSkip" && tab !== "processChecks" && loadError && <div role="alert" className="flex items-center gap-2 text-sm text-destructive">
          목록을 모두 불러오지 못했습니다. 이전 표시를 유지하고 있습니다.
          <Button size="sm" variant="outline" disabled={loading} onClick={() => void load()}>다시 불러오기</Button>
        </div>}
        <Tabs value={tab} onValueChange={(v) => setTab(v as ApprovalTab)}>
          <TabsList className="h-auto flex flex-wrap justify-start gap-1">
            <TabsTrigger value="pending" className="gap-2">
              대기
              <Badge variant="secondary" className="h-5 px-1.5">{pendingCount}</Badge>
            </TabsTrigger>
            <TabsTrigger value="held" className="gap-2">
              <PauseCircle className="w-3.5 h-3.5" /> 보류
              <Badge variant="secondary" className="h-5 px-1.5">{heldCount}</Badge>
            </TabsTrigger>
            <TabsTrigger value="class" className="gap-2">
              <Presentation className="w-3.5 h-3.5" /> 수업 자료함
            </TabsTrigger>
            <TabsTrigger value="qna" className="gap-2">
              <MessageCircleQuestion className="w-3.5 h-3.5" /> 문답
              <Badge variant="secondary" className="h-5 px-1.5">{qnaCount}</Badge>
            </TabsTrigger>
            <TabsTrigger value="analysisSkip" className="gap-2">
              <Send className="w-3.5 h-3.5" /> 분석 검토·스킵
              <Badge variant="secondary" className="h-5 px-1.5">{analysisSkipCount}</Badge>
            </TabsTrigger>
            <TabsTrigger value="processChecks" className="gap-2">해석 과정 확인함</TabsTrigger>
            <TabsTrigger value="weekly" className="gap-2">
              <Send className="w-3.5 h-3.5" /> 주간 제출
            </TabsTrigger>
          </TabsList>
        </Tabs>

        {tab === "weekly" && <WeeklySubmissionReview viewerId={effectiveTeacherAuthUserId ?? null} isAdmin={isAdmin} onOpenPending={(studentNo) => { setQuery(studentNo); setSeriesFilter("all"); setAiReviewFilter("all"); setTab("pending"); }} />}

        {tab === "pending" && (
          <div className="space-y-1.5" aria-label="검수 필터 선택">
            <div className="text-xs font-semibold text-muted-foreground">검수 필터</div>
            <Tabs value={aiReviewFilter} onValueChange={(value) => setAiReviewFilter(value as TranslationReviewFilter)}>
              <TabsList className="grid h-auto w-full grid-cols-2 gap-1 sm:grid-cols-3 lg:grid-cols-6">
                <TabsTrigger value="all" className="gap-1.5">전체 <Badge variant="secondary">{rows.length}</Badge></TabsTrigger>
                <TabsTrigger value="needs_review" className="gap-1.5">검토 필요 <Badge variant="secondary">{aiReviewCounts.needs_review}</Badge></TabsTrigger>
                <TabsTrigger value="looks_good" className="gap-1.5">대체로 양호 <Badge variant="secondary">{aiReviewCounts.looks_good}</Badge></TabsTrigger>
                <TabsTrigger value="uncertain" className="gap-1.5">판단 불가 <Badge variant="secondary">{aiReviewCounts.uncertain}</Badge></TabsTrigger>
                <TabsTrigger value="unreviewed" className="gap-1.5">미검수 <Badge variant="secondary">{aiReviewCounts.unreviewed}</Badge></TabsTrigger>
                <TabsTrigger value="copy_suspect" className="gap-1.5">복붙 의심 <Badge variant="secondary">{copySuspectCount}</Badge></TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
        )}

        {tab === "pending" && aiReviewFilter === "copy_suspect" && <p className="text-xs text-muted-foreground rounded-md border p-3">
          복붙 의심은 복사를 확정하는 표시가 아닙니다. 제출을 선택해 ‘해석 과정 질문’을 한꺼번에 보낼 수 있고, 학생이 답하면 이 함에서 빠져 대체로 양호 → 승인가능으로 이동합니다. 선생님이 직접 확인한 제출은 바로 승인(잘함)으로 처리할 수도 있습니다.
        </p>}
        {tab === "pending" && checkSummaries.isError && <div role="alert" className="flex items-center gap-2 text-sm text-destructive">해석 과정 질문 상태를 불러오지 못했습니다. 답변한 문장이 복붙 의심함에 남아 보일 수 있습니다.
          <Button size="sm" variant="outline" onClick={() => void checkSummaries.refetch()}>질문 상태 다시 불러오기</Button>
        </div>}

        {tab === "pending" && aiReviewFilter === "looks_good" && <div className="space-y-3 rounded-md border p-3">
          <ApprovalAnswerTabs label="지시어·문장부호" values={answerValues} openCopySuspects={answerOpenCopySuspects} value={answerFilter} onChange={value => setAnswerFilter("answers", value)} />
          <p className="text-xs text-muted-foreground">승인가능: 한글해석이 대체로 양호하고, 지시어·문장부호는 모두 정답이거나 확인할 대상이 없는 문장입니다. 검토필요: 지시어·문장부호에 오답, 답안 누락 또는 미판정·판단 불가가 있는 문장입니다. 복붙 의심 문장은 학생이 해석 과정 질문에 답한 뒤에 승인가능으로 들어옵니다. 최종 승인은 선생님이 판단합니다.</p>
          {answerGroups.isFetching && <div role="status" className="text-xs text-muted-foreground">지시어·문장부호 분류를 불러오는 중…</div>}
          {answerGroups.isError && <div role="alert" className="flex items-center gap-2 text-sm text-destructive">지시어·문장부호 분류를 불러오지 못했습니다.
            <Button size="sm" variant="outline" onClick={() => void answerGroups.refetch()}>분류 다시 불러오기</Button>
          </div>}
        </div>}

        {tab === "held" && isAdmin && <div className="flex gap-2 items-center flex-wrap">
          <Select value={heldFilter} onValueChange={setHeldFilter}>
            <SelectTrigger className="w-56" aria-label="선생님별 보류함"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="mine">내 보류함</SelectItem>
              <SelectItem value="all">전체 보류함</SelectItem>
              <SelectItem value="unassigned">담당 미지정</SelectItem>
              {heldTeachers.map(t => <SelectItem key={t.id} value={t.id}>{t.name} 보류함</SelectItem>)}
            </SelectContent>
          </Select>
          {teachersError && <div role="alert" className="flex items-center gap-2 text-sm text-destructive">선생님 목록을 불러오지 못했습니다.
            <Button size="sm" variant="outline" onClick={() => setTeachersReload(n => n + 1)}>다시 불러오기</Button>
          </div>}
        </div>}

        {tab !== "qna" && tab !== "class" && tab !== "weekly" && tab !== "analysisSkip" && tab !== "processChecks" && (
          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative max-w-xs">
              <Search className="absolute left-2.5 top-2.5 w-4 h-4 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="학생 이름 · 번호 · 문장코드 검색"
                className="pl-9"
              />
            </div>
            <Select value={seriesFilter} onValueChange={setSeriesFilter}>
              <SelectTrigger className="w-64" aria-label="책별로 보기">
                <BookOpen className="w-4 h-4 mr-1.5 text-muted-foreground" />
                <SelectValue placeholder="책별로 보기" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">모든 책</SelectItem>
                {seriesOptions.map((o) => (
                  <SelectItem key={o.key} value={o.key}>{o.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}


        <p className={tab === "weekly" || tab === "processChecks" ? "hidden" : "text-sm text-muted-foreground"}>
          {tab === "class"
            ? "다음 수업에서 함께 볼 문장입니다. 시리즈로 골라 체크한 뒤 [프로젝터로 보기]를 누르세요."
            : tab === "qna"
            ? "승인창에서 보낸 질문에 학생이 답한 내용입니다. 학생은 답하기 전에는 다음 문장으로 넘어가지 못합니다."
            : tab === "analysisSkip"
            ? "학생의 분석 이의제기와 스킵 요청을 검토합니다. 검토 완료는 다시 분석, 스킵 승인은 한글 해석으로 이어집니다."
            : tab === "held"
            ? "지금 판정하지 않고 보류해둔 문장입니다. 카드의 [승인하기]를 눌러 상세한 첨삭 메모와 함께 최종 평가를 남기세요."
            : (<>학생이 제출한 한글해석을 확인하고 <b>매우잘함/잘함/보통/미흡/재학습</b> 중 하나로 평가하거나, 지금 판정하기 어렵다면 <b>보류</b>로 넘겨두세요.</>)}
        </p>

        {tab === "processChecks" && <TranslationProcessCheckInbox />}
        {tab === "qna" && <QnaInbox onCount={setQnaCount} />}
        <div className={tab === "analysisSkip" ? "block" : "hidden"}>
          <AnalysisSkipRequestInbox onCount={setAnalysisSkipCount} />
        </div>
        {tab === "class" && <ClassReviewBox isAdmin={isAdmin} viewerId={effectiveTeacherAuthUserId ?? null} teachers={heldTeachers} onProjectingChange={handleProjectingChange} />}

        {tab !== "qna" && tab !== "class" && tab !== "weekly" && tab !== "analysisSkip" && tab !== "processChecks" && loading && rows.length === 0 && (
          <Card className="p-8 text-center text-muted-foreground">불러오는 중...</Card>
        )}

        {tab !== "qna" && tab !== "class" && tab !== "weekly" && tab !== "analysisSkip" && tab !== "processChecks" && !loading && !(aiReviewFilter === "looks_good" && (answerGroups.isFetching || answerGroups.isError)) && filteredRows.length === 0 && rows.length > 0 && (
          <Card className="p-8 text-center text-muted-foreground">
            {tab === "pending" && aiReviewFilter === "looks_good" && answerFilter !== "all"
              ? "선택한 지시어·문장부호 분류에 해당하는 제출이 없어요."
              : query
              ? `“${query}”에 해당하는 항목이 없어요.`
              : aiReviewFilter !== "all" && tab === "pending"
                ? `‘${TRANSLATION_REVIEW_FILTER_LABELS[aiReviewFilter]}’에 해당하는 항목이 없어요.`
                : "선택한 책에 해당하는 항목이 없어요."}
          </Card>
        )}

        {tab !== "qna" && tab !== "class" && tab !== "weekly" && tab !== "analysisSkip" && tab !== "processChecks" && !loading && rows.length === 0 && (
          <Card className="p-10 text-center text-muted-foreground flex flex-col items-center gap-2">
            <Inbox className="w-8 h-8" />
            <div className="font-semibold">
              {tab === "held" ? "보류된 문장이 없어요" : "대기 중인 승인 요청이 없어요"}
            </div>
            <div className="text-xs">
              {tab === "held"
                ? "승인 팝업에서 [보류] 버튼을 누르면 이곳에 모입니다."
                : "학생이 한글해석을 제출하면 이곳에 표시됩니다."}
            </div>
          </Card>
        )}

        {analysisError && (
          <div role="alert" className="flex items-center justify-between gap-2 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
            <span>학생 분석을 불러오지 못했어요. 원문과 해석은 그대로 볼 수 있습니다.</span>
            <Button variant="outline" size="sm" disabled={analysisLoading} onClick={() => setAnalysisRetry((n) => n + 1)}>
              {analysisLoading ? "불러오는 중…" : "분석 다시 불러오기"}
            </Button>
          </div>
        )}

        {tab !== "qna" && tab !== "class" && tab !== "weekly" && tab !== "analysisSkip" && tab !== "processChecks" && filteredRows.length > 0 && (
          <div className="sticky top-0 z-10 flex items-center justify-between gap-2 flex-wrap rounded-md border bg-background/95 backdrop-blur px-3 py-2">
            <label className="flex items-center gap-2 text-sm cursor-pointer select-none">
              <Checkbox checked={allVisibleSelected} onCheckedChange={toggleAllVisible} aria-label="보이는 항목 전체 선택" />
              {allVisibleSelected ? "전체 선택 해제" : `보이는 ${filteredRows.length}건 전체 선택`}
            </label>
            <div className="flex items-center gap-2 flex-wrap">
              {selectedVisibleIds.length > 0 && (
                <Button variant="ghost" size="sm" onClick={() => setSelectedIds(new Set())}>
                  선택 해제
                </Button>
              )}
              {tab === "pending" && <Button size="sm" variant="outline"
                disabled={loading || deleting || classSaving || selectedVisibleIds.length === 0}
                onClick={openClassDialog}>
                <Presentation className="w-4 h-4 mr-1" />
                선택 수업자료로{selectedVisibleIds.length > 0 ? ` (${selectedVisibleIds.length}건)` : ""}
              </Button>}
              {tab === "pending" && aiReviewFilter === "copy_suspect" && (
                <Button
                  size="sm" variant="outline"
                  disabled={loading || deleting || classSaving || selectedVisibleIds.length === 0}
                  onClick={() => setBulkCheckTargets(filteredRows.filter((row) => selectedIds.has(row.id)))}
                >
                  <Send className="w-4 h-4 mr-1" />
                  해석 과정 질문{selectedVisibleIds.length > 0 ? ` (${selectedVisibleIds.length}건)` : ""}
                </Button>
              )}
              {tab === "pending" && (aiReviewFilter === "looks_good" || aiReviewFilter === "copy_suspect") && (
                <Button
                  size="sm"
                  data-testid="open-bulk-good-approval"
                  disabled={loading || deleting || classSaving || selectedVisibleIds.length === 0}
                  onClick={() => setBulkGoodTargets(filteredRows.filter((row) => selectedIds.has(row.id)))}
                >
                  <ShieldCheck className="w-4 h-4 mr-1" />
                  승인(잘함){selectedVisibleIds.length > 0 ? ` (${selectedVisibleIds.length}건)` : ""}
                </Button>
              )}
              <Button
                variant="destructive"
                size="sm"
                disabled={deleting || selectedVisibleIds.length === 0}
                onClick={() => {
                  if (window.confirm(`선택한 ${selectedVisibleIds.length}건을 삭제할까요? 되돌릴 수 없습니다.`))
                    void deleteRows(selectedVisibleIds, "선택한 항목");
                }}
              >
                <Trash2 className="w-4 h-4 mr-1" />
                선택 삭제{selectedVisibleIds.length > 0 ? ` (${selectedVisibleIds.length}건)` : ""}
              </Button>
            </div>
          </div>
        )}

        {copyMarkError && <div role="alert" className="flex items-center gap-2 rounded-md border border-destructive/50 p-3 text-sm text-destructive">
          복붙 의심 지정을 저장하지 못했습니다. {copyMarkError.message}
          <Button size="sm" variant="outline" disabled={copyMarkMutation.isPending} onClick={() => copyMarkMutation.mutate({ id: copyMarkError.id, marked: copyMarkError.marked })}>다시 저장</Button>
        </div>}
        <div className={`space-y-3 transition-opacity ${searchPending ? "opacity-50" : ""}`} aria-busy={searchPending}>
          {(tab === "qna" || tab === "class" || tab === "weekly" || tab === "analysisSkip" || tab === "processChecks" ? [] : renderedRows).map((row) => {
            // 가림 모드: 이 행의 한글해석 정답이 현재 가려져 있는가
            const concealed =
              hideKorean &&
              editingId !== row.sentence_id &&
              !revealedIds.has(row.id) &&
              !!row.korean?.trim();
            // 배지는 실제 AI 검수 결과만 보여준다(답변 후 양호함 이동과 구분).
            const aiReviewGroup = getTranslationReviewGroup({ aiReview: row.aiReview });
            const checkSummary = checkSummaries.data?.[row.id];
            return (
            <Card key={row.id} data-testid="approval-card" className={`p-4 space-y-3 ${selectedIds.has(row.id) ? "ring-2 ring-primary/50" : ""}`}>

              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 text-sm flex-wrap">
                  <Checkbox
                    checked={selectedIds.has(row.id)}
                    onCheckedChange={() => toggleSelected(row.id)}
                    aria-label={`${row.display_name ?? row.student_no ?? "학생"} ${row.sentence_id} 선택`}
                  />
                  <Badge>{row.student_no ?? "-"}</Badge>
                  <span className="font-semibold">{row.display_name ?? "이름 없음"}</span>
                  <span className="text-muted-foreground">·</span>
                  <span className="font-mono text-xs">{row.sentence_id}</span>
                  {row.source && (
                    <span
                      className="inline-flex items-center gap-1 text-xs text-muted-foreground bg-muted px-1.5 py-0.5 rounded"
                      title="문장 출처"
                    >
                      <BookOpen className="w-3 h-3" />
                      {[
                        row.source.level,
                        row.source.seriesTitle,
                        row.source.textbookTitle,
                        row.source.volumeNo ? `${row.source.volumeNo}권` : null,
                        row.source.unitTitle,
                        row.source.unitNo ? `유닛 ${row.source.unitNo}` : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  )}
                  <span className="text-muted-foreground">·</span>
                  <span className="text-xs text-muted-foreground">

                    {new Date(row.requested_at).toLocaleString("ko-KR")}
                  </span>
                  {row.attempt_no > 1 && (
                    <Badge variant="outline" className="text-[10px]">
                      {row.attempt_no}회차
                    </Badge>
                  )}
                  <Badge
                    variant={aiReviewGroup === "needs_review" ? "destructive" : aiReviewGroup === "looks_good" ? "secondary" : "outline"}
                    className="text-[10px]"
                    title={row.aiReview?.reason ?? "학생 제출 시 자동 분류된 결과이며, 최종 승인은 선생님이 합니다."}
                  >
                    AI {TRANSLATION_REVIEW_GROUP_LABELS[aiReviewGroup]}
                  </Badge>
                  {tab === "pending" && aiReviewFilter === "looks_good" && answerGroups.data?.[row.id] && <>
                    <Badge variant={answerGroups.data[row.id].referents === "wrong" ? "destructive" : "outline"}>{answerKindLabel("지시어", answerGroups.data[row.id].referents)}</Badge>
                    <Badge variant={answerGroups.data[row.id].punctuation === "wrong" ? "destructive" : "outline"}>{answerKindLabel("문장부호", answerGroups.data[row.id].punctuation)}</Badge>
                  </>}
                  {isCopySuspect(row) && (
                    <Badge
                      variant="outline"
                      className="text-[10px] border-destructive/50 text-destructive"
                      title={row.manual_copy_suspect ? "선생님이 수동으로 지정했습니다. 수동 지정은 재학습 제출에도 가능합니다." : `첫 학습 해석이 어순과 관계없이 정답과 ${Math.round((row.copySimilarity ?? 0) * 100)}% 일치합니다. 코칭 후 재학습은 자동 판정에서 제외하며, 최종 판단은 선생님이 합니다.`}
                    >
                      복붙 의심 · {row.manual_copy_suspect ? "수동" : `${Math.round((row.copySimilarity ?? 0) * 100)}%`}
                    </Badge>
                  )}
                  {checkSummary && <Badge variant={checkSummary.state === "answered" ? "secondary" : "outline"} className="text-[10px]">
                    {checkSummary.state === "answered" ? "해석 과정 답변 완료" : "해석 과정 응답 대기"}
                  </Badge>}
                  {checkSummary?.state === "answered" && <p className="basis-full text-xs text-muted-foreground" data-testid="process-check-answer">
                    학생 답변: {checkSummary.answers.join(" / ")}{checkSummary.note ? ` · 추가 설명: ${checkSummary.note}` : ""}
                  </p>}
                  <Badge
                    variant="outline"
                    className="text-[10px] border-sky-500/50 text-sky-700 dark:text-sky-300"
                    title="학생이 이 문장의 해석을 제출한 횟수"
                  >
                    <Send className="w-3 h-3 mr-0.5" />제출 {row.submit_count ?? 1}회
                  </Badge>
                  <Badge
                    variant="outline"
                    className="text-[10px] border-violet-500/50 text-violet-700 dark:text-violet-300"
                    title="선생님이 첨삭 메모를 남긴 횟수"
                  >
                    <PenLine className="w-3 h-3 mr-0.5" />첨삭 {row.feedback_count ?? 0}회
                  </Badge>

                  {row.status === "held" && (
                    <Badge className="bg-amber-500 text-white border-amber-600 text-[10px]">
                      <PauseCircle className="w-3 h-3 mr-0.5" />보류중
                      {row.held_at && (
                        <span className="ml-1 opacity-90">· {new Date(row.held_at).toLocaleString("ko-KR")}</span>
                      )}
                    </Badge>
                  )}
                  {row.status === "held" && <Badge variant="outline">담당: {heldTeachers.find(t => t.id === row.held_teacher_id)?.name ?? (row.held_teacher_id ? "선생님" : "미지정")}</Badge>}
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <TranslationProcessCheckDialog approvalId={row.id} studentId={row.user_id} studentName={row.display_name ?? row.student_no ?? "학생"} canSend={isCopySuspect(row)} />
                  {row.status === "pending" && <Button
                    size="sm" variant="outline" disabled={copyMarkMutation.isPending}
                    onClick={() => copyMarkMutation.mutate({ id: row.id, marked: !row.manual_copy_suspect })}
                    title={row.manual_copy_suspect ? "수동 지정만 해제합니다. 자동 판정 대상이면 표시는 유지됩니다." : "선생님 판단으로 복붙 의심함에 추가합니다. 재학습 제출도 가능합니다."}
                  >
                    {copyMarkMutation.isPending && copyMarkMutation.variables?.id === row.id ? "저장 중…" : row.manual_copy_suspect ? "수동 지정 해제" : "복붙 의심으로"}
                  </Button>}
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => startEdit(row)}
                    disabled={editingId === row.sentence_id}
                  >
                    <Pencil className="w-4 h-4 mr-1" /> {row.korean?.trim() ? "정답 수정" : "정답입력"}
                  </Button>
                  <Button size="sm" onClick={() => setTarget(row)}>
                    <ShieldCheck className="w-4 h-4 mr-1" /> {row.status === "held" ? "첨삭·최종승인" : "승인하기"}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-destructive hover:text-destructive hover:bg-destructive/10"
                    disabled={deleting}
                    title="이 요청을 목록에서 삭제"
                    onClick={() => {
                      if (window.confirm("이 승인 요청을 삭제할까요? 되돌릴 수 없습니다."))
                        void deleteRows([row.id], "승인 요청");
                    }}
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              </div>

              {row.aiReview?.reason && (
                <div className="rounded-md border bg-muted/30 px-3 py-2 text-xs leading-relaxed">
                  <span className="font-semibold">AI 1차 검수 · {TRANSLATION_REVIEW_GROUP_LABELS[aiReviewGroup]}</span>
                  <span className="text-muted-foreground"> — {row.aiReview.reason}</span>
                </div>
              )}

              {row.status === "held" && row.held_memo && (
                <div className="text-xs text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-md px-3 py-2">
                  <div className="font-semibold mb-1">임시 메모</div>
                  <StructuredMemoView memo={row.held_memo} />
                </div>
              )}

              <div className="grid md:grid-cols-3 gap-3 text-sm">
                <div className="border rounded-md p-3 bg-muted/30">
                  <div className="text-[11px] text-muted-foreground mb-1">
                    원문 · 학생 분석(SVOC·어법번호)
                    {analysisLoading && <span className="ml-1">· 불러오는 중…</span>}
                  </div>
                  {row.english ? (
                    <AnalysisLabeledText
                      english={row.english}
                      tokens={row.tokens}
                      answers={analysisByApprovalId[row.id]}
                      className="leading-snug"
                    />
                  ) : "(원문을 불러올 수 없음)"}
                </div>
                <div className="border rounded-md p-3 bg-primary/5 border-primary/30">
                  <div className="text-[11px] text-primary mb-1 font-semibold flex items-center justify-between gap-2">
                    {concealed ? null : <span>한글해석 정답</span>}
                    <span className="flex items-center gap-1 ml-auto">
                      {!concealed && editingId !== row.sentence_id && row.korean?.trim() && (

                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-6 px-2 text-[11px]"
                          onClick={() => startEdit(row)}
                        >
                          <Pencil className="w-3 h-3 mr-1" /> 수정
                        </Button>
                      )}
                      {hideKorean && editingId !== row.sentence_id && row.korean?.trim() && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-6 w-6 p-0"
                          title={revealedIds.has(row.id) ? "정답 가리기" : "정답 보기"}
                          aria-label={revealedIds.has(row.id) ? "정답 가리기" : "정답 보기"}
                          onClick={() =>
                            revealedIds.has(row.id) ? concealRow(row.id) : revealRow(row.id)
                          }
                        >
                          {revealedIds.has(row.id) ? (
                            <EyeOff className="w-3.5 h-3.5" />
                          ) : (
                            <Eye className="w-3.5 h-3.5" />
                          )}
                        </Button>
                      )}
                    </span>
                  </div>
                  {editingId === row.sentence_id ? (
                    <div className="space-y-2">
                      <Textarea
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        rows={4}
                        placeholder="선생님 정답 (한글해석)을 입력하세요"
                        className="text-sm"
                      />
                      <div className="flex gap-2 justify-end">
                        <Button size="sm" variant="ghost" onClick={cancelEdit} disabled={saving}>
                          <X className="w-3 h-3 mr-1" /> 취소
                        </Button>
                        <Button size="sm" onClick={() => saveEdit(row.sentence_id)} disabled={saving}>
                          <Save className="w-3 h-3 mr-1" /> 저장
                        </Button>
                      </div>
                    </div>
                  ) : hideKorean && !revealedIds.has(row.id) && row.korean?.trim() ? (
                    <div aria-hidden="true" className="h-6" />
                  ) : row.korean?.trim() ? (
                    <div className="whitespace-pre-wrap leading-relaxed">{row.korean}</div>
                  ) : (
                    <div className="space-y-2">
                      <div className="text-muted-foreground italic text-xs">(등록된 정답 없음)</div>
                      <Button size="sm" variant="outline" onClick={() => startEdit(row)} className="w-full">
                        <Pencil className="w-3 h-3 mr-1" /> 정답입력
                      </Button>
                    </div>
                  )}
                </div>
                <div className="border rounded-md p-3 bg-card">
                  <div className="text-[11px] text-muted-foreground mb-1">학생 한글해석</div>
                  <div className="whitespace-pre-wrap leading-relaxed">
                    {row.translation ?? "(제출된 해석을 찾을 수 없음)"}
                  </div>
                </div>
              </div>
            </Card>
            );
          })}

          {tab !== "qna" && tab !== "class" && tab !== "weekly" && tab !== "analysisSkip" && tab !== "processChecks" && filteredRows.length > renderedRows.length && (
            <div className="flex justify-center py-2">
              <Button variant="outline" onClick={() => setRenderLimit((n) => n + PAGE_SIZE)}>
                더 보기 ({renderedRows.length} / {filteredRows.length}건)
              </Button>
            </div>
          )}
        </div>

        {bulkCheckTargets && <BulkProcessCheckDialog
          targets={bulkCheckTargets}
          onOpenChange={(open) => { if (!open) { setBulkCheckTargets(null); setSelectedIds(new Set()); } }}
        />}

        {bulkGoodTargets && (
          <BulkGoodApprovalDialog
            targets={bulkGoodTargets}
            onOpenChange={(open) => { if (!open) setBulkGoodTargets(null); }}
            onItemApproved={(approvalId) => {
              setRows((prev) => prev.filter((row) => row.id !== approvalId));
              setSelectedIds((prev) => {
                const next = new Set(prev);
                next.delete(approvalId);
                return next;
              });
            }}
            onFinished={() => { void load({ silent: true }); }}
          />
        )}

        <Dialog open={!!classTargets} onOpenChange={open => { if (!open && !classSaving) setClassTargets(null); }}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>수업 자료함에 {classTargets?.length ?? 0}건 담기</DialogTitle>
              <DialogDescription>선택한 제출을 담당 선생님의 수업 자료함으로 보냅니다. 승인·학습 진도는 바뀌지 않으며, 담긴 제출은 승인 대기에서 빠집니다. 같은 학생의 같은 문장은 하나로 묶입니다.</DialogDescription>
            </DialogHeader>
            <Select value={classTeacherId} onValueChange={setClassTeacherId} disabled={classSaving}>
              <SelectTrigger aria-label="수업 담당 선생님"><SelectValue placeholder="담당 선생님 선택" /></SelectTrigger>
              <SelectContent>{heldTeachers.map(t => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}</SelectContent>
            </Select>
            {teachersError && <div role="alert" className="text-sm text-destructive">선생님 목록을 불러오지 못했어요.
              <Button variant="outline" size="sm" onClick={() => setTeachersReload(n => n + 1)}>다시 불러오기</Button>
            </div>}
            <Input aria-label="수업 설명할 포인트" placeholder="설명할 포인트 (선택)" maxLength={200} value={classNote} disabled={classSaving} onChange={e => setClassNote(e.target.value)} />
            {classSaveError && <p role="alert" className="text-sm text-destructive">{classSaveError} 다시 담기를 눌러 재시도할 수 있어요.</p>}
            <DialogFooter>
              <Button variant="outline" disabled={classSaving} onClick={() => setClassTargets(null)}>취소</Button>
              <Button disabled={classSaving || teachersError || !heldTeachers.some(t => t.id === classTeacherId)} onClick={() => void saveClassTargets()}>{classSaving ? "담는 중…" : "담기"}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {target && (
          <TeacherApprovalDialog
            open={!!target}
            onOpenChange={(o) => !o && setTarget(null)}
            approvalId={target.id}
            sentenceId={target.sentence_id}
            studentUserId={target.user_id}
            studentName={target.display_name}
            studentNo={target.student_no}
            englishSentence={target.english ?? undefined}
            analysisAnswers={analysisByApprovalId[target.id]}
            analysisTokens={target.tokens}
            koreanAnswer={target.korean ?? undefined}
            studentTranslation={target.translation}
            onTranslationUpdated={(text) => {
              setTarget((prev) => (prev ? { ...prev, translation: text } : prev));
              setRows((prev) =>
                prev.map((r) =>
                  r.id === target.id ? { ...r, translation: text } : r,
                ),
              );
            }}
            initialMemo={target.held_memo ?? undefined}
            initialHeldTeacherId={target.held_teacher_id}
            mode={target.status === "held" || tab === "held" ? "held" : "pending"}
            sourceInfo={target.source}
            skipPin
            presentationMode={hideKorean}

            onApproved={() => {
              // 처리한 건은 바로 목록에서 빼고, 최신화는 뒤에서 조용히 한다 (다음 건을 곧바로 열 수 있게)
              const doneId = target.id;
              setRows((prev) => prev.filter((r) => r.id !== doneId));
              setSelectedIds((prev) => { const next = new Set(prev); next.delete(doneId); return next; });
              setTarget(null);
              void load({ silent: true });
            }}
            onClassQueued={() => {
              const queuedId = target.id;
              if (tab === "pending") setRows((prev) => prev.filter((r) => r.id !== queuedId));
              setTarget(null);
              void load();
            }}
          />
        )}
      </div>
    </TeacherLayout>
  );
};

export default PendingApprovals;
