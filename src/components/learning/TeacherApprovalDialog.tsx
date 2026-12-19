import { PunctuationMarkSummary } from "@/components/learning/PunctuationMarkSummary";
import { AnalysisLabeledText } from "@/components/learning/AnalysisLabeledText";
import { SkeletonKeyEditor } from "@/components/learning/SkeletonKeyEditor";
import { RelearningStartSelector } from "@/components/learning/RelearningStartSelector";
import type { RelearningStep } from "@/lib/learningStepPolicy";
import { PronounReferentReview } from "@/components/learning/PronounReferentReview";
import type { SentenceToken } from "@/data/sentences";
import type { TranslationAnalysisAnswers } from "@/lib/translationAnalysis";
import { TranslationAiReviewPanel } from "@/components/learning/TranslationAiReviewPanel";
import { CoachingDraftButton } from "@/components/learning/CoachingDraftButton";
import { mergeCoachingDraft } from "@/lib/coachingDraft";
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Lock, ShieldCheck, PauseCircle, Trash2, Eye, EyeOff, GraduationCap, BookOpen, History, RefreshCw, CheckCircle2, Pencil, Save, Star, Flag } from "lucide-react";

import { Button } from "@/components/ui/button";

import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { StructuredMemoInput } from "@/components/learning/StructuredMemoInput";
import { StructuredMemoView } from "@/components/learning/StructuredMemoView";
import { TeachingQnaPanel } from "@/components/learning/TeachingQnaPanel";
import { emptyMemo, isMemoEmpty, parseMemo, serializeMemo, MEMO_FIELD_KEYS, type StructuredMemo } from "@/lib/approvalMemo";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { fetchTeacherPin } from "@/lib/teacherPin";
import { startTeaching, stopTeaching, teachingChannelName } from "@/lib/teachingSession";
import { supabase } from "@/integrations/supabase/client";
import {
  approveSentenceRequest,
  deleteApprovalRequest,
  holdApprovalRequest,
  GRADE_LABEL,
  GRADE_BADGE_CLASS,
  GRADE_ORDER,
  type ApprovalGrade,
} from "@/lib/sentenceApprovals";
import { effectiveApprovalGrade } from "@/lib/gradeMeta";
import { fetchPassageSource, fetchPassageByCode, updatePassage, updatePassageKorean, type PassageSource } from "@/lib/textbooks";
import { upsertTranslationFor } from "@/integrations/supabase/storage";
import { AnnotationLayer } from "@/features/annotation/AnnotationLayer";
import { fetchImportantSentenceIds, setImportantSentence } from "@/lib/importantSentences";
import { fetchTopicSentenceIds, setTopicSentence } from "@/lib/topicSentences";
import { fetchHeldTeachers, type HeldTeacher } from "@/lib/heldTeachers";
import { pickRedoMent, isAutoRedoMent } from "@/lib/praisePhrases";
import { addIdiomToBank } from "@/lib/idiomBank";
import { ClassReviewToggle } from "@/components/learning/ClassReviewToggle";
import { fetchClassSessions, summarizeClassSessions, classSessionLabel, type ClassSessionSummary } from "@/lib/classSessions";

/** 마지막으로 지정한 보류 담당 선생님 (선생님 모드 gwjt* 키 규칙) */
const LAST_HELD_TEACHER_KEY = "gwjt_last_held_teacher_id";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";


interface Props {
  approvalId: string;
  sentenceId: string;
  /** 학생 한글해석 (참고용 표시) */
  studentTranslation?: string | null;
  englishSentence?: string;
  /** 학생이 저장한 문장성분과 원문 토큰 (승인 대기 목록에서 함께 표시) */
  analysisAnswers?: TranslationAnalysisAnswers;
  analysisTokens?: SentenceToken[] | null;
  /** 교재에 등록된 한글해석 정답 (참고용) */
  koreanAnswer?: string | null;
  /** 대상 학생 user_id (선생님 화면에서 승인할 때 필수) */
  studentUserId?: string;
  /** 학생 이름 (헤더 표시용) */
  studentName?: string | null;
  /** 학생 번호 (헤더 표시용) */
  studentNo?: string | null;
  /** true 면 PIN 입력을 생략 (선생님 로그인 상태에서 사용) */
  skipPin?: boolean;
  /** true 면 학생 한글해석을 가린 채로 시작 (프로젝터 프레젠테이션 모드) */
  presentationMode?: boolean;
  /** 선생님이 학생 한글해석을 수정 저장했을 때 */
  onTranslationUpdated?: (text: string) => void;
  /** 재오픈 시 초기 메모값 (예: 이전 보류 메모) */
  initialMemo?: string;
  /** 다이얼로그 모드 — pending: 대기중 승인 / held: 보류함 최종 처리 */
  mode?: "pending" | "held";
  initialHeldTeacherId?: string | null;
  /** 문장 출처(시리즈·권·유닛) — 미전달 시 내부에서 조회 */
  sourceInfo?: PassageSource | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onApproved: (grade: ApprovalGrade) => void;
  /** "수업"으로 담은 직후 — 승인 대기 목록에서 빼기 위해 호출 */
  onClassQueued?: () => void;
}


/**
 * 한글해석 제출 후 선생님이 승인하는 다이얼로그.
 * 5단계 등급(매우잘함/잘함/보통/미흡/재학습) + 메모.
 * - 학생 PIN 흐름: skipPin=false, studentUserId 미전달 (현재 세션 = 학생 본인)
 * - 선생님 승인 페이지: skipPin=true, studentUserId 전달
 */
interface PastFeedback {
  id: string;
  attempt_no: number;
  grade: string | null;
  status: string;
  memo: string | null;
  at: string;
  resolved?: boolean;
}



export const TeacherApprovalDialog = ({
  approvalId,
  sentenceId,
  studentTranslation,
  englishSentence,
  analysisAnswers,
  analysisTokens,
  koreanAnswer,
  studentUserId,
  studentName,
  studentNo,
  skipPin = false,
  presentationMode = false,
  onTranslationUpdated,
  initialMemo,
  mode = "pending",
  initialHeldTeacherId,
  sourceInfo: initialSource,
  open,
  onOpenChange,
  onApproved,
  onClassQueued,
}: Props) => {


  const [pin, setPin] = useState("");
  const [storedPin, setStoredPin] = useState<string | null | undefined>(undefined);
  const [grade, setGrade] = useState<ApprovalGrade | null>(null);
  const [redoStartStep, setRedoStartStep] = useState<RelearningStep>("analysis");
  const [memo, setMemo] = useState<StructuredMemo>(emptyMemo());
  /** 선생님이 직접 적는 칭찬 한 줄 (excellent/good일 때만 노출) */
  const [praise, setPraise] = useState("");
  const [saving, setSaving] = useState(false);
  const [heldTeachers, setHeldTeachers] = useState<HeldTeacher[]>([]);
  const [heldTeacherId, setHeldTeacherId] = useState("");
  const [teachersError, setTeachersError] = useState(false);
  const [teachersLoading, setTeachersLoading] = useState(false);
  const [teachersReload, setTeachersReload] = useState(0);
  /** 관용어구 메모 (첨삭 중 그때그때 학생 뱅크에 누적) */
  const [idiomExpr, setIdiomExpr] = useState("");
  const [idiomMeaning, setIdiomMeaning] = useState("");
  const [idiomSaving, setIdiomSaving] = useState(false);
  const [idiomAdded, setIdiomAdded] = useState(0);

  const saveIdiomMemo = async () => {
    if (!studentUserId) return;
    const expr = idiomExpr.trim();
    const mean = idiomMeaning.trim();
    if (!expr || !mean) {
      toast({ title: "표현과 뜻을 모두 입력해 주세요.", variant: "destructive" });
      return;
    }
    setIdiomSaving(true);
    try {
      await addIdiomToBank({
        userId: studentUserId,
        expression: expr,
        meaning: mean,
        sentenceId,
        approvalId,
      });
      setIdiomExpr("");
      setIdiomMeaning("");
      setIdiomAdded((n) => n + 1);
      toast({ title: "관용어구 뱅크에 저장했어요", description: expr });
    } catch (e) {
      toast({
        title: "관용어구 저장 실패",
        description: e instanceof Error ? e.message : "다시 시도해 주세요.",
        variant: "destructive",
      });
    } finally {
      setIdiomSaving(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setTeachersLoading(true);
    setTeachersError(false);
    setHeldTeacherId("");
    Promise.all([fetchHeldTeachers(), supabase.auth.getUser()]).then(([list, auth]) => {
      if (!alive) return;
      setHeldTeachers(list);
      // 마지막으로 지정한 담당 선생님을 기억해 두었다가 기본값으로 사용
      const last = localStorage.getItem(LAST_HELD_TEACHER_KEY) ?? "";
      const preferred = initialHeldTeacherId || last || auth.data.user?.id;
      setHeldTeacherId(list.some(t => t.id === preferred) ? preferred ?? "" : "");
    }).catch(() => {
      if (!alive) return;
      setTeachersError(true);
      toast({ title: "담당 선생님 목록을 불러오지 못했어요", variant: "destructive" });
    }).finally(() => { if (alive) setTeachersLoading(false); });
    return () => { alive = false; };
  }, [open, approvalId, initialHeldTeacherId, teachersReload]);
  const [important, setImportant] = useState(false);
  const [importantLoading, setImportantLoading] = useState(true);
  const [importantError, setImportantError] = useState(false);
  const [importantReload, setImportantReload] = useState(0);
  const [topic, setTopic] = useState(false);
  const [topicLoading, setTopicLoading] = useState(true);
  const [topicError, setTopicError] = useState(false);
  const [topicReload, setTopicReload] = useState(0);

  useEffect(() => {
    if (!open || !skipPin || !studentUserId) return;
    let alive = true;
    setTopic(false);
    setTopicLoading(true);
    setTopicError(false);
    fetchTopicSentenceIds(studentUserId, [sentenceId]).then((ids) => {
      if (alive) setTopic(ids.has(sentenceId));
    }).catch(() => {
      if (!alive) return;
      setTopicError(true);
      toast({ title: "주제문 표시를 불러오지 못했어요", variant: "destructive" });
    }).finally(() => { if (alive) setTopicLoading(false); });
    return () => { alive = false; };
  }, [open, skipPin, studentUserId, sentenceId, topicReload]);

  /** 수업에서 다룬 기록 — 재제출 첨삭 때 "수업 11/10 · 선생님" 표시 */
  const [classSession, setClassSession] = useState<ClassSessionSummary | null>(null);
  const [classSessionError, setClassSessionError] = useState(false);
  const [classSessionReload, setClassSessionReload] = useState(0);
  useEffect(() => {
    if (!open || !skipPin || !studentUserId) return;
    let alive = true;
    setClassSession(null);
    setClassSessionError(false);
    fetchClassSessions(studentUserId, [sentenceId]).then((rows) => {
      if (alive) setClassSession(summarizeClassSessions(rows).get(sentenceId) ?? null);
    }).catch(() => {
      if (!alive) return;
      setClassSessionError(true);
      toast({ title: "수업 기록을 불러오지 못했어요", variant: "destructive" });
    });
    return () => { alive = false; };
  }, [open, skipPin, studentUserId, sentenceId, classSessionReload]);

  const toggleTopic = async () => {
    if (!studentUserId || topicLoading || topicError) return;
    setTopicLoading(true);
    try {
      await setTopicSentence(studentUserId, sentenceId, !topic);
      setTopic(!topic);
      toast({ title: topic ? "주제문 표시를 해제했어요" : "주제문으로 저장했어요" });
    } catch (e) {
      toast({ title: "주제문 저장 실패", description: e instanceof Error ? e.message : "다시 시도해 주세요", variant: "destructive" });
    } finally { setTopicLoading(false); }
  };

  useEffect(() => {
    if (!open || !skipPin || !studentUserId) return;
    let alive = true;
    setImportant(false);
    setImportantLoading(true);
    setImportantError(false);
    fetchImportantSentenceIds(studentUserId, [sentenceId]).then((ids) => {
      if (alive) setImportant(ids.has(sentenceId));
    }).catch(() => {
      if (!alive) return;
      setImportantError(true);
      toast({ title: "중요문장 표시를 불러오지 못했어요", variant: "destructive" });
    }).finally(() => { if (alive) setImportantLoading(false); });
    return () => { alive = false; };
  }, [open, skipPin, studentUserId, sentenceId, importantReload]);

  const toggleImportant = async () => {
    if (!studentUserId || importantLoading || importantError) return;
    setImportantLoading(true);
    try {
      await setImportantSentence(studentUserId, sentenceId, !important);
      setImportant(!important);
      toast({ title: important ? "중요문장 표시를 해제했어요" : "중요문장으로 저장했어요" });
    } catch (e) {
      toast({ title: "중요문장 저장 실패", description: e instanceof Error ? e.message : "다시 시도해 주세요", variant: "destructive" });
    } finally { setImportantLoading(false); }
  };
  const [showAnswer, setShowAnswer] = useState(false);
  const [teaching, setTeaching] = useState(false);
  const [source, setSource] = useState<PassageSource | null | undefined>(initialSource);
  const [history, setHistory] = useState<PastFeedback[]>([]);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [resolved, setResolved] = useState<Record<string, boolean>>({});
  /** 원문 즉시 수정 */
  const [editingEnglish, setEditingEnglish] = useState(false);

  /** 상단(원문·해답·학생해석)/하단(코칭) 분할 비율 — 분할선 드래그로 조절, 선생님 모드 로컬 저장 */
  const SPLIT_KEY = "gwjt.approvalSplitRatio";
  const [splitRatio, setSplitRatio] = useState<number>(() => {
    try {
      const v = Number(localStorage.getItem(SPLIT_KEY));
      return v >= 0.2 && v <= 0.75 ? v : 0.45;
    } catch {
      return 0.45;
    }
  });
  const splitContainerRef = useRef<HTMLDivElement | null>(null);
  const splitDraggingRef = useRef(false);

  const startSplitDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    splitDraggingRef.current = true;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  };
  const onSplitDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!splitDraggingRef.current) return;
    const container = splitContainerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    if (rect.height <= 0) return;
    const ratio = (e.clientY - rect.top) / rect.height;
    const clamped = Math.min(0.75, Math.max(0.2, ratio));
    setSplitRatio(clamped);
    try {
      localStorage.setItem(SPLIT_KEY, String(clamped));
    } catch {
      /* ignore */
    }
  };
  const endSplitDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    splitDraggingRef.current = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  };

  /** 코칭 중간 저장(임시저장) — 선생님 모드 로컬 저장. 승인/보류/삭제 완료 시 지운다 */
  const DRAFT_KEY = `gwjt.approvalDraft.${approvalId}`;
  const [draftSavedAt, setDraftSavedAt] = useState<number | null>(null);

  const saveDraft = (silent = false) => {
    try {
      const payload = { memo, praise, grade, redoStartStep, savedAt: Date.now() };
      localStorage.setItem(DRAFT_KEY, JSON.stringify(payload));
      setDraftSavedAt(payload.savedAt);
      if (!silent) {
        toast({ title: "임시저장했어요", description: "창을 닫아도 이어서 작성할 수 있습니다." });
      }
    } catch {
      if (!silent) toast({ title: "임시저장에 실패했어요", variant: "destructive" });
    }
  };

  const clearDraft = () => {
    try {
      localStorage.removeItem(DRAFT_KEY);
    } catch {
      /* ignore */
    }
    setDraftSavedAt(null);
  };
  const [englishDraft, setEnglishDraft] = useState("");
  const [englishOverride, setEnglishOverride] = useState<string | null>(null);
  const [savingEnglish, setSavingEnglish] = useState(false);
  /** 학생 한글해석 즉시 수정 (선생님 전용) */
  const [editingTranslation, setEditingTranslation] = useState(false);
  const [translationDraft, setTranslationDraft] = useState("");
  const [translationOverride, setTranslationOverride] = useState<string | null>(null);
  const [savingTranslation, setSavingTranslation] = useState(false);
  /** 한글해석(정답) 즉시 수정 */
  const [editingKorean, setEditingKorean] = useState(false);
  const [koreanDraft, setKoreanDraft] = useState("");
  const [koreanOverride, setKoreanOverride] = useState<string | null>(null);
  const [savingKorean, setSavingKorean] = useState(false);
  // 판서 도구 모음을 헤더 제목 줄에 포털로 붙이기 위한 슬롯
  const [headerToolbarEl, setHeaderToolbarEl] = useState<HTMLElement | null>(null);

  const shownEnglish = englishOverride ?? englishSentence;
  const reviewKey = `${approvalId}|${studentUserId ?? ""}|${sentenceId}|${shownEnglish ?? ""}|${open}`;
  const [referentReview, setReferentReview] = useState<{ key: string; complete: boolean } | null>(null);
  const onReferentReviewChange = useCallback((complete: boolean) => {
    setReferentReview({ key: reviewKey, complete });
  }, [reviewKey]);
  useEffect(() => { setReferentReview(null); }, [reviewKey]);
  const referentsReviewed = !studentUserId || (referentReview?.key === reviewKey && referentReview.complete);
  const shownKorean = koreanOverride ?? koreanAnswer ?? "";
  const shownTranslation = translationOverride ?? studentTranslation ?? "";

  useEffect(() => {
    if (!open) {
      setEditingEnglish(false);
      setEnglishOverride(null);
      setEditingTranslation(false);
      setTranslationOverride(null);
      setEditingKorean(false);
      setKoreanOverride(null);
    }
  }, [open, presentationMode]);

  const saveKorean = async () => {
    const next = koreanDraft.trim();
    setSavingKorean(true);
    try {
      await updatePassageKorean(sentenceId, next);
      setKoreanOverride(next);
      setEditingKorean(false);
      toast({ title: "한글해석(정답)을 수정했어요" });
    } catch (e) {
      toast({
        title: "수정 실패",
        description: e instanceof Error ? e.message : "잠시 후 다시 시도해 주세요",
        variant: "destructive",
      });
    } finally {
      setSavingKorean(false);
    }
  };



  const saveTranslation = async () => {
    if (!studentUserId) return;
    const next = translationDraft.trim();
    setSavingTranslation(true);
    try {
      await upsertTranslationFor(studentUserId, sentenceId, next);
      setTranslationOverride(next);
      setEditingTranslation(false);
      onTranslationUpdated?.(next);
      toast({ title: "학생 한글해석을 수정했어요" });
    } catch (e) {
      toast({
        title: "수정 실패",
        description: e instanceof Error ? e.message : "잠시 후 다시 시도해 주세요",
        variant: "destructive",
      });
    } finally {
      setSavingTranslation(false);
    }
  };

  const saveEnglish = async () => {
    const next = englishDraft.trim();
    if (!next) {
      toast({ title: "원문을 입력해 주세요", variant: "destructive" });
      return;
    }
    setSavingEnglish(true);
    try {
      const passage = await fetchPassageByCode(sentenceId);
      if (!passage) throw new Error("문장을 찾을 수 없습니다");
      const res = await updatePassage(passage.id, { english: next });
      setEnglishOverride(res.passage.english);
      setEditingEnglish(false);
      toast({
        title: "원문을 수정했어요",
        description: res.englishChanged
          ? "단어·토큰 캐시를 비웠어요. 학생 화면은 새로고침 후 반영됩니다."
          : undefined,
      });
    } catch (e) {
      toast({
        title: "수정 실패",
        description: e instanceof Error ? e.message : "잠시 후 다시 시도해 주세요",
        variant: "destructive",
      });
    } finally {
      setSavingEnglish(false);
    }
  };

  const redoCount = useMemo(() => history.filter((h) => h.grade === "redo").length, [history]);
  const roundNo = history.length + 1;
  const unresolved = useMemo(
    () => history.filter((h) => !resolved[h.id]),
    [history, resolved],
  );
  /** 코칭 포인트(이전 첨삭)가 1건 이상 있고 모두 "해결됨"으로 체크된 상태 — 등급 없이 승인 가능 */
  const allCoachingResolved = history.length > 0 && unresolved.length === 0;

  /** 재학습 회차 멘트 자동 삽입 — 선생님이 직접 입력한 칭찬은 건드리지 않는다 */
  useEffect(() => {
    if (!open || !historyLoaded) return;
    const eff = effectiveApprovalGrade(grade, allCoachingResolved);
    if (!eff) return;
    const ment = pickRedoMent(redoCount, eff !== "redo", praise);
    if (ment) {
      if (isAutoRedoMent(praise)) setPraise(ment);
    } else if (praise.trim() && isAutoRedoMent(praise)) {
      setPraise("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, historyLoaded, grade, allCoachingResolved, redoCount]);

  const pullUnresolved = () => {
    const next = { ...memo };
    unresolved.forEach((h) => {
      const parsed = parseMemo(h.memo);
      MEMO_FIELD_KEYS.forEach((k) => {
        const v = parsed[k].trim();
        if (!v) return;
        if (next[k].includes(v)) return;
        next[k] = next[k].trim() ? `${next[k].trim()}\n${v}` : v;
      });
    });
    setMemo(next);
    toast({ title: "미해결 첨삭을 메모로 가져왔어요" });
  };




  const beginTeaching = async () => {
    if (!studentUserId) return;
    try {
      await startTeaching(studentUserId, sentenceId);
      setTeaching(true);
      toast({
        title: "학생 화면에 문장을 띄웠어요",
        description: "메모 타이핑이 실시간으로 중계되고, 완료 시 자동으로 닫힙니다.",
      });
    } catch (e: any) {
      toast({ title: "티칭 시작 실패", description: e?.message ?? String(e), variant: "destructive" });
    }
  };

  const isHeldMode = mode === "held";

  useEffect(() => {
    if (!open) return;
    setPin("");
    setGrade(null);
    setRedoStartStep("analysis");
    setMemo(parseMemo(initialMemo));
    setPraise("");
    setDraftSavedAt(null);
    // 임시저장된 코칭 초안이 있으면 복원 — 초안이 가장 최근 작업 상태
    try {
      const raw = localStorage.getItem(`gwjt.approvalDraft.${approvalId}`);
      if (raw) {
        const d = JSON.parse(raw);
        if (d?.memo && typeof d.memo === "object") setMemo({ ...emptyMemo(), ...d.memo });
        if (typeof d?.praise === "string") setPraise(d.praise);
        if (d?.grade) setGrade(d.grade);
        if (d?.redoStartStep === "pre" || d?.redoStartStep === "analysis" || d?.redoStartStep === "translation") setRedoStartStep(d.redoStartStep);
        if (typeof d?.savedAt === "number") setDraftSavedAt(d.savedAt);
      }
    } catch {
      /* ignore */
    }
    setShowAnswer(false);
    setTeaching(false);
    if (skipPin) {
      setStoredPin("__skip__");
      return;
    }
    let mounted = true;
    fetchTeacherPin()
      .then((p) => mounted && setStoredPin(p))
      .catch(() => mounted && setStoredPin(null));
    return () => {
      mounted = false;
    };
  }, [open, skipPin, initialMemo, approvalId]);

  useEffect(() => {
    if (!open || initialSource !== undefined) return;
    let mounted = true;
    fetchPassageSource(sentenceId)
      .then((s) => mounted && setSource(s))
      .catch(() => mounted && setSource(null));
    return () => {
      mounted = false;
    };
  }, [open, sentenceId, initialSource]);

  // ── 이전 선생님 첨삭 이력 (같은 문장 · 같은 학생) ──
  useEffect(() => {
    if (!open) return;
    let mounted = true;
    setHistoryLoaded(false);
    (async () => {
      const uid =
        studentUserId ?? (await supabase.auth.getUser()).data.user?.id ?? null;
      if (!uid) {
        setHistoryLoaded(true);
        return;
      }
      const { data } = await supabase
        .from("sentence_approvals")
        .select("id, attempt_no, grade, status, memo, held_memo, approved_at, held_at, requested_at, feedback_resolved")
        .eq("user_id", uid)
        .eq("sentence_id", sentenceId)
        .order("attempt_no", { ascending: true });
      if (!mounted) return;
      const rows: PastFeedback[] = (data ?? [])
        .filter((r: any) => r.id !== approvalId)
        .map((r: any) => ({
          id: r.id,
          attempt_no: Number(r.attempt_no) || 1,
          grade: r.grade ?? null,
          status: r.status,
          memo: (r.memo ?? "").trim() ? r.memo : r.held_memo,
          at: r.approved_at ?? r.held_at ?? r.requested_at,
          resolved: !!r.feedback_resolved,
        }))
        .filter((r) => !isMemoEmpty(parseMemo(r.memo)) || r.grade === "redo");
      setHistory(rows);
      // DB에 저장된 해결 여부를 초기값으로 — 재학습 때 체크가 풀리지 않는다.
      const init: Record<string, boolean> = {};
      rows.forEach((r) => { if (r.resolved) init[r.id] = true; });
      setResolved(init);
      setHistoryLoaded(true);
    })();
    return () => {
      mounted = false;
    };
  }, [open, sentenceId, studentUserId, approvalId]);




  // ── 티칭 모드: 메모 타이핑을 학생 화면으로 실시간 중계 (DB 저장 없음) ──
  const memoChannelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const readyRef = useRef(false);
  const memoRef = useRef(memo);
  memoRef.current = memo;

  useEffect(() => {
    if (!open || !studentUserId) return;
    readyRef.current = false;
    const ch = supabase.channel(teachingChannelName(studentUserId), {
      config: { broadcast: { self: false } },
    });
    // 학생 오버레이가 접속하면 현재 메모를 즉시 다시 보낸다
    ch.on("broadcast", { event: "hello" }, () => {
      ch.send({ type: "broadcast", event: "memo", payload: memoRef.current });
    });
    ch.subscribe((status) => {
      if (status === "SUBSCRIBED") {
        readyRef.current = true;
        ch.send({ type: "broadcast", event: "memo", payload: memoRef.current });
      }
    });
    memoChannelRef.current = ch;
    // 재전송 하트비트 — 구독 타이밍 어긋남으로 인한 유실 방지
    const hb = setInterval(() => {
      if (readyRef.current) {
        ch.send({ type: "broadcast", event: "memo", payload: memoRef.current });
      }
    }, 1500);
    return () => {
      clearInterval(hb);
      readyRef.current = false;
      memoChannelRef.current = null;
      supabase.removeChannel(ch);
    };
  }, [open, studentUserId]);

  useEffect(() => {
    if (!open || !studentUserId) return;
    const t = setTimeout(() => {
      if (readyRef.current) {
        memoChannelRef.current?.send({ type: "broadcast", event: "memo", payload: memo });
      }
    }, 250);
    return () => clearTimeout(t);
  }, [memo, open, studentUserId]);

  // ── 코칭 초안 자동 임시저장 (0.8초 디바운스) — 내용이 있을 때만 ──
  useEffect(() => {
    if (!open) return;
    if (isMemoEmpty(memo) && !praise.trim() && !grade) return;
    const t = setTimeout(() => saveDraft(true), 800);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [memo, praise, grade, redoStartStep, open]);

  const endTeaching = async () => {
    if (!studentUserId) return;
    try {
      await stopTeaching(studentUserId);
    } catch {
      /* 무시 */
    }
  };

  const submit = async () => {
    if (saving) return;
    if (!referentsReviewed) {
      toast({ title: "대명사 지시어를 모두 검토해 주세요", variant: "destructive" });
      return;
    }
    // 코칭 포인트를 모두 해결 체크하면 등급 선택 없이 승인 가능 — "해결완료"로 기록
    const effectiveGrade = effectiveApprovalGrade(grade, allCoachingResolved);
    if (!effectiveGrade) {
      toast({ title: "평가 등급을 선택하세요", variant: "destructive" });
      return;
    }
    if (!skipPin) {
      let pinToCheck = storedPin;
      if (!pinToCheck) {
        pinToCheck = await fetchTeacherPin().catch(() => null);
        setStoredPin(pinToCheck);
      }
      if (!pinToCheck) {
        toast({
          title: "PIN이 설정되지 않았어요",
          description: "선생님께 패스키 설정을 요청하세요.",
          variant: "destructive",
        });
        return;
      }
      if (pin.trim() !== pinToCheck.trim()) {
        toast({ title: "PIN이 일치하지 않습니다", variant: "destructive" });
        setPin("");
        return;
      }
    }

    setSaving(true);
    try {
      // 이전 첨삭 중 "해결됨"으로 체크된 항목이 있으면 재학습 해결 칭찬 대상
      const resolvedFeedback = history.some((h) => !!resolved[h.id]);
      await approveSentenceRequest({
        approvalId,
        sentenceId,
        grade: effectiveGrade,
        redoStartStep: effectiveGrade === "redo" ? redoStartStep : undefined,
        memo: serializeMemo(memo) ?? "",
        // 회차 멘트("다시"/"견뎌"/"옳지")와 직접 입력한 칭찬은 등급과 무관하게 전달한다
        praise: praise.trim() ? praise : undefined,
        studentUserId,
        resolvedFeedback,
      });
      void endTeaching(); // 창 닫기를 기다리게 하지 않는다
      clearDraft();
      toast({
        title: effectiveGrade === "redo" ? "추가학습 요청을 보냈어요" : `승인 완료 — ${GRADE_LABEL[effectiveGrade]}`,
        description:
          effectiveGrade === "redo"
            ? "기존 통과 기록은 유지되며, 학생이 한 번 더 제출하게 됩니다."
            : effectiveGrade === "resolved"
              ? "코칭 포인트 해결 — '해결완료'로 기록되었습니다"
              : "다음 문장으로 진행합니다",
      });

      onOpenChange(false);
      onApproved(effectiveGrade);
    } catch (e: any) {
      toast({
        title: "승인 저장 실패",
        description: e?.message ?? String(e),
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const hold = async () => {
    if (saving) return;
    if (!heldTeacherId) {
      toast({ title: "담당 선생님을 선택하세요", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      await holdApprovalRequest({
        approvalId,
        heldTeacherId,
        studentUserId,
        sentenceId,
        memo: serializeMemo(memo) ?? "",
      });
      void endTeaching(); // 창 닫기를 기다리게 하지 않는다
      clearDraft();
      localStorage.setItem(LAST_HELD_TEACHER_KEY, heldTeacherId);
      toast({
        title: "보류 처리했어요",
        description: `${heldTeachers.find(t => t.id === heldTeacherId)?.name ?? "담당 선생님"} 보류함으로 보냈습니다.`,
      });
      onOpenChange(false);
      onApproved("fair"); // trigger list refresh in parent; grade unused since target closes
    } catch (e: any) {
      toast({ title: "보류 저장 실패", description: e?.message ?? String(e), variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await deleteApprovalRequest(approvalId);
      void endTeaching(); // 창 닫기를 기다리게 하지 않는다
      clearDraft();
      toast({
        title: "보류 항목을 삭제했어요",
        description: "학생의 진도 기록은 유지됩니다.",
      });
      onOpenChange(false);
      onApproved("fair"); // trigger list refresh in parent
    } catch (e: any) {
      toast({
        title: "삭제 실패",
        description: e?.message ?? String(e),
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl w-[95vw] h-[92vh] max-h-[92vh] top-[4vh] translate-y-0 sm:top-[4vh] sm:translate-y-0 flex flex-col gap-0 overflow-hidden">
        <DialogHeader className="shrink-0 bg-background border-b border-border pb-3 pt-1">
          <DialogTitle className="flex items-center gap-2 flex-wrap">
            <ShieldCheck className="w-5 h-5 text-primary" />
            {isHeldMode ? "보류함 — 최종 처리" : "선생님 승인 — 평가"}
            {(studentName || studentNo) && (
              <span className="inline-flex items-center gap-1 text-sm font-semibold px-2 py-0.5 rounded-md bg-primary/10 text-primary">
                {studentNo && <span className="font-mono text-xs">{studentNo}</span>}
                {studentName}
              </span>
            )}
            {redoCount > 0 && (
              <span
                className="inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded-md bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/40"
                title="이 문장의 재학습 지정 횟수"
              >
                <RefreshCw className="w-3 h-3" /> 재학습 {redoCount}회 · {roundNo}회차
              </span>
            )}
            {classSession && (
              <span
                className="inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded-md bg-primary/10 text-primary border border-primary/40"
                title="이 문장을 수업에서 다룬 기록"
              >
                <GraduationCap className="w-3 h-3" /> {classSessionLabel(classSession)}
                {(() => {
                  const name = heldTeachers.find((t) => t.id === classSession.lastTeacherId)?.name;
                  return name ? ` · ${name}` : "";
                })()}
              </span>
            )}
            {classSessionError && (
              <Button variant="ghost" size="sm" className="h-6 text-xs text-destructive" onClick={() => setClassSessionReload((n) => n + 1)}>
                수업 기록 다시 불러오기
              </Button>
            )}
            {redoCount === 0 && roundNo > 1 && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-md bg-muted text-muted-foreground">
                {roundNo}회차
              </span>
            )}
            {/* 판서 도구 모음 슬롯 — 본문을 가리지 않도록 제목 줄 오른쪽에 고정 */}
            <span ref={setHeaderToolbarEl} className="ml-auto flex items-center flex-wrap gap-1 pr-6" />
          </DialogTitle>

          <DialogDescription>
            한글해석을 확인하고 평가 등급과 메모를 입력해 주세요.
          </DialogDescription>
          {skipPin && studentUserId && (
            <div className="flex flex-wrap items-center gap-2 mt-2">
              <Button size="sm" variant={important ? "secondary" : "outline"}
                aria-pressed={important} disabled={importantLoading || importantError || saving}
                onClick={toggleImportant} title="이 학생의 워크북에 중요문장으로 표시">
                <Star className={cn("size-4 mr-1", important && "fill-current text-primary")} /> 중요문장
              </Button>
              <ClassReviewToggle sentenceId={sentenceId} userId={studentUserId} approvalId={approvalId} teachers={heldTeachers} coachMemo={serializeMemo(memo)} onSaved={() => { onOpenChange(false); onClassQueued?.(); }} />
              <Button size="sm" variant={topic ? "secondary" : "outline"}
                aria-pressed={topic} disabled={topicLoading || topicError || saving}
                onClick={toggleTopic} title="이 학생의 워크북에 주제문으로 표시">
                <Flag className={cn("size-4 mr-1", topic && "fill-current text-primary")} /> 주제문
              </Button>
              {topicError && <div role="alert" className="flex items-center gap-2 text-xs text-destructive">
                주제문 표시를 불러오지 못했어요
                <Button variant="ghost" size="sm" onClick={() => setTopicReload((n) => n + 1)}>다시 불러오기</Button>
              </div>}
              {importantError && <div role="alert" className="flex items-center gap-2 text-xs text-destructive">
                표시를 불러오지 못했어요
                <Button variant="ghost" size="sm" onClick={() => setImportantReload((n) => n + 1)}>다시 불러오기</Button>
              </div>}
            </div>
          )}
          {source !== undefined && (
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground mt-1">
              <BookOpen className="w-3.5 h-3.5" />
              {source ? (
                <span className="truncate">
                  {[
                    source.level,
                    source.seriesTitle,
                    source.textbookTitle,
                    source.volumeNo ? `${source.volumeNo}권` : null,
                    source.unitTitle,
                    source.unitNo ? `유닛 ${source.unitNo}` : null,
                    source.passageNo ? `${source.passageNo}번 문장` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              ) : (
                <span>{sentenceId}</span>
              )}
            </div>
          )}
        </DialogHeader>


        <div ref={splitContainerRef} className="flex-1 min-h-0 flex flex-col">
        {(koreanAnswer || englishSentence || studentTranslation !== undefined) && (
          <div
            className="relative shrink-0 bg-background border-b border-border p-3 space-y-2 text-sm overflow-y-auto min-h-0"
            style={{ height: `${splitRatio * 100}%` }}
          >
            {(shownKorean || editingKorean) && (
              <div className="flex items-start justify-between gap-2">
                {editingKorean ? (
                  <div className="relative z-30 flex-1 space-y-1.5">
                    <div className="text-[11px] text-muted-foreground">한글해석(정답) 수정</div>
                    <Textarea
                      value={koreanDraft}
                      onChange={(e) => setKoreanDraft(e.target.value)}
                      rows={3}
                      className="text-sm"
                      autoFocus
                    />
                    <div className="flex items-center gap-1.5">
                      <Button size="sm" onClick={saveKorean} disabled={savingKorean}>
                        {savingKorean ? "저장 중…" : "저장"}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setEditingKorean(false)}
                        disabled={savingKorean}
                      >
                        취소
                      </Button>
                    </div>
                  </div>
                ) : showAnswer ? (
                  <>
                    <div className="whitespace-pre-wrap leading-snug">{shownKorean}</div>
                    <div className="shrink-0 flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setKoreanDraft(shownKorean ?? "");
                          setEditingKorean(true);
                        }}
                        className="relative z-30 inline-flex items-center gap-1 text-[11px] px-1.5 py-0.5 rounded border border-border text-muted-foreground hover:bg-muted"
                        title="한글해석(정답) 수정"
                      >
                        <Pencil className="w-3 h-3" /> 수정
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowAnswer(false)}
                        className="inline-flex items-center gap-1 text-[11px] px-1.5 py-0.5 rounded border border-border text-muted-foreground hover:bg-muted"
                        title="가리기"
                        aria-label="가리기"
                      >
                        <EyeOff className="w-3 h-3" />
                      </button>
                    </div>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowAnswer(true)}
                    className="inline-flex items-center gap-1 text-[11px] px-1.5 py-0.5 rounded border border-border text-muted-foreground hover:bg-muted"
                    title="정답 보기"
                    aria-label="정답 보기"
                  >
                    <Eye className="w-3 h-3" />
                  </button>
                )}
              </div>
            )}

            {(shownEnglish || editingEnglish) && (
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="text-[11px] text-muted-foreground">원문 · 학생 분석(SVOC)</div>
                  {skipPin && <>
                    <Button variant="outline" size="sm" onClick={() => window.open(`/learn/sentence/${encodeURIComponent(sentenceId)}?master=1`, "_blank", "noopener,noreferrer")}>마스터키 수정</Button>
                    <SkeletonKeyEditor sentenceId={sentenceId} english={shownEnglish ?? ""} />
                  </>}
                  {!editingEnglish && (
                    <button
                      type="button"
                      onClick={() => {
                        setEnglishDraft(shownEnglish ?? "");
                        setEditingEnglish(true);
                      }}
                      className="relative z-30 inline-flex items-center gap-1 text-[11px] px-1.5 py-0.5 rounded border border-border text-muted-foreground hover:bg-muted"
                      title="원문 수정"
                    >
                      <Pencil className="w-3 h-3" /> 수정
                    </button>
                  )}
                </div>
                {editingEnglish ? (
                  <div className="relative z-30 space-y-1.5">
                    <Textarea
                      value={englishDraft}
                      onChange={(e) => setEnglishDraft(e.target.value)}
                      rows={3}
                      className="text-sm"
                      autoFocus
                    />
                    <div className="flex items-center gap-1.5">
                      <Button size="sm" onClick={saveEnglish} disabled={savingEnglish}>
                        {savingEnglish ? "저장 중…" : "저장"}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setEditingEnglish(false)}
                        disabled={savingEnglish}
                      >
                        취소
                      </Button>
                    </div>
                  </div>
                ) : (
                  <AnalysisLabeledText
                    english={shownEnglish ?? ""}
                    tokens={analysisTokens}
                    answers={analysisAnswers}
                    className="leading-snug"
                  />
                )}
              </div>
            )}
            {(shownTranslation || editingTranslation) && (
              <div>
                <div className="flex items-center gap-2">
                  <div className="text-[11px] text-muted-foreground">학생 한글해석</div>
                  {!editingTranslation && skipPin && studentUserId && (
                    <button
                      type="button"
                      onClick={() => {
                        setTranslationDraft(shownTranslation ?? "");
                        setEditingTranslation(true);
                      }}
                      className="relative z-30 inline-flex items-center gap-1 text-[11px] px-1.5 py-0.5 rounded border border-border text-muted-foreground hover:bg-muted"
                      title="학생 한글해석 수정"
                    >
                      <Pencil className="w-3 h-3" /> 수정
                    </button>
                  )}
                </div>
                {editingTranslation ? (
                  <div className="relative z-30 space-y-1.5">
                    <Textarea
                      value={translationDraft}
                      onChange={(e) => setTranslationDraft(e.target.value)}
                      rows={3}
                      className="text-sm"
                      autoFocus
                    />
                    <div className="flex items-center gap-1.5">
                      <Button size="sm" onClick={saveTranslation} disabled={savingTranslation}>
                        {savingTranslation ? "저장 중…" : "저장"}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setEditingTranslation(false)}
                        disabled={savingTranslation}
                      >
                        취소
                      </Button>
                    </div>
                  </div>
                  ) : (
                    <div className="whitespace-pre-wrap">{shownTranslation}</div>
                  )}
              </div>
            )}
            {skipPin && studentUserId && <TranslationAiReviewPanel approvalId={approvalId} />}
            {studentUserId && <PunctuationMarkSummary key={`punct-${reviewKey}`} studentUserId={studentUserId} sentenceId={sentenceId} english={shownEnglish ?? ""} approvalId={approvalId} />}
            {studentUserId && (
              <PronounReferentReview key={reviewKey} studentUserId={studentUserId} sentenceId={sentenceId} english={shownEnglish ?? ""} onReviewChange={onReferentReviewChange} approvalId={approvalId} onInsertMemo={(t) => setMemo(m => m.other.includes(t) ? m : { ...m, other: m.other ? `${m.other}\n${t}` : t })} />
            )}

            {skipPin && studentUserId && (
              <AnnotationLayer
                sentenceId={sentenceId}
                studentId={studentUserId}
                canEdit
                channelName={teachingChannelName(studentUserId)}
                extraBottomPx={0}
                toolbarClassName="relative z-30 flex flex-wrap items-center gap-1"
                toolbarPortalTarget={headerToolbarEl}
              />
            )}
          </div>
        )}

        {(koreanAnswer || englishSentence || studentTranslation !== undefined) && (
          <div
            role="separator"
            aria-orientation="horizontal"
            aria-label="상하 영역 크기 조절"
            title="드래그해서 위아래 영역 크기 조절"
            className="group shrink-0 h-2.5 cursor-row-resize flex items-center justify-center bg-background hover:bg-muted/60 touch-none select-none"
            onPointerDown={startSplitDrag}
            onPointerMove={onSplitDrag}
            onPointerUp={endSplitDrag}
            onPointerCancel={endSplitDrag}
          >
            <div className="h-1 w-10 rounded-full bg-border group-hover:bg-primary/50 transition-colors" />
          </div>
        )}

        <div className="overflow-y-auto flex-1 min-h-0 space-y-4 pr-1 p-3">
          {!skipPin && (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-muted-foreground flex items-center gap-1">
                <Lock className="w-3 h-3" /> 선생님 PIN
              </div>
              <Input
                inputMode="numeric"
                maxLength={6}
                placeholder="••••"
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
                className="text-center text-xl tracking-[0.5em] font-mono"
                autoFocus
              />
            </div>
          )}

          <div className="space-y-2">
            <div className="text-xs font-semibold text-muted-foreground">평가 등급</div>
            <div className="grid grid-cols-5 gap-1.5">
              {GRADE_ORDER.filter((g) => g !== "resolved").map((g) => {
                const selected = grade === g;
                return (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGrade(g)}
                    className={cn(
                      "px-2 py-2 rounded-md border text-xs font-bold transition-all",
                      selected
                        ? GRADE_BADGE_CLASS[g] + " scale-105 shadow-md"
                        : "bg-card hover:bg-muted border-border text-foreground",
                    )}
                  >
                    {GRADE_LABEL[g]}
                  </button>
                );
              })}
            </div>
            {allCoachingResolved && !grade && (
              <div className="text-[11px] font-semibold text-teal-700 dark:text-teal-300">
                코칭 포인트를 모두 해결 체크했습니다 — 등급 없이 승인하면 "해결완료"로 기록됩니다.
              </div>
            )}
          </div>

          {grade === "redo" && (
            <RelearningStartSelector value={redoStartStep} onChange={setRedoStartStep} />
          )}

          {(grade === "excellent" ||
            grade === "good" ||
            grade === "redo" ||
            redoCount > 0 ||
            history.some((h) => !!resolved[h.id])) && (
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-muted-foreground">
                칭찬 한 줄 <span className="font-normal">(선택 · 비우면 자동 칭찬)</span>
              </div>
              {(grade === "redo" || redoCount > 0) && (
                <div className="text-[11px] text-muted-foreground">
                  재학습 회차에 따라 "다시 · 견뎌 · 옳지"가 자동으로 채워집니다. 그대로 두시거나 자유롭게 바꿀 수 있어요.
                </div>
              )}
              <Input
                value={praise}
                onChange={(e) => setPraise(e.target.value.slice(0, 80))}
                placeholder={
                  grade === "excellent"
                    ? "예) 오늘 집중력 최고! 연결사 처리 완벽했어요"
                    : grade === "good"
                      ? "예) 실력이 쑥쑥 자라요! 지금 흐름 좋아요"
                      : grade === "redo"
                        ? "예) 다시 — 한 번 더 써볼까요"
                        : !grade && allCoachingResolved
                          ? "예) 옳지 — 코칭 포인트 전부 반영했네요"
                          : "예) 끝까지 해냈어요! 지적 사항 해결 멋져요"
                }
                maxLength={80}
                disabled={saving}
              />
            </div>
          )}

          {studentUserId && (
            <div className="space-y-1.5 rounded-md border border-border bg-muted/30 p-3">
              <div className="text-xs font-semibold text-muted-foreground">
                관용어구 메모 <span className="font-normal">(외워야 할 표현 · 학생 뱅크에 누적)</span>
                {idiomAdded > 0 && (
                  <span className="ml-1 text-emerald-600 dark:text-emerald-400">· 이번 첨삭에서 {idiomAdded}개 저장됨</span>
                )}
              </div>
              <div className="flex gap-1.5">
                <Input
                  value={idiomExpr}
                  onChange={(e) => setIdiomExpr(e.target.value.slice(0, 120))}
                  placeholder="표현 예) take part in"
                  maxLength={120}
                  disabled={idiomSaving}
                  className="h-8 text-xs flex-1"
                />
                <Input
                  value={idiomMeaning}
                  onChange={(e) => setIdiomMeaning(e.target.value.slice(0, 120))}
                  placeholder="뜻 예) ~에 참가하다"
                  maxLength={120}
                  disabled={idiomSaving}
                  className="h-8 text-xs flex-1"
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void saveIdiomMemo();
                    }
                  }}
                />
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs shrink-0"
                  disabled={idiomSaving || !idiomExpr.trim() || !idiomMeaning.trim()}
                  onClick={() => void saveIdiomMemo()}
                >
                  {idiomSaving ? "저장 중…" : "뱅크에 추가"}
                </Button>
              </div>
            </div>
          )}

          {history.length > 0 && (
            <div className="space-y-2 rounded-md border border-amber-500/40 bg-amber-500/5 p-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="text-xs font-bold text-amber-700 dark:text-amber-300 flex items-center gap-1">
                  <History className="w-3.5 h-3.5" /> 이전 선생님 첨삭 {history.length}건
                  {unresolved.length > 0 && (
                    <span className="ml-1 text-[11px] font-semibold text-rose-600 dark:text-rose-300">
                      · 미해결 {unresolved.length}건
                    </span>
                  )}
                </div>
                {unresolved.length > 0 && (
                  <Button size="sm" variant="outline" className="h-7 text-[11px]" onClick={pullUnresolved}>
                    미해결 항목 메모로 가져오기
                  </Button>
                )}
              </div>
              <div className="space-y-2">
                {history.map((h) => {
                  const done = !!resolved[h.id];
                  return (
                    <div
                      key={h.id}
                      className={cn(
                        "rounded-md border bg-card p-2 space-y-1",
                        done ? "border-emerald-500/50 opacity-70" : "border-border",
                      )}
                    >
                      <div className="flex items-center gap-2 flex-wrap text-[11px]">
                        <span className="px-1.5 py-0.5 rounded bg-muted font-bold">{h.attempt_no}회차</span>
                        {h.grade && (
                          <span
                            className={cn(
                              "px-1.5 py-0.5 rounded font-bold",
                              GRADE_BADGE_CLASS[h.grade as ApprovalGrade] ?? "bg-muted",
                            )}
                          >
                            {GRADE_LABEL[h.grade as ApprovalGrade] ?? h.grade}
                          </span>
                        )}
                        {h.status === "held" && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300 font-semibold">
                            보류
                          </span>
                        )}
                        <span className="text-muted-foreground">
                          {h.at ? new Date(h.at).toLocaleString("ko-KR") : ""}
                        </span>
                        <label className="ml-auto inline-flex items-center gap-1 cursor-pointer select-none font-semibold">
                          <input
                            type="checkbox"
                            checked={done}
                            onChange={(e) => {
                              const v = e.target.checked;
                              setResolved((prev) => ({ ...prev, [h.id]: v }));
                              // 해결 여부를 DB에 저장 — 다음 회차 재학습 때도 유지된다.
                              supabase
                                .from("sentence_approvals")
                                .update({ feedback_resolved: v } as never)
                                .eq("id", h.id)
                                .then(({ error }) => {
                                  if (error) {
                                    console.warn("[TeacherApprovalDialog] feedback_resolved save failed", error);
                                    toast({ title: "해결 체크 저장에 실패했어요", variant: "destructive" });
                                  }
                                });
                            }}
                            className="accent-emerald-600"
                          />
                          <CheckCircle2
                            className={cn("w-3.5 h-3.5", done ? "text-emerald-600" : "text-muted-foreground")}
                          />
                          해결됨
                        </label>
                      </div>
                      <StructuredMemoView memo={h.memo} emptyText="메모 없이 재학습 지정" />
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="relative">
            {!isHeldMode && <div className="flex items-center gap-2 flex-wrap mb-3">
              <span className="text-sm font-medium">보류 담당 선생님</span>
              <Select value={heldTeacherId} onValueChange={setHeldTeacherId} disabled={saving || teachersLoading || teachersError}>
                <SelectTrigger className="w-48" aria-label="보류 담당 선생님"><SelectValue placeholder={teachersLoading ? "불러오는 중…" : "선생님 선택"} /></SelectTrigger>
                <SelectContent>{heldTeachers.map(t => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}</SelectContent>
              </Select>
              {teachersError && <div role="alert" className="flex items-center gap-2 text-sm text-destructive">선생님 목록을 불러오지 못했습니다.
                <Button size="sm" variant="outline" onClick={() => setTeachersReload(n => n + 1)}>다시 불러오기</Button>
              </div>}
            </div>}
            {skipPin && studentUserId && (
              <CoachingDraftButton key={`coach-${approvalId}`} approvalId={approvalId} disabled={saving} onInsert={(draft) => setMemo((m) => mergeCoachingDraft(m, draft))} />
            )}
            <StructuredMemoInput value={memo} onChange={setMemo} disabled={saving} />

            {studentUserId && (
              <TeachingQnaPanel
                studentUserId={studentUserId}
                sentenceId={sentenceId}
                role="teacher"
              />
            )}

            {skipPin && studentUserId && (
              <AnnotationLayer
                sentenceId={sentenceId}
                studentId={studentUserId}
                canEdit
                scope="memo"
                extraBottomPx={0}
                toolbarClassName="absolute right-0 -top-1 z-30"
              />
            )}
          </div>
        </div>
        </div>

        <DialogFooter className="shrink-0 bg-background border-t border-border flex-wrap gap-2 sm:justify-between pt-3 pb-1">
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
              취소
            </Button>
            <Button
              variant="ghost"
              onClick={() => saveDraft()}
              disabled={saving}
              title="작성 중인 평가 등급·코칭 메모·칭찬을 임시저장합니다. 창을 닫아도 유지됩니다."
            >
              <Save className="w-4 h-4 mr-1" /> 임시저장
            </Button>
            {draftSavedAt && (
              <span className="self-center text-[11px] text-muted-foreground">
                임시저장됨 {new Date(draftSavedAt).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" })}
              </span>
            )}
            {studentUserId && (
              <Button
                variant={teaching ? "secondary" : "outline"}
                className={teaching ? "" : "border-sky-500/60 text-sky-700 hover:bg-sky-500/10 dark:text-sky-300"}
                onClick={beginTeaching}
                disabled={saving}
                title="학생 화면에 원문·학생 해석을 띄우고 메모를 실시간 중계합니다"
              >
                <GraduationCap className="w-4 h-4 mr-1" /> {teaching ? "티칭 중" : "티칭 시작"}
              </Button>
            )}
            {isHeldMode ? (
              <Button
                variant="outline"
                className="border-rose-500/60 text-rose-700 hover:bg-rose-500/10 dark:text-rose-300"
                onClick={remove}
                disabled={saving}
                title="보류 항목 삭제"
              >
                <Trash2 className="w-4 h-4 mr-1" /> 삭제
              </Button>
            ) : (
              <Button
                variant="outline"
                className="border-amber-500/60 text-amber-700 hover:bg-amber-500/10 dark:text-amber-300"
                onClick={hold}
                disabled={saving}
                title="지금 판정하지 않고 나중에 자세히 첨삭"
              >
                <PauseCircle className="w-4 h-4 mr-1" /> 보류 (나중에 첨삭)
              </Button>
            )}
          </div>
          <Button
            onClick={submit}
            disabled={saving || !referentsReviewed || (!skipPin && pin.length < 4) || (!grade && !allCoachingResolved)}
            title={!referentsReviewed ? "대명사 지시어를 모두 검토해 주세요" : undefined}
          >
            {saving
              ? "저장 중..."
              : grade === "redo"
                ? "추가학습 요청 보내기"
                : !grade && allCoachingResolved
                  ? "해결완료로 승인"
                  : isHeldMode
                    ? "완료 (최종승인)"
                    : "승인하고 다음 문장으로"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
