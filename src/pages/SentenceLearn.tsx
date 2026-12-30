import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  ArrowLeft,
  Loader2,
  LogOut,
  Lock,
  Sparkles,
  Check,
  AlertTriangle,
  History,
  RotateCcw,
} from "lucide-react";
import Index from "@/pages/Index";
import { fetchPassageSource } from "@/lib/textbooks";

import { SENTENCES, type Sentence } from "@/data/sentences";
import { signOut, useAuth } from "@/hooks/useAuth";
import { LEVEL_LABEL, type LevelCode } from "@/lib/levels";
import { useLevelLabels } from "@/hooks/useLevelLabels";
import {
  fetchOwnerProgressForSentence,
  fetchSentenceProgress,
  upsertSentenceProgress,
  insertAttemptLog,
  fetchAttemptLogs,
  fetchAttemptCount,
  type AttemptLogRow,
} from "@/integrations/supabase/storage";
import { buildWordTest, type WordTestEntry } from "@/lib/wordTestBuilder";
import { fetchExtraction, extractedToEntries } from "@/lib/wordExtraction";
import { WordPreStep } from "@/components/learning/WordPreStep";
import { TranslationStep } from "@/components/learning/TranslationStep";
import { WordTestStep } from "@/components/learning/WordTestStep";
import { hydrateSentencesFromDb, loadSentenceByCode } from "@/lib/sentenceSource";
import { cn } from "@/lib/utils";
import { useViewMode } from "@/hooks/useViewMode";
import { gradeAnalysis, rateLabel, type OwnerDiffEntry } from "@/lib/analysisGrading";
import { fetchMyProfile, type StudentProfile } from "@/lib/studentProfile";
import { fetchMyOverrideForSentence } from "@/lib/studentPassageOverrides";
import { fetchTeachingQuestions } from "@/lib/teachingQuestions";
import {
  resolveEarlierIncompleteInAssignment,
  resolveNextAfterPass,
} from "@/lib/nextSentence";
import { AnalysisSkipRequestButton } from "@/components/learning/AnalysisSkipRequestButton";
import { applyMasterKeyFlags, isMasterKeyMode } from "@/lib/masterKeyMode";
import { autoRegisterUnitCompletionRequests } from "@/lib/unitCompletionRequests";
import { hasMasterForSentence } from "@/lib/masterAvailability";
import { AnalysisSubmitConfirmDialog } from "@/components/learning/AnalysisSubmitConfirmDialog";
import {
  decideTrack,
  fetchOpenRequest,
  createReviewRequest,
  cancelReviewRequest,
  subscribeMyRequest,
  type AnalysisReviewRequest,
} from "@/lib/analysisReview";
import {
  createApprovalRequest,
  fetchLatestApproval,
  subscribeMyApproval,
  applyApprovalToMyProgress,
  GRADE_LABEL,
  GRADE_BADGE_CLASS,
  type ApprovalGrade,
  type SentenceApproval,
} from "@/lib/sentenceApprovals";
import { ApprovalWaitingPanel } from "@/components/learning/ApprovalWaitingPanel";
import { Eye, Hourglass, ShieldCheck, HelpCircle, GraduationCap } from "lucide-react";
import { fetchClassSessions, summarizeClassSessions, classDateLabel, type ClassSessionSummary } from "@/lib/classSessions";

import { supabase } from "@/integrations/supabase/client";
import { shouldSkipPassedQnaSentence } from "@/lib/answeredQnaRedirect";
import { toast } from "@/hooks/use-toast";
import { StructuredMemoView } from "@/components/learning/StructuredMemoView";
import { requestTranslationAiReview } from "@/lib/translationAiReview";
import { requestReferentAiReview } from "@/lib/pronounReferentStore";
import { requestPunctuationAiReview } from "@/lib/punctuationMarkStore";
import { TeacherFeedbackPanel } from "@/components/student/TeacherFeedbackPanel";
import { TeachingQnaPanel } from "@/components/learning/TeachingQnaPanel";
import { PraiseSparkle } from "@/components/learning/PraiseSparkle";

import { memoToPlainText } from "@/lib/approvalMemo";
import { pickPraise, pickComebackPraise } from "@/lib/praisePhrases";
import { getCurrentUserId, waitForAuthReady } from "@/lib/authState";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { checkMySkeleton, ensureSkeleton, sentenceWords, missingConjunctionUnits, shouldCheckSkeletonOnEntry, skeletonLocksTranslationTab } from "@/lib/analysisSkeleton";
import { SkeletonGatePanel } from "@/components/learning/SkeletonGatePanel";
import { allowsRelearningTranslation, teacherRelearningStep, relearningEntryState, resolveRelearningChoice, resumeRelearningStep, RELEARNING_STEP_LABELS, type RelearningStep } from "@/lib/learningStepPolicy";
import { fetchLatestWordPre } from "@/lib/wordPre";

type Step = "pre" | "wordtest" | "analysis" | "translation";

const STEP_LABELS: Record<Step, string> = {
  pre: "1. 단어 학습",
  wordtest: "2. 단어 테스트",
  analysis: "3. 구문 분석",
  translation: "4. 한글 해석",
};

const STEP_ORDER: Step[] = ["pre", "wordtest", "analysis", "translation"];

const LEARN_LOAD_TIMEOUT_MS = 12000;

const withLearnLoadTimeout = async <T,>(promise: PromiseLike<T>, label: string): Promise<T> => {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => {
      reject(new Error(`${label} 요청 시간이 초과되었습니다`));
    }, LEARN_LOAD_TIMEOUT_MS);
  });

  try {
    return await Promise.race([Promise.resolve(promise), timeout]);
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
};

const SentenceLearn = () => {
  const { sentenceId } = useParams<{ sentenceId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const [skippedSentence, setSkippedSentence] = useState(false);
  const { roles } = useAuth();
  const { setMode } = useViewMode();
  const { displayStudent: levelDisplay } = useLevelLabels();
  const isStaff = roles.includes("teacher") || roles.includes("admin");
  // 요청함 "마스터 등록"으로 진입 — 단어 단계 없이 분석·한글 해석만 입력하면 등록 완료
  const masterMode = useMemo(() => isMasterKeyMode(location.search, roles), [location.search, roles]);
  const [masterRegistered, setMasterRegistered] = useState<null | "ok" | "missing">(null);
  // 라운드 모델: ?assignment=<id> 로 특정 회독 진행행을 격리해서 다룬다.
  const assignmentIdParam = useMemo(() => {
    if (typeof window === "undefined") return null;
    return new URLSearchParams(window.location.search).get("assignment") || null;
  }, [sentenceId, location.search]);
  const readMyProg = (sid: string) => fetchSentenceProgress(sid, assignmentIdParam);
  const writeMyProg = (
    sid: string,
    patch: Parameters<typeof upsertSentenceProgress>[1],
  ) => upsertSentenceProgress(sid, { assignmentId: assignmentIdParam, ...patch });
  const [sentence, setSentence] = useState<Sentence | null>(null);
  /** 출처 라벨: "동아이병민 5과 · U1 본문1" */
  const [sourceLabel, setSourceLabel] = useState<string | null>(null);
  /** 이 과의 주요어법(선생님이 수동 등록) */
  const [keyGrammar, setKeyGrammar] = useState<string[]>([]);

  useEffect(() => {
    if (!sentence?.id) {
      setSourceLabel(null);
      setKeyGrammar([]);
      return;
    }
    let alive = true;
    fetchPassageSource(sentence.id)
      .then((s) => {
        if (!alive || !s) return;
        const publisher = s.seriesTitle ?? s.textbookTitle;
        const book =
          publisher && s.volumeNo != null ? `${publisher} ${s.volumeNo}과` : publisher;
        const unit = s.unitTitle ? `U${s.unitNo ?? ""} ${s.unitTitle}`.trim() : null;
        setSourceLabel([book, unit].filter(Boolean).join(" · ") || null);
        setKeyGrammar(s.keyGrammar ?? []);
      })
      .catch(() => setSourceLabel(null));
    return () => {
      alive = false;
    };
  }, [sentence?.id]);



  const [loading, setLoading] = useState(true);
  const [loadingStage, setLoadingStage] = useState<string | null>(null);

  const [entries, setEntries] = useState<WordTestEntry[]>([]);
  const [preDone, setPreDone] = useState(false);
  const [analysisDone, setAnalysisDone] = useState(false);
  const [translationDone, setTranslationDone] = useState(false);
  const [wordtestDone, setWordtestDone] = useState(false);
  const [wordTestResult, setWordTestResult] = useState<{ passed: boolean; score: number } | null>(null);
  const [step, setStep] = useState<Step>("pre");
  const [relearning, setRelearning] = useState(false);
  const [relearningChoiceOpen, setRelearningChoiceOpen] = useState(false);
  const [relearningStep, setRelearningStep] = useState<RelearningStep | null>(null);
  const [teacherAssignedStep, setTeacherAssignedStep] = useState<RelearningStep | null>(null);
  const relearningTranslationAllowed = allowsRelearningTranslation(relearning, relearningStep);
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [previousStatus, setPreviousStatus] = useState<"pending" | "pass" | "fail" | "hold">("pending");
  const [showFailIntro, setShowFailIntro] = useState(false);
  const [attemptLogs, setAttemptLogs] = useState<AttemptLogRow[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [hintWrongOwnerIds, setHintWrongOwnerIds] = useState<Set<string>>(new Set());
  const [sessionStartedAt] = useState<string>(() => new Date().toISOString());
  const [translationText, setTranslationText] = useState<string>("");
  const [analysisGrade, setAnalysisGrade] = useState<{ rate: number; passed: boolean; diffs: OwnerDiffEntry[]; hasMaster: boolean } | null>(null);
  const [analysisRate, setAnalysisRate] = useState(0);
  /** 분석 화면에서 아직 성격을 고르지 않은 문장부호 개수 (0이어야 해석으로 넘어간다) */
  const [punctuationMissing, setPunctuationMissing] = useState(0);
  const [shapeOptionsMissing, setShapeOptionsMissing] = useState(0);
  const [analysisHasMaster, setAnalysisHasMaster] = useState(false);
  const [analysisMasterLoaded, setAnalysisMasterLoaded] = useState(false);
  // C — 클라우드 hydrate 실패 시 학생에게 노출할 상태 (무음 실패 방지).
  const [hydrationError, setHydrationError] = useState<string | null>(null);
  const [qnaGateOnly, setQnaGateOnly] = useState(false);
  const handleQnaOpenCountChange = useCallback(async (count: number) => {
    if (count !== 0 || !sentenceId) return;
    try {
      // 현재 문장이 아직 미완료(통과 전)라면 다음 문장으로 보내지 않고
      // 게이트를 해제해 학습 화면으로 되돌린다. (답변 직후 진도가 건너뛰어지는 문제 방지)
      const prog = await fetchSentenceProgress(sentenceId, assignmentIdParam);
      if (prog?.status !== "pass") {
        setQnaGateOnly(false);
        setHydrationReloadNonce((value) => value + 1);
        return;
      }
      const next = await resolveNextAfterPass(sentenceId, assignmentIdParam);
      if (next.sentence && next.sentence.id !== sentenceId) {
        const qs = next.assignmentId
          ? `?assignment=${encodeURIComponent(next.assignmentId)}`
          : "";
        navigate(`/learn/sentence/${encodeURIComponent(next.sentence.id)}${qs}`, {
          replace: true,
        });
        return;
      }
      navigate("/learn", { replace: true });
    } catch {
      setQnaGateOnly(false);
      setHydrationReloadNonce((value) => value + 1);
    }
  }, [assignmentIdParam, navigate, sentenceId]);
  const [hydrationReloadNonce, setHydrationReloadNonce] = useState(0);
  /** onAnalysisProgress 콜백 도착 횟수 — Index.tsx의 fetchMasterAnswers 비동기 race를 닫기 위한 카운터.
   * Index.tsx의 progress effect는 masterOwnerIds를 dep으로 가지므로 fetch 완료 후 반드시 한 번 더 호출됨.
   * 따라서 callback ≥ 2회이거나 hasMaster=true가 한 번이라도 관측되면 마스터 정보가 안정된 것으로 간주. */
  const masterCallbackCountRef = useRef(0);
  const [analysisCounts, setAnalysisCounts] = useState<{ filled: number; total: number }>({ filled: 0, total: 0 });
  const [analysisAnalyzableTotal, setAnalysisAnalyzableTotal] = useState(0);
  const [analysisAnalyzedFilled, setAnalysisAnalyzedFilled] = useState(0);
  const [analysisRequiredFilled, setAnalysisRequiredFilled] = useState(false);
  // 마스터키에 선생님이 "필수 분석"을 명시 지정한 지점 커버리지 (0이면 비율 게이트 사용)
  const [requiredTotal, setRequiredTotal] = useState(0);
  const [requiredDone, setRequiredDone] = useState(0);
  const [skipFlags, setSkipFlags] = useState<{ pre: boolean; analysis: boolean; translation: boolean; wordtest: boolean }>({
    pre: true,
    analysis: true,
    translation: true,
    wordtest: true,
  });
  const ANALYSIS_GATE = 0.6;
  // 학생 프로필 임계값 우선 — 없으면 기본 60%
  const analysisGate = profile?.analysis_pass_threshold ?? ANALYSIS_GATE;
  // 명시 필수 지점이 있으면 비율 게이트를 대체한다: 필수 지점 전체 분석 완료 필수.
  const requiredGateActive = requiredTotal > 0;
  const canAdvanceToTranslation =
    analysisMasterLoaded &&
    punctuationMissing === 0 &&
    shapeOptionsMissing === 0 &&
    (analysisDone ||
      (requiredGateActive
        ? requiredDone >= requiredTotal
        : analysisRate >= analysisGate));
  // AI 뼈대(SVOC) 게이트 — 분석 단계에서만 불러오고, 이미 분석을 마친 문장은 다시 막지 않는다.
  const queryClient = useQueryClient();
  const skeletonKey = ["analysis-skeleton", sentence?.id ?? ""];
  const skeletonQuery = useQuery({
    queryKey: skeletonKey,
    queryFn: () => ensureSkeleton(sentence!.id),
    enabled: !!sentence && step === "analysis",
    staleTime: Infinity,
    retry: false,
  });
  const [skeletonChecking, setSkeletonChecking] = useState(false);
  const [skeletonRegenerating, setSkeletonRegenerating] = useState(false);
  const [skeletonReviewRequired, setSkeletonReviewRequired] = useState(false);
  const skeletonApplies = !masterMode;
  const skeletonGateOn = skeletonApplies && skeletonQuery.data?.gate === true;
  const skeletonBlocked = skeletonApplies && (skeletonQuery.isLoading || skeletonQuery.isError);
  const teacherSkipApproved = skeletonQuery.data?.skippedByTeacher === true;
  // 모든 단어를 분석해 '분석 완료'가 되어도, 뼈대 확인을 통과하기 전에는 상단 탭으로 해석에 들어갈 수 없다.
  const skeletonTabLocked = skeletonLocksTranslationTab({
    applies: skeletonApplies,
    analysisIncluded: skipFlags.analysis,
    translationDone,
    skipApproved: teacherSkipApproved,
    unresolved: skeletonQuery.isLoading || skeletonQuery.isError,
    gate: skeletonQuery.data?.gate,
    passedAt: skeletonQuery.data?.passedAt,
  });
  const runSkeletonCheck = async () => {
    if (!sentence) return;
    setSkeletonChecking(true);
    try {
      const r = await checkMySkeleton(sentence.id, sentence.english, sentence.tokens);
      queryClient.setQueryData(skeletonKey, r);
      if (r.passed) {
        setSkeletonReviewRequired(false);
        setHintWrongOwnerIds(new Set());
        setSubmitDialogOpen(true);
        return;
      }
      setHintWrongOwnerIds(new Set(r.wrongOwnerIds));
      toast({
        title: `뼈대 ${r.unmetCount}곳이 아직 맞지 않아요`,
        description: r.answers
          ? "아래 정답과 틀린 표시를 확인해 주세요. 정답에 없는 자리에 추가한 S·V·O·C 표시는 지우거나 바르게 바꿔 주세요."
          : r.verbalRequired
            ? `S·V·O·C와 준동사 형태·용법을 다시 확인해 보세요. (틀린 횟수 ${r.wrongCount}/${r.revealAfter})`
            : `주절과 종속절의 S·V·O·C를 다시 확인해 보세요. (틀린 횟수 ${r.wrongCount}/${r.revealAfter})`,
        variant: "destructive",
      });
    } catch (e) {
      toast({
        title: "뼈대 채점을 하지 못했어요",
        description: `${e instanceof Error ? e.message : String(e)} — 잠시 후 '한글 해석' 버튼을 다시 눌러 주세요.`,
        variant: "destructive",
      });
    } finally {
      setSkeletonChecking(false);
    }
  };
  const regenerateSkeleton = async () => {
    if (!sentence) return;
    setSkeletonRegenerating(true);
    try {
      queryClient.setQueryData(skeletonKey, await ensureSkeleton(sentence.id, true));
      toast({ title: "AI 뼈대를 다시 만들었어요" });
    } catch (e) {
      toast({ title: "AI 뼈대를 다시 만들지 못했어요", description: e instanceof Error ? e.message : String(e), variant: "destructive" });
    } finally {
      setSkeletonRegenerating(false);
    }
  };
  const testWordResultForFinalSubmit = () => ({
    passed: !skipFlags.wordtest || wordtestDone || wordTestResult?.passed === true,
    score: !skipFlags.wordtest || wordtestDone ? 1 : (wordTestResult?.score ?? 0),
  });

  // 분석 제출 확인 다이얼로그
  const [submitDialogOpen, setSubmitDialogOpen] = useState(false);

  // 자기 첨삭 요청 상태
  const [openRequest, setOpenRequest] = useState<AnalysisReviewRequest | null>(null);
  const [requesting, setRequesting] = useState(false);
  const [currentAttemptNo, setCurrentAttemptNo] = useState(1);

  // 한글해석 제출 후 선생님 승인 게이트
  const [pendingApproval, setPendingApproval] = useState<SentenceApproval | null>(null);
  const [submittedTranslation, setSubmittedTranslation] = useState<string>("");

  // 첨삭 문답 패널용 내 user id
  const [myUserId, setMyUserId] = useState<string | null>(null);
  useEffect(() => {
    void getCurrentUserId().then((id) => setMyUserId(id ?? null));
  }, []);

  // 추가학습 요청 (선생님이 redo 등급으로 승인) — 기존 통과 기록은 유지하되 한 번 더 제출
  const [redoRequestedAt, setRedoRequestedAt] = useState<string | null>(null);
  const [redoMemo, setRedoMemo] = useState<string | null>(null);
  /** 재학습 회차 멘트 ("다시"/"견뎌") — 승인에 저장된 칭찬 한 줄 */
  const [redoMent, setRedoMent] = useState<string | null>(null);
  /** 이 문장을 수업에서 다룬 기록 — 수업 후 재학습할 때 안내 */
  const [classSession, setClassSession] = useState<ClassSessionSummary | null>(null);
  const [classSessionError, setClassSessionError] = useState(false);
  const [classSessionReload, setClassSessionReload] = useState(0);
  useEffect(() => {
    const sid = sentence?.id;
    if (!sid || !myUserId || !redoRequestedAt) { setClassSession(null); return; }
    let alive = true;
    setClassSessionError(false);
    fetchClassSessions(myUserId, [sid]).then((rows) => {
      if (alive) setClassSession(summarizeClassSessions(rows).get(sid) ?? null);
    }).catch(() => {
      if (!alive) return;
      setClassSessionError(true);
      toast({ title: "수업 기록을 불러오지 못했어요", variant: "destructive" });
    });
    return () => { alive = false; };
  }, [sentence?.id, myUserId, redoRequestedAt, classSessionReload]);

  // 최근 선생님 평가 결과 배너 (redo 제외 모든 등급 — 학생이 코멘트를 확인한 뒤 다음 문장으로 이동)
  const [lastEvaluation, setLastEvaluation] = useState<{
    grade: ApprovalGrade;
    memo: string | null;
    praise: string | null;
    comeback: boolean;
    sentenceId: string;
    at: string;
  } | null>(null);


  // sentence 변경 시 마스터 로드 게이트 리셋 + 800ms 안전망(외부 fetch가 어떤 이유로 늦거나 실패해도 진행 가능)
  useEffect(() => {
    setAnalysisMasterLoaded(false);
    setShapeOptionsMissing(0);
    masterCallbackCountRef.current = 0;
    if (!sentenceId) return;
    const t = window.setTimeout(() => setAnalysisMasterLoaded(true), 800);
    return () => window.clearTimeout(t);
  }, [sentenceId]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        setLoading(true);
        setQnaGateOnly(false);
        setLoadingStage("문장을 불러오는 중…");
        setHydrationError(null);
        // 현재 문장 1건(토큰 포함)과 사용자 정보를 병렬로 요청 — 직렬 대기 제거
        const onePromise = sentenceId
          ? withLearnLoadTimeout(loadSentenceByCode(sentenceId).catch(() => null), "현재 문장 불러오기")
          : Promise.resolve(null);
        const [one, prof0] = await Promise.all([
          onePromise,
          fetchMyProfile().catch(() => null),
        ]);
        if (!mounted) return;
        if (one) {
          const idx = SENTENCES.findIndex((s) => s.id === one.id);
          if (idx >= 0) SENTENCES[idx] = { ...SENTENCES[idx], ...one };
          else SENTENCES.push(one);
        }
        // 목록 hydrate (이어하기/다음 문장 계산용)
        setLoadingStage("학습 목록을 준비하는 중…");
        const myLevel = (prof0?.current_level ?? prof0?.start_level) as
          | LevelCode
          | undefined;
        await withLearnLoadTimeout(
          hydrateSentencesFromDb(false, myLevel ? { levels: [myLevel] } : undefined),
          "문장 목록 불러오기",
        );
        if (one) {
          const idx2 = SENTENCES.findIndex((s) => s.id === one.id);
          if (idx2 >= 0) SENTENCES[idx2] = { ...SENTENCES[idx2], ...one };
        }
        const found = (sentenceId ? SENTENCES.find((s) => s.id === sentenceId) : null) ?? one ?? null;

        if (!mounted) return;
        setSentence(found);

        if (!found) {
          setLoading(false);
          return;
        }

        const currentUserId = await getCurrentUserId();
        // 첨삭 질문은 과제 순서/학습 기록보다 먼저 확인한다. 이미 통과한 문장의
        // 질문에 답하러 직접 들어온 학생을 다른 문장으로 보내거나 로딩에 묶지 않는다.
        if (currentUserId) {
          const currentQuestions = await withLearnLoadTimeout(
            fetchTeachingQuestions(currentUserId, found.id),
            "첨삭 문답 불러오기",
          );
          if (currentQuestions.some((q) => !q.answered_at || q.verdict === "wrong")) {
            setQnaGateOnly(true);
            setLoading(false);
            return;
          }
          // 답변을 마친 뒤 이미 PASS인 예전 문장으로 다시 들어온 경우에는
          // 전체 학습 자료를 재로딩하지 않고 곧바로 다음 진도로 이동한다.
          if (currentQuestions.length > 0) {
            const currentProgress = await withLearnLoadTimeout(
              readMyProg(found.id),
              "첨삭 문답 진도 확인",
            );
            const restarting = new URLSearchParams(window.location.search).get("restart") === "1";
            if (shouldSkipPassedQnaSentence({
              status: currentProgress?.status,
              redoRequestedAt: (currentProgress as { redo_requested_at?: string | null } | null)?.redo_requested_at,
              restart: restarting,
            })) {
              const next = await withLearnLoadTimeout(
                resolveNextAfterPass(found.id, assignmentIdParam),
                "다음 진도 확인",
              );
              if (next.sentence && next.sentence.id !== found.id) {
                const qs = next.assignmentId
                  ? `?assignment=${encodeURIComponent(next.assignmentId)}`
                  : "";
                navigate(`/learn/sentence/${encodeURIComponent(next.sentence.id)}${qs}`, {
                  replace: true,
                });
              } else {
                navigate("/learn", { replace: true });
              }
              return;
            }
          }
        }

      // 특별과제: 앞 유닛/문장이 미완료면 그곳으로 강제 (1과-3을 먼저 여는 등 순서 이탈 방지)
      try {
        const earlier = await withLearnLoadTimeout(
          resolveEarlierIncompleteInAssignment(found.id, assignmentIdParam),
          "이어하기 위치 확인",
        );
        if (mounted && earlier && earlier.sentence.id !== found.id) {
          const qs = earlier.assignmentId
            ? `?assignment=${encodeURIComponent(earlier.assignmentId)}`
            : "";
          navigate(
            `/learn/sentence/${encodeURIComponent(earlier.sentence.id)}${qs}`,
            { replace: true },
          );
          return;
        }
      } catch (e) {
        console.warn("assignment sequence gate failed", e);
      }

      // restart=1 쿼리: 진행 플래그 리셋 후 처음부터 시작 (작성 데이터/시도 로그는 보존)
      const restartParam = new URLSearchParams(window.location.search).get("restart") === "1";
      if (restartParam) {
        try {
          await writeMyProg(found.id, {
            pre_done: false,
            word_test_done: false,
            analysis_done: false,
            translation_done: false,
            status: "pending",
          });
        } catch (e) {
          console.warn("restart reset failed", e);
        }
        // URL에서 restart 제거
        const url = new URL(window.location.href);
        url.searchParams.delete("restart");
        window.history.replaceState({}, "", url.toString());
      }

      setLoadingStage("진행 상태를 확인하는 중…");

      const [prog, extraction, owners, prof, logs, attemptCnt, assignRes, overrideRes] = await withLearnLoadTimeout(
        Promise.all([
          readMyProg(found.id),
          fetchExtraction(found.id),
          fetchOwnerProgressForSentence(found.id),
          prof0 ?? fetchMyProfile(),
          fetchAttemptLogs(found.id),
          fetchAttemptCount(found.id),
          // 특별과제 lookup (마감일 무관 · 본인) — 회독(assignment id)이 지정되면 그 회독의 옵션을 사용
          (async () => {
            if (!currentUserId) return null;
            if (assignmentIdParam) {
              const { data } = await supabase
                .from("assignments")
                .select("include_pre, include_analysis, include_translation, include_wordtest")
                .eq("id", assignmentIdParam)
                .maybeSingle();
              return data;
            }
            const { data } = await supabase
              .from("assignments")
              .select("include_pre, include_analysis, include_translation, include_wordtest")
              .eq("sentence_id", found.id)
              .or(`student_id.eq.${currentUserId},student_id.is.null`)
              .order("created_at", { ascending: false })
              .limit(1)
              .maybeSingle();
            return data;
          })(),
          // 학생×지문 단위 학습 옵션 오버라이드 (단어학습 스킵 등)
          fetchMyOverrideForSentence(found.id),
        ]),
        "학습 진행상태 불러오기",
      );
      if (!mounted) return;
      const nextAttemptNo = attemptCnt + 1;
      setCurrentAttemptNo(nextAttemptNo);
      // 현재 attempt에 대한 미해결 요청(있으면 표시)
      const openReq = await withLearnLoadTimeout(
        fetchOpenRequest(found.id, nextAttemptNo),
        "첨삭 요청 상태 불러오기",
      );
      if (mounted) setOpenRequest(openReq);

      // 한글해석 제출 후 선생님 승인 대기 행 hydrate (pass 전 sentence_progress.status는 pending)
      const latestApproval = await withLearnLoadTimeout(
        fetchLatestApproval(found.id, currentUserId ?? undefined, assignmentIdParam),
        "승인 상태 불러오기",
      );
      const progStatus = (prog?.status ?? "pending") as "pending" | "pass" | "fail" | "hold";
      // 메인덱·특별과제 모두 승인 없이 계속 진행 — 승인 대기 화면으로 막지 않는다.
      const gateOnPending = false;
      // 재학습 요청이 걸려 있거나 학생이 "다시 하기"로 들어온 경우에는
      // 자동으로 pass 처리하고 다음 문장으로 넘기지 않는다. (이 문장을 다시 풀어야 함)
      const redoAt =
        (prog as { redo_requested_at?: string | null } | null)?.redo_requested_at ?? null;
      // 재학습 요청 이후에 이미 다시 제출(승인 요청 생성)했다면 잠금은 해제된 것으로 본다.
      const resubmittedAfterRedo =
        !!redoAt &&
        !!latestApproval?.created_at &&
        new Date(latestApproval.created_at).getTime() > new Date(redoAt).getTime();
      const redoPending = !!redoAt && !resubmittedAfterRedo;
      const assignedRelearningStep = teacherRelearningStep(redoPending, latestApproval?.grade, latestApproval?.redo_start_step);
      setTeacherAssignedStep(masterMode ? null : assignedRelearningStep);
      setRelearning(!masterMode && (restartParam || redoPending));
      setRelearningStep(masterMode ? null : assignedRelearningStep);
      setRelearningChoiceOpen(!masterMode && !assignedRelearningStep && (restartParam || redoPending));

      // 현재 문장에 답하지 않은(또는 오답 판정된) 첨삭 질문이 있으면
      // 이 문장에 머물러 답하게 한다. 미답변 질문이 2개 이상 다른 문장에 걸려 있을 때
      // resolveNextAfterPass 가 서로 다른 문장으로 리다이렉트하며 무한 루프에 빠지는 걸 막는다.
      let currentHasOpenQna = false;
      try {
        const tq = await withLearnLoadTimeout(
          fetchTeachingQuestions(currentUserId ?? "", found.id),
          "첨삭 문답 불러오기",
        );
        currentHasOpenQna = tq.some((q) => !q.answered_at || q.verdict === "wrong");
      } catch {
        currentHasOpenQna = false;
      }

      const keepHere = restartParam || redoPending || currentHasOpenQna || masterMode;
      if (mounted && latestApproval?.status === "pending" && gateOnPending) {
        setPendingApproval(latestApproval);
      } else if (
        mounted &&
        !keepHere &&
        (latestApproval?.status === "held" ||
          (latestApproval?.status === "pending" && !gateOnPending) ||
          (latestApproval?.status === "approved" &&
            latestApproval.grade &&
            latestApproval.grade !== "redo"))
      ) {

        // 승인/보류면 progress를 pass로 맞춘 뒤 다음 문장으로
        if (progStatus !== "pass") {
          await applyApprovalToMyProgress(latestApproval, assignmentIdParam);
        }
        const r = await resolveNextAfterPass(found.id, assignmentIdParam);
        if (r.sentence && r.sentence.id !== found.id) {
          const qs = r.assignmentId
            ? `?assignment=${encodeURIComponent(r.assignmentId)}`
            : "";
          navigate(`/learn/sentence/${encodeURIComponent(r.sentence.id)}${qs}`);
          return;
        }
      }

      // 특별과제의 단계 포함 여부 — 없으면 기본(모두 true)
      // 학생×지문 override (skip_pre)가 켜져 있으면 단어학습(pre)을 OFF로 강제
      const overrideSkipPre = !!overrideRes?.skip_pre;
      if (mounted) setSkippedSentence(!!overrideRes?.skip_sentence);
      const flags = applyMasterKeyFlags({
        pre: overrideSkipPre ? false : (assignRes ? !!assignRes.include_pre : true),
        analysis: assignRes ? !!assignRes.include_analysis : true,
        translation: assignRes ? !!assignRes.include_translation : true,
        wordtest: assignRes ? !!assignRes.include_wordtest : true,
      }, masterMode);
      if (!masterMode && assignedRelearningStep) {
        flags.translation = true;
        if (assignedRelearningStep !== "translation") flags.analysis = true;
        if (assignedRelearningStep === "pre") flags.pre = true;
      }
      if (mounted) setMasterRegistered(null);
      setSkipFlags(flags);

      // OFF 단계는 자동으로 done 처리 (DB에도 upsert)
      let preDoneEff = !!prog?.pre_done;
      let analysisDoneEff = !!prog?.analysis_done;
      let translationDoneEff = !!prog?.translation_done;
      const autoPatch: Record<string, boolean> = {};
      if (!flags.pre && !preDoneEff) {
        preDoneEff = true;
        autoPatch.pre_done = true;
      }
      if (!flags.analysis && !analysisDoneEff) {
        analysisDoneEff = true;
        autoPatch.analysis_done = true;
      }
      if (!flags.translation && !translationDoneEff) {
        translationDoneEff = true;
        autoPatch.translation_done = true;
      }
      if (Object.keys(autoPatch).length > 0) {
        try {
          await writeMyProg(found.id, autoPatch);
        } catch (e) {
          console.warn("auto-skip upsert failed", e);
        }
      }

      // 첫 학습과 재학습은 뼈대 통과를 확인한다. 과거 해석 열람은 이전 단계로 되돌리지 않는다.
      let skeletonReviewRequiredEff = false;
      let currentRedoAnalysisPassed = false;
      if (assignedRelearningStep !== "translation" && shouldCheckSkeletonOnEntry({
        masterMode,
        analysisIncluded: flags.analysis,
        translationDone: translationDoneEff,
        redoRequested: !!prog?.redo_requested_at,
      })) {
        try {
          const sk = await ensureSkeleton(found.id);
          currentRedoAnalysisPassed = !sk.gate || sk.requiredTotal === 0 || (!!sk.passedAt && !!redoAt && new Date(sk.passedAt).getTime() >= new Date(redoAt).getTime());
          // 선생님이 요청을 승인한 경우에도 passedAt이 생기므로 다음 접속에서는 해석 단계부터 연다.
          if (sk.gate && sk.passedAt) analysisDoneEff = true;
          else if (sk.gate) {
            analysisDoneEff = false;
            skeletonReviewRequiredEff = true;
          }
        } catch (e) {
          console.warn("[skeleton] 통과 기록 확인 실패", e);
          analysisDoneEff = false; // 분석 단계의 안내 배너에서 다시 불러오게 한다
          skeletonReviewRequiredEff = true;
        }
      }
      setSkeletonReviewRequired(skeletonReviewRequiredEff);

      setPreDone(preDoneEff);
      setAnalysisDone(analysisDoneEff);
      setTranslationDone(translationDoneEff);
      setProfile(prof);
      setAttemptLogs(logs);
      const status = (prog?.status ?? "pending") as "pending" | "pass" | "fail" | "hold";
      setPreviousStatus(status);
      setRedoRequestedAt((prog as { redo_requested_at?: string | null } | null)?.redo_requested_at ?? null);
      setRedoMemo((prog as { last_redo_memo?: string | null } | null)?.last_redo_memo ?? null);


      // 미통 + 힌트 모드 ON → 직전 시도의 wrong owner_id 추출
      if (status === "fail" && prof?.hint_mode_enabled && logs.length > 0) {
        const latest = logs[0];
        const diffs = (latest.owner_diff as OwnerDiffEntry[]) ?? [];
        setHintWrongOwnerIds(new Set(diffs.map((d) => d.owner_id)));
      }

      // 미통 진입 시 인트로 노출 (보류는 미노출)
      if (status === "fail" && !masterMode) {
        setShowFailIntro(true);
      }

      let built: WordTestEntry[] = [];
      if (extraction && extraction.words.length > 0) {
        built = extractedToEntries(extraction.words);
      } else {
        const ownerSurfaces: Record<string, string> = {};
        found.tokens.forEach((t) => {
          if (t.type === "analyzable") ownerSurfaces[t.id] = t.text;
        });
        const progressMap: Record<string, unknown> = {};
        const completed: string[] = [];
        owners.forEach((o) => {
          progressMap[o.owner_id] = o.progress as object;
          if (o.completed) completed.push(o.owner_id);
        });
        built = buildWordTest(
          ownerSurfaces,
          progressMap as Parameters<typeof buildWordTest>[1],
          completed,
        );
      }
      setEntries(built);

      // 초기 step 결정 — 이미 뒤 단계까지 온 학생은 이전 단계로 되돌리지 않음
      const wordTestPassedRow = await withLearnLoadTimeout(
        supabase
          .from("word_test_results")
          .select("passed, mode")
          .eq("sentence_id", found.id)
          .eq("user_id", currentUserId ?? "")
          .eq("passed", true),
        "단어 테스트 결과 불러오기",
      );
      const passedModes = new Set(((wordTestPassedRow.data ?? []) as { mode: string }[]).map((r) => r.mode));
      const wordtestAllPassed = passedModes.has("spell") && passedModes.has("meaning") && passedModes.has("mixed");

      // 추출된 단어가 없으면 pre/wordtest는 자동 done 처리 → '구문 분석'에서 시작
      const hasWords = built.length > 0;
      const wtEff = !!prog?.word_test_done || wordtestAllPassed || analysisDoneEff || translationDoneEff || !hasWords || !flags.wordtest;
      const preEff = preDoneEff || wtEff || analysisDoneEff || translationDoneEff || !hasWords;
      setPreDone(preEff);
      setWordtestDone(wtEff);

      if (!masterMode && assignedRelearningStep) {
        const entry = relearningEntryState(assignedRelearningStep);
        const currentWords = assignedRelearningStep === "pre" && redoAt
          ? await withLearnLoadTimeout(fetchLatestWordPre(found.id, redoAt), "재학습 단어 완료 불러오기") : null;
        const wordsDone = entry.preDone || !hasWords || !!currentWords?.completed;
        const testsDone = entry.wordtestDone || !hasWords || !flags.wordtest || wordtestAllPassed;
        setPreDone(wordsDone);
        setWordtestDone(testsDone);
        setAnalysisDone(entry.analysisDone || currentRedoAnalysisPassed);
        setTranslationDone(entry.translationDone);
        setStep(resumeRelearningStep(assignedRelearningStep, wordsDone, testsDone, currentRedoAnalysisPassed));
      }
      else if (masterMode) setStep("analysis");
      else if (skeletonReviewRequiredEff) setStep("analysis");
      else if (translationDoneEff) setStep("translation");
      else if (analysisDoneEff && flags.translation) setStep("translation");
      else if (!preEff && flags.pre) setStep("pre");
      else if (!wtEff && flags.wordtest) setStep("wordtest");
      else if (!analysisDoneEff && flags.analysis) setStep("analysis");
      else setStep("translation");

      setLoading(false);
      } catch (e) {
        console.error("[SentenceLearn] load failed", e);
        if (!mounted) return;
        setHydrationError("학습 내용을 불러오지 못했습니다. 다시 불러오기를 눌러 주세요.");
        setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [sentenceId, hydrationReloadNonce, location.key, masterMode]);

  // 학생: 본인 요청의 상태 변화(승인/거절/취소) 실시간 수신
  useEffect(() => {
    if (!sentence) return;
    const unsub = subscribeMyRequest(sentence.id, currentAttemptNo, (row) => {
      // 본인 요청만 반영
      setOpenRequest((prev) => {
        if (row.status === "approved" || row.status === "pending") return row;
        if (prev && prev.id === row.id) return null; // rejected/cancelled
        return prev;
      });
      if (row.status === "approved") {
        toast({
          title: "🎉 선생님분석본보기 요청이 승인됐어요",
          description: "선생님 분석본을 열어 확인하세요.",
        });
      }
      if (row.status === "rejected") {
        toast({
          title: "선생님분석본보기 요청이 반려됐어요",
          description: row.response_note ?? "선생님 메시지를 확인하세요.",
          variant: "destructive",
        });
      }
    });
    return unsub;
  }, [sentence, currentAttemptNo]);

  // 한글해석 승인 대기 행 실시간 구독 — 다른 기기/세션에서 승인되면 즉시 진행
  useEffect(() => {
    if (!sentence) return;
    let cancelled = false;
    (async () => {
      const uid = await getCurrentUserId();
      if (!uid || cancelled) return;
      const unsub = subscribeMyApproval(sentence.id, uid, (row) => {
        if (row.status === "pending") {
          // 승인 대기로 학습을 막지 않는다 (예전 attempt의 pending 행이 되살아나는 문제 방지)
          return;
        }
        if (row.status === "approved" || row.status === "held") {
          // Class coaching writes a resubmission request in the same transaction.
          // Read it before treating this coach approval as ordinary completion.
          void (async () => {
            if (row.status === "approved" && row.grade === "coach") {
              try {
                const progress = await fetchSentenceProgress(row.sentence_id, assignmentIdParam);
                if (cancelled) return;
                if (progress?.redo_requested_at) {
                  setHydrationReloadNonce((value) => value + 1);
                  return;
                }
              } catch (e) {
                if (cancelled) return;
                setHydrationError("재학습 요청을 불러오지 못했습니다. 다시 불러오기를 눌러 주세요.");
                toast({ title: "재학습 요청 확인 실패", description: String(e), variant: "destructive" });
                return;
              }
            }
            if (!cancelled) await advanceAfterApproval(row);
          })();
        }
      }, assignmentIdParam);
      if (cancelled) unsub();
      else (window as any).__sa_unsub__ = unsub;
    })();
    return () => {
      cancelled = true;
      const u = (window as any).__sa_unsub__;
      if (typeof u === "function") {
        u();
        (window as any).__sa_unsub__ = null;
      }
    };
  }, [sentence, navigate, assignmentIdParam]);

  const stepStates = useMemo(
    () => ({
      pre: { done: preDone, locked: analysisDone || translationDone, skipped: !skipFlags.pre },
      wordtest: { done: wordtestDone, locked: skipFlags.pre && !preDone, skipped: !skipFlags.wordtest },
      analysis: {
        done: analysisDone,
        locked: (teacherAssignedStep === "pre" && ((skipFlags.pre && !preDone) || (skipFlags.wordtest && !wordtestDone))) || (!relearning && ((skipFlags.pre && !preDone) || (skipFlags.wordtest && !wordtestDone) || (translationDone && !masterMode))),
        skipped: !skipFlags.analysis,
      },
      translation: {
        done: translationDone,
        locked: !relearningTranslationAllowed && (
          (skipFlags.pre && !preDone) ||
          (skipFlags.wordtest && !wordtestDone) ||
          (skipFlags.analysis && !analysisDone) ||
          skeletonTabLocked),
        skipped: !skipFlags.translation,
      },
    }),
    [preDone, wordtestDone, analysisDone, translationDone, skipFlags, masterMode, relearning, relearningTranslationAllowed, teacherAssignedStep, skeletonTabLocked],
  );

  /** 다음으로 진입 가능한 OFF가 아닌 단계로 자동 점프 */
  const advanceFrom = (current: Step) => {
    const flagOf: Record<Step, boolean> = {
      pre: skipFlags.pre,
      wordtest: skipFlags.wordtest,
      analysis: skipFlags.analysis,
      translation: skipFlags.translation,
    };
    const idx = STEP_ORDER.indexOf(current);
    for (let i = idx + 1; i < STEP_ORDER.length; i++) {
      if (flagOf[STEP_ORDER[i]]) {
        safeSetStep(STEP_ORDER[i]);
        return;
      }
    }
    // 마지막 단계까지 모두 완료 → translation에 머무름
    safeSetStep("translation");
  };

  /** 백워드 전이 차단: 한글해석 제출 후에는 이전 단계 진입 차단 */
  const safeSetStep = (next: Step) => {
    if (translationDone && next !== "translation" && !masterMode) {
      setStep("translation");
      return;
    }
    setStep(next);
  };

  /** Word test 종료(PASS/FAIL 무관) → 분석 채점 + attempt log 기록 + status 업데이트 */
  const recordAttempt = async (
    wordTest: { passed: boolean; score: number },
    opts?: { teacherOverride?: boolean },
  ) => {
    if (!sentence) return;
    try {
      // 마스터 미등록 문장은 analysisRate(전체 분석가능 owner 대비 채워진 비율)를 fallback rate로 사용 → 게이트 일관 적용
      const grade = await gradeAnalysis(sentence.id, { fallbackRate: analysisRate });
      const threshold = profile?.analysis_pass_threshold ?? ANALYSIS_GATE;
      const rateOk = grade.rate >= threshold;
      const requiredOk = grade.requiredOwnersFilled;
      // 마스터 미등록 문장은 attempt log에서 분석 통과로 잡지 않는다(가짜 점수 누적 방지).
      // 진행 자체는 proceedToTranslation의 'hold' 분기로 차단 없이 이어짐.
      const naturalAnalysisPassed = grade.hasMaster ? rateOk && requiredOk : false;
      const analysisPassed = opts?.teacherOverride ? true : naturalAnalysisPassed;
      // 단어시험이 OFF인 특별과제 → 단어시험을 자동 PASS 처리
      const wordTestPassed = opts?.teacherOverride ? true : (!skipFlags.wordtest ? true : wordTest.passed);
      const overallPass = analysisPassed && wordTestPassed;
      setAnalysisGrade({ rate: grade.rate, passed: analysisPassed, diffs: grade.diffs, hasMaster: grade.hasMaster });

      // 필수 owner 누락 안내 (학생에게) — override 시에는 생략
      if (!opts?.teacherOverride && grade.hasMaster && !requiredOk) {
        toast({
          title: "주절 S/V·접속절 V 분석이 필요해요",
          description: "정답률이 충분해도 주어/동사·접속절의 동사 분석은 모두 완료되어야 통과합니다.",
          variant: "destructive",
        });
      }

      // 학습 진입 경로 자동 판별 (URL 쿼리 → attempt_source)
      const sp = new URLSearchParams(window.location.search);
      let attemptSource: "regular" | "review" | "assignment" | "test" = "regular";
      if (sp.get("review") === "1" || previousStatus === "pass") attemptSource = "review";
      else if (sp.get("assignment")) attemptSource = "assignment";
      else if (sp.get("test") === "1") attemptSource = "test";

      const attemptCount = await fetchAttemptCount(sentence.id);
      // 마스터 부재 시 owner_diff 맨 앞에 마커를 끼워 후속 재채점/통계 로직에서 식별 가능하게 한다.
      const noMasterMarker = !grade.hasMaster
        ? [{ owner_id: "__no_master__", noMaster: true } as unknown as OwnerDiffEntry]
        : [];
      const teacherMarker = opts?.teacherOverride
        ? [{ owner_id: "__teacher_override__", teacherOverride: true } as unknown as OwnerDiffEntry]
        : [];
      const ownerDiffPayload = [...teacherMarker, ...noMasterMarker, ...grade.diffs];
      // attempt_log.analysis_match_rate는 NOT NULL 컬럼이므로 마스터 부재 시 0으로 기록 (NULL 저장은 스키마 변경 필요 → 별도 작업).
      const attemptRate = grade.hasMaster ? grade.rate : 0;
      await insertAttemptLog({
        sentence_id: sentence.id,
        attempt_no: attemptCount + 1,
        analysis_match_rate: attemptRate,
        analysis_passed: analysisPassed,
        word_test_score: wordTest.score,
        word_test_passed: wordTestPassed,
        owner_diff: ownerDiffPayload,
        translation_text: translationText || null,
        started_at: sessionStartedAt,
        completed_at: new Date().toISOString(),
        attempt_source: attemptSource,
      });

      // 복습(이미 PASS한 sentence) 진입 시 status를 fail로 덮어쓰지 않음 — attempt만 누적
      // 또한 한글해석 제출 직전에 이미 PASS 처리된 경우(translation onSubmitted)도 동일하게 보호
      const existingProg = await readMyProg(sentence.id);
      const alreadyPass = previousStatus === "pass" || existingProg?.status === "pass";
      if (alreadyPass && !overallPass) {
        // 복습 실패: status 유지(PASS), word_test_done만 갱신
        await writeMyProg(sentence.id, {
          word_test_done: wordTestPassed,
        });
      } else {
        const nextStatus: "pass" | "fail" = overallPass ? "pass" : "fail";
        // 마스터 부재 시 sentence_progress.analysis_match_rate는 건드리지 않음
        // (proceedToTranslation에서 status='hold' + match_rate=NULL로 최종 정리됨).
        await writeMyProg(sentence.id, {
          word_test_done: wordTestPassed,
          ...(analysisPassed || opts?.teacherOverride ? { analysis_done: true } : {}),
          ...(grade.hasMaster ? { analysis_match_rate: grade.rate } : {}),
          status: nextStatus,
          passed_at: nextStatus === "pass" ? new Date().toISOString() : null,
        });
      }

      if (opts?.teacherOverride) {
        setPreviousStatus("pass");
      }
    } catch (e) {
      console.error("attempt log failed", e);
      toast({ title: "기록 저장 실패", description: String(e), variant: "destructive" });
    }
  };

  /** 재학습 배너용 회차 멘트 — 승인에 저장된 칭찬 한 줄("다시"/"견뎌")을 불러온다 */
  useEffect(() => {
    if (!redoRequestedAt || !myUserId || !sentence?.id) return;
    let alive = true;
    (async () => {
      try {
        const { data } = await supabase
          .from("sentence_approvals")
          .select("praise_text")
          .eq("user_id", myUserId)
          .eq("sentence_id", sentence.id)
          .eq("grade", "redo")
          .eq("status", "approved")
          .order("approved_at", { ascending: false })
          .limit(1);
        if (!alive) return;
        const row = data?.[0] as { praise_text?: string | null } | undefined;
        setRedoMent(row?.praise_text?.trim() || null);
      } catch {
        /* 멘트가 없으면 기존 배너 문구만 표시한다 */
      }
    })();
    return () => {
      alive = false;
    };
  }, [redoRequestedAt, myUserId, sentence?.id]);

  const handleSkipToNext = async (fromSentenceId?: string) => {
    const sid = fromSentenceId ?? sentence?.id;
    if (!sid) {
      navigate("/learn");
      return;
    }
    const r = await resolveNextAfterPass(sid, assignmentIdParam);
    if (r.sentence) {
      if (r.redoLock) {
        toast({
          title: "재학습 먼저 완료해 주세요",
          description:
            memoToPlainText(r.redoMemo ?? null) ||
            "선생님이 다시 학습을 요청한 문장으로 이동합니다.",
        });
      } else if (r.qnaLock) {
        toast({
          title: "선생님 질문에 먼저 답해 주세요",
          description: r.qnaQuestion ?? "첨삭 문답이 도착했어요.",
        });
      }
      const qs = r.assignmentId
        ? `?assignment=${encodeURIComponent(r.assignmentId)}`
        : "";
      navigate(`/learn/sentence/${encodeURIComponent(r.sentence.id)}${qs}`);
    } else {
      navigate("/learn");
    }

  };

  const advanceAfterApproval = async (approval: SentenceApproval) => {
    setPendingApproval(null);
    const isHeld = approval.status === "held";
    if (!isHeld && approval.grade === "redo") {
      const ment = approval.praise_text?.trim() || null;
      setRedoRequestedAt(approval.approved_at ?? new Date().toISOString());
      setRedoMemo(approval.memo);
      setRedoMent(ment);
      const selected = teacherRelearningStep(true, approval.grade, approval.redo_start_step);
      setTeacherAssignedStep(selected);
      if (selected) beginRelearning(selected, selected);
      toast({
        title: ment ? `${ment} — 선생님 추가학습 요청` : "선생님 추가학습 요청",
        description: memoToPlainText(approval.memo) || "한 번 더 제출해 주세요.",
      });
      return;
    }
    // 다른 등급(excellent/good/fair/poor) 또는 보류: 배너 표시 후 자동으로 다음 문장 이동.
    try {
      await applyApprovalToMyProgress(approval);
      setPreviousStatus("pass");
      // 재학습(추가학습) 요청을 해결하고 최종 통과한 경우 — 등급과 무관하게 칭찬
      // (선생님이 승인창에서 "해결됨" 체크 후 승인한 경우도 포함)
      const isComeback =
        !isHeld &&
        !!approval.grade &&
        (!!redoRequestedAt || !!approval.resolved_feedback);
      const praiseLine = isComeback
        ? pickComebackPraise(approval.praise_text)
        : !isHeld && approval.grade
          ? pickPraise(approval.grade, approval.praise_text)
          : null;
      if (isComeback) {
        setRedoRequestedAt(null);
        setRedoMemo(null);
        setRedoMent(null);
      }
      if (!isHeld && approval.grade) {
        setLastEvaluation({
          grade: approval.grade,
          memo: approval.memo,
          praise: praiseLine,
          comeback: isComeback,
          sentenceId: approval.sentence_id,
          at: approval.approved_at ?? new Date().toISOString(),
        });
      }
      toast({
        title: isHeld
          ? "📝 선생님이 첨삭을 나중에 해주실 거예요"
          : praiseLine
            ? praiseLine
            : `✅ 선생님 평가: ${approval.grade ? GRADE_LABEL[approval.grade] : "승인"}`,
        description: "잠시 후 다음 문장으로 이동합니다.",
      });
      // 칭찬 문구를 읽고 연출이 자연스럽게 끝날 만큼만 대기.
      const delay =
        praiseLine && (approval.grade === "excellent" || isComeback) ? 2200 : 1600;
      window.setTimeout(() => {
        void handleSkipToNext(approval.sentence_id);
      }, delay);
    } catch (e) {
      toast({
        title: "평가 적용 실패",
        description: String(e),
        variant: "destructive",
      });
    }
  };


  const startRetryNow = () => {
    setShowFailIntro(false);
    if (teacherAssignedStep) { beginRelearning(teacherAssignedStep); return; }
    setRelearning(true);
    setRelearningChoiceOpen(true);
  };

  const beginRelearning = (requested: RelearningStep, assigned: RelearningStep | null = teacherAssignedStep) => {
    const selected = resolveRelearningChoice(assigned, requested);
    setRelearning(true);
    setRelearningStep(selected);
    setRelearningChoiceOpen(false);
    const entry = relearningEntryState(selected);
    setTranslationDone(entry.translationDone);
    setAnalysisDone(entry.analysisDone);
    setPreDone(entry.preDone);
    setWordtestDone(entry.wordtestDone);
    setPendingApproval(null);
    setSkipFlags((flags) => ({
      ...flags,
      translation: true,
      analysis: selected !== "translation" ? true : flags.analysis,
      pre: selected === "pre" ? true : flags.pre,
    }));
    setStep(selected);
  };

  /** 분석 → translation 전환 (다이얼로그 confirm 시) */
  const proceedToTranslation = async () => {
    if (!sentence) return;
    // ⚡ 낙관적 진입: 학생 화면을 즉시 한글해석으로 전환한다.
    // 저장(upsertSentenceProgress)은 백그라운드에서 fire-and-forget으로 처리.
    // 이렇게 하지 않으면 네트워크가 한 번이라도 지연될 때 학생이 다이얼로그/로딩에 갇힘.
    const sid = sentence.id;
    const sentenceHasMaster = analysisHasMaster;
    const rateForSave = analysisRate;

    setWordtestDone(true);
    setAnalysisDone(true);
    advanceFrom("analysis");

    // 마스터키 없을 때만 안내 토스트(차단 아님) — 마스터 등록 중에는 생략
    if (!sentenceHasMaster && !masterMode) {
      toast({
        title: "선생님 채점 대기 중",
        description: "정답 등록 후 자동 채점됩니다. 한글 해석을 계속 진행하세요.",
      });
    }

    // 저장은 백그라운드 — 실패해도 학생 진행은 막지 않는다.
    void (async () => {
      try {
        if (sentenceHasMaster) {
          await writeMyProg(sid, {
            word_test_done: true,
            analysis_done: true,
            analysis_match_rate: rateForSave,
          });
        } else {
          // 이미 통과/미통과로 끝난 문장을 다시 열었을 때 "보류"로 되돌리면
          // 진도 계산에서 미완료로 잡혀 같은 문장이 반복된다 → 완료 상태는 유지.
          const keepFinal = previousStatus === "pass" || previousStatus === "fail";
          await writeMyProg(sid, {
            word_test_done: true,
            analysis_done: true,
            analysis_match_rate: null,
            ...(keepFinal ? {} : { status: "hold" as const }),
          });
        }
      } catch (e) {
        console.warn("[proceedToTranslation] background save failed", e);
        // 분석 본문 자체는 owner_progress에 이미 저장됨 → 단순 진행 플래그 저장만 실패한 상황.
        // 잠시 후 다음 자동저장 사이클이나 다음 단계 완료 시점에 다시 기록됨.
        toast({
          title: "진행 상태 저장이 잠시 지연됐어요",
          description: "한글 해석은 그대로 진행하셔도 됩니다. 곧 자동으로 다시 저장됩니다.",
        });
      }
    })();
  };

  /** 자기 첨삭 요청 생성 */
  const requestAnalysisReview = async () => {
    if (!sentence || requesting) return;
    setRequesting(true);
    try {
      const grade = await gradeAnalysis(sentence.id, { fallbackRate: analysisRate });
      const track = decideTrack({
        rate: grade.rate,
        requiredFilled: grade.requiredOwnersFilled,
        sentenceStatus: previousStatus,
      });
      if (!track) {
        toast({
          title: "요청을 보낼 수 없어요",
          description: "분석률 30% 이상이면 요청할 수 있어요.",
          variant: "destructive",
        });
        return;
      }
      const row = await createReviewRequest({
        sentence_id: sentence.id,
        attempt_no: currentAttemptNo,
        analysis_rate: grade.rate,
        required_filled: grade.requiredOwnersFilled,
        track,
      });
      setOpenRequest(row);
      toast({
        title: "요청을 보냈어요",
        description: `선생님 승인 대기 중 · ${track === "fail_assist" ? "미통 보조" : "정상"} 트랙`,
      });
    } catch (e) {
      const msg = String(e);
      toast({
        title: "요청 실패",
        description: msg.includes("uq_arr_open_per_attempt")
          ? "이미 진행 중인 요청이 있어요."
          : msg,
        variant: "destructive",
      });
    } finally {
      setRequesting(false);
    }
  };

  /** 본인 요청 취소 */
  const cancelMyRequest = async () => {
    if (!openRequest) return;
    try {
      await cancelReviewRequest(openRequest.id);
      setOpenRequest(null);
      toast({ title: "요청을 취소했어요" });
    } catch (e) {
      toast({ title: "취소 실패", description: String(e), variant: "destructive" });
    }
  };

  /** 5-state 요청 버튼 렌더 */
  const renderReviewRequestButton = () => {
    if (!sentence) return null;
    const hasMaster = analysisGrade?.hasMaster ?? analysisHasMaster;
    if (openRequest?.status === "approved") {
      return (
        <Button
          size="sm"
          className="bg-emerald-600 hover:bg-emerald-700 text-white"
          onClick={() => navigate(`/learn/compare/${encodeURIComponent(sentence.id)}`)}
        >
          <Eye className="w-4 h-4 mr-1" /> 정답 확인
        </Button>
      );
    }
    if (openRequest?.status === "pending") {
      return (
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 text-xs font-bold">
            <Hourglass className="w-3 h-3 animate-pulse" /> 승인 대기 중
            {openRequest.track === "fail_assist" && " · 미통 보조"}
          </span>
          <Button size="sm" variant="ghost" className="text-xs" onClick={cancelMyRequest}>
            취소
          </Button>
        </div>
      );
    }
    const rate = analysisGrade?.rate ?? analysisRate;
    const required = analysisGrade
      ? !analysisGrade.diffs.some((d) => d.status === "missing")
      : analysisRequiredFilled;
    const label = rateLabel(hasMaster);
    if (rate < analysisGate) {
      return (
        <Button size="sm" disabled variant="outline" className="text-xs">
          <Lock className="w-3 h-3 mr-1" /> 선생님분석본보기요청 ({label} {Math.round(rate * 100)}%)
        </Button>
      );
    }
    // 마스터 없음 → 30% 이상이면 normal 트랙으로 요청 가능
    if (!hasMaster) {
      return (
        <Button size="sm" onClick={requestAnalysisReview} disabled={requesting}>
          <ShieldCheck className="w-4 h-4 mr-1" /> 선생님분석본보기요청 ({label} {Math.round(rate * 100)}%)
        </Button>
      );
    }
    if (rate >= analysisGate && required) {
      return (
        <Button size="sm" onClick={requestAnalysisReview} disabled={requesting}>
          <ShieldCheck className="w-4 h-4 mr-1" /> 선생님분석본보기요청
        </Button>
      );
    }
    if (previousStatus === "fail" && rate >= 0.5) {
      return (
        <Button
          size="sm"
          variant="outline"
          className="border-amber-500 text-amber-700 hover:bg-amber-500/10 dark:text-amber-300"
          onClick={requestAnalysisReview}
          disabled={requesting}
        >
          🆘 선생님분석본보기요청 (미통 보조)
        </Button>
      );
    }
    return (
      <Button size="sm" disabled variant="outline" className="text-xs" title={`${Math.round(analysisGate * 100)}% 이상 또는 미통 후 요청 가능`}>
        <HelpCircle className="w-3 h-3 mr-1" /> 선생님분석본보기요청 ({Math.round(analysisGate * 100)}% 이상 또는 미통 후)
      </Button>
    );
  };

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-background p-6 text-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
        <div className="space-y-1">
          <div className="text-base font-semibold text-foreground">학습 내용을 불러오는 중이에요</div>
          <div className="text-sm text-muted-foreground">
            {loadingStage ?? "잠시만 기다려 주세요…"}
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={() => navigate("/learn")}>
          학습 홈으로
        </Button>
      </div>
    );
  }

  if (!sentence) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 text-center bg-background">
        <Card className="p-8 space-y-4 max-w-md">
          <div className="text-xl font-bold text-foreground">Passage를 찾을 수 없어요</div>
          <Button onClick={() => navigate("/learn")}>학습 홈으로</Button>
        </Card>
      </div>
    );
  }

  if (qnaGateOnly && myUserId) {
    return (
      <div className="min-h-screen bg-background p-4 sm:p-6">
        <div className="mx-auto max-w-3xl space-y-4">
          <Button variant="outline" size="sm" onClick={() => navigate("/learn")}>학습 홈으로</Button>
          <div className="space-y-1">
            <h1 className="text-lg font-bold text-foreground">선생님 질문에 먼저 답해 주세요</h1>
            <p className="text-sm text-muted-foreground">답변을 제출하면 학습 진도를 계속할 수 있어요.</p>
          </div>
          <Card className="border-border bg-card p-4">
            <div className="mb-2 flex items-center justify-between gap-3 text-xs text-muted-foreground">
              <span>영어 원문</span>
              <span>{sentence.id}</span>
            </div>
            <p className="select-text whitespace-pre-wrap text-base font-semibold leading-relaxed text-foreground">
              {sentence.english}
            </p>
          </Card>
          <TeachingQnaPanel
            studentUserId={myUserId}
            sentenceId={sentence.id}
            role="student"
            onOpenCountChange={handleQnaOpenCountChange}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-background via-background to-secondary/30">
      <header className="sticky top-0 z-30 backdrop-blur-md bg-background/70 border-b border-border">
        <div className="max-w-5xl mx-auto px-3 sm:px-5 py-2 sm:py-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2 min-w-0 basis-full sm:basis-auto flex-1">
            <Button variant="ghost" size="sm" onClick={() => navigate("/learn")} className="shrink-0">
              <ArrowLeft className="w-4 h-4 mr-1" />
              <span className="hidden sm:inline">홈</span>
            </Button>
            <div className="min-w-0 flex-1">
              <div className="text-xs text-muted-foreground flex items-center gap-1.5 min-w-0 overflow-hidden whitespace-nowrap">
                {sourceLabel && (
                  <span className="truncate min-w-0 max-w-[45%] px-1.5 py-0.5 rounded bg-primary/10 text-primary text-[10px] font-bold">
                    {sourceLabel}
                  </span>
                )}
                {levelDisplay(sentence.level)} · {sentence.id}
                {keyGrammar.length > 0 && (
                  <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-accent text-accent-foreground text-[10px] font-bold">
                    주요어법: {keyGrammar.join(" · ")}
                  </span>
                )}

                {skippedSentence && (
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                    건너뛰기 지정
                  </span>
                )}
                {previousStatus === "fail" && (
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                    미통
                  </span>
                )}
                {previousStatus === "pass" && (
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                    PASS
                  </span>
                )}
                {previousStatus === "hold" && (
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-muted text-muted-foreground text-[10px] font-bold">
                    보류
                  </span>
                )}
              </div>
              <div className="text-sm font-bold text-foreground truncate max-w-[38vw] sm:max-w-[42vw]">
                {sentence.english}
              </div>
            </div>
          </div>
          <div className="flex items-center justify-end gap-2 w-full sm:w-auto shrink-0">
            {isStaff && (
              <button
                type="button"
                onClick={() => {
                  setMode("teacher");
                  navigate("/teacher");
                }}
                className="text-[11px] text-muted-foreground hover:text-foreground underline-offset-2 hover:underline whitespace-nowrap"
              >
                선생님 화면
              </button>
            )}
            <Button variant="ghost" size="sm" onClick={() => signOut()}>
              <LogOut className="w-4 h-4 mr-1" />
              <span className="hidden sm:inline">로그아웃</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-5 py-6 space-y-5">
        {/* Shown on every step: a failed load must never look like an empty or reset analysis. */}
        {hydrationError && (
          <div
            role="alert"
            className="rounded-xl border-2 border-amber-400 bg-amber-50 dark:bg-amber-950/40 px-3 py-2.5 flex items-center justify-between gap-3 flex-wrap"
          >
            <div className="flex items-start gap-2 text-sm text-amber-900 dark:text-amber-100">
              <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
              <div>
                <div className="font-bold">{hydrationError}</div>
                <div className="text-xs opacity-80 mt-0.5">
                  잠시 후 [다시 불러오기]를 눌러주세요. 작성한 분석은 클라우드에 안전하게 저장되어 있어요.
                </div>
              </div>
            </div>
            <Button
              size="sm"
              variant="outline"
              className="border-amber-500 text-amber-900 dark:text-amber-100 hover:bg-amber-100 dark:hover:bg-amber-900/40"
              onClick={() => {
                setHydrationError(null);
                setHydrationReloadNonce((n) => n + 1);
                toast({ title: "분석 데이터를 다시 불러옵니다…" });
              }}
            >
              <RotateCcw className="w-3.5 h-3.5 mr-1" /> 다시 불러오기
            </Button>
          </div>
        )}
        {/* 마스터키 등록 모드 — 요청함에서 "마스터 등록"으로 진입한 경우 */}
        {masterMode && (
          <Card className="p-4 border-2 border-amber-500/50 bg-amber-50/50 dark:bg-amber-500/10">
            <div className="text-sm font-extrabold text-amber-700 dark:text-amber-300">
              🔑 마스터키 등록 모드
            </div>
            <div className="text-xs text-muted-foreground mt-1">
              단어 학습 없이 구문 분석 → 한글 해석만 입력하면 마스터키 등록이 끝나요. 등록 후 요청함으로 돌아가면 승인 버튼이 활성화돼요.
            </div>
          </Card>
        )}
        {/* 선생님 첨삭 피드백 — 알림함에 들어가지 않아도 학습화면에서 바로 확인 */}
        <TeacherFeedbackPanel
          sentenceId={sentence?.id}
          refreshKey={`${redoRequestedAt ?? ""}|${lastEvaluation?.grade ?? ""}`}
        />

        {/* 선생님 첨삭 문답 — 승인창을 닫아도 남아 있고, 답해야 다음 문장으로 넘어갈 수 있음 */}
        {myUserId && sentence?.id && (
          <TeachingQnaPanel
            studentUserId={myUserId}
            sentenceId={sentence.id}
            role="student"
            hideWhenEmpty
          />
        )}

        {/* 선생님 추가학습 요청 배너 — 기존 통과 기록은 유지된 채 한 번 더 제출 */}



        {redoRequestedAt && (
          <Card className="p-5 space-y-3 border-2 border-violet-500/40 bg-violet-50/40 dark:bg-violet-500/5">
            <div className="flex items-start gap-3">
              <RotateCcw className="w-6 h-6 text-violet-600 dark:text-violet-400 mt-0.5 shrink-0" />
              <div className="min-w-0 flex-1 space-y-1">
                <div className="text-base font-extrabold text-foreground">선생님 추가학습 요청</div>
                {classSession && (
                  <div className="inline-flex items-center gap-1.5 text-sm font-bold text-primary bg-primary/10 border border-primary/30 rounded-md px-2 py-0.5">
                    <GraduationCap className="w-4 h-4" />
                    {classDateLabel(classSession.lastAt)} 수업에서 함께 다룬 문장이에요
                    {classSession.count > 1 ? ` (수업 ${classSession.count}회)` : ""}
                  </div>
                )}
                {classSessionError && (
                  <div role="alert" className="flex items-center gap-2 text-xs text-destructive">
                    수업 기록을 불러오지 못했어요
                    <Button variant="ghost" size="sm" onClick={() => setClassSessionReload((n) => n + 1)}>다시 불러오기</Button>
                  </div>
                )}
                {redoMent && (
                  <div className="text-lg font-black text-violet-700 dark:text-violet-300">
                    {redoMent}
                  </div>
                )}
                <div className="text-sm text-muted-foreground">
                  {previousStatus === "pass"
                    ? "기존 통과 기록은 그대로 유지돼요. 한 번 더 한글 해석을 작성해 제출해 주세요."
                    : "선생님이 남긴 코멘트를 확인하고, 한글 해석을 다시 작성해 제출해 주세요."}
                </div>
                {redoMemo && (
                  <div className="mt-2 text-sm rounded-md bg-background/60 border border-violet-500/20 px-3 py-2 text-foreground">
                    <StructuredMemoView memo={redoMemo} />
                  </div>
                )}
              </div>
            </div>
            <div className="flex justify-end">
              <Button
                size="sm"
                variant="default"
                onClick={startRetryNow}
              >
                {teacherAssignedStep ? `추가학습 시작 — ${RELEARNING_STEP_LABELS[teacherAssignedStep]}` : "추가학습 시작 — 단계 선택"}
              </Button>
            </div>
          </Card>
        )}

        {/* 선생님 평가 결과 배너 (redo 외 모든 등급) — 코멘트 확인 후 다음 문장으로 이동 */}
        {lastEvaluation && lastEvaluation.sentenceId === sentence?.id && (
          <Card className="p-5 space-y-3 border-2 border-emerald-500/40 bg-emerald-50/40 dark:bg-emerald-500/5">
            {lastEvaluation.praise && (
              <PraiseSparkle
                grade={lastEvaluation.grade}
                text={lastEvaluation.praise}
                comeback={lastEvaluation.comeback}
              />
            )}
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-6 h-6 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" />
              <div className="space-y-2 flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <div className="text-base font-extrabold text-foreground">선생님 평가 결과</div>
                  <span
                    className={cn(
                      "text-xs font-bold px-2 py-0.5 rounded-md border",
                      GRADE_BADGE_CLASS[lastEvaluation.grade],
                    )}
                  >
                    {GRADE_LABEL[lastEvaluation.grade]}
                  </span>
                </div>
                {lastEvaluation.memo ? (
                  <div className="text-sm rounded-md bg-background/60 border border-emerald-500/20 px-3 py-2 text-foreground">
                    <StructuredMemoView memo={lastEvaluation.memo} />
                  </div>
                ) : (
                  <div className="text-sm text-muted-foreground">코멘트 없이 승인되었습니다.</div>
                )}
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="ghost" onClick={() => setLastEvaluation(null)}>
                닫기
              </Button>
              <Button
                size="sm"
                variant="default"
                onClick={async () => {
                  const sid = lastEvaluation.sentenceId;
                  setLastEvaluation(null);
                  await handleSkipToNext(sid);
                }}
              >
                다음 문장으로
              </Button>
            </div>
          </Card>
        )}

        {/* 미통 재진입 인트로 */}

        {showFailIntro && (
          <Card className="p-5 space-y-4 border-2 border-amber-500/40 bg-amber-50/30 dark:bg-amber-500/5">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-6 h-6 text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" />
              <div className="space-y-1">
                <div className="text-base font-extrabold text-foreground">
                  이 지문은 아직 통과하지 못했어요
                </div>
                <div className="text-sm text-muted-foreground">
                  지난 시도 {attemptLogs.length}회의 기록이 누적되어 있어요. 다시 도전하거나 이전 기록을 살펴보세요.
                  {profile?.hint_mode_enabled && (
                    <span className="block mt-1 text-amber-700 dark:text-amber-300 font-semibold">
                      💡 힌트 모드 ON: 지난번 틀린 부분을 살짝 강조해 드릴게요.
                    </span>
                  )}
                </div>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 justify-end">
              <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
                <DialogTrigger asChild>
                  <Button variant="outline" size="sm">
                    <History className="w-4 h-4 mr-1" /> 이전 기록 보기
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-lg">
                  <DialogHeader>
                    <DialogTitle>학습 기록 ({attemptLogs.length}회)</DialogTitle>
                  </DialogHeader>
                  <div className="space-y-2 max-h-[60vh] overflow-y-auto">
                    {attemptLogs.length === 0 ? (
                      <div className="text-sm text-muted-foreground py-6 text-center">
                        아직 기록이 없어요.
                      </div>
                    ) : (
                      attemptLogs.map((log, i) => {
                        const overallPass = log.analysis_passed && log.word_test_passed;
                        const diffCount = (log.owner_diff as OwnerDiffEntry[])?.length ?? 0;
                        return (
                          <div
                            key={log.id}
                            className={cn(
                              "p-3 rounded-lg border-2 space-y-1",
                              overallPass
                                ? "border-emerald-500/40 bg-emerald-50/30 dark:bg-emerald-500/5"
                                : "border-amber-500/40 bg-amber-50/30 dark:bg-amber-500/5",
                            )}
                          >
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-bold">{attemptLogs.length - i}차 시도</span>
                              <span className="text-muted-foreground">
                                {new Date(log.completed_at).toLocaleString("ko-KR", {
                                  month: "2-digit",
                                  day: "2-digit",
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 text-xs">
                              <span
                                className={cn(
                                  "px-2 py-0.5 rounded-full font-extrabold",
                                  overallPass
                                    ? "bg-emerald-500 text-white"
                                    : "bg-amber-500 text-white",
                                )}
                              >
                                {overallPass ? "PASS" : "TRY AGAIN"}
                              </span>
                              <span className="text-muted-foreground">
                                분석 {Math.round(Number(log.analysis_match_rate) * 100)}%
                                {" · "}
                                단어 {Math.round(Number(log.word_test_score) * 100)}%
                                {diffCount > 0 && ` · 틀린 owner ${diffCount}개`}
                              </span>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </DialogContent>
              </Dialog>
              <Button size="sm" onClick={startRetryNow}>
                <RotateCcw className="w-4 h-4 mr-1" /> 다시 도전하기
              </Button>
            </div>
          </Card>
        )}

        {/* Step tabs */}
        <Dialog open={relearningChoiceOpen && !teacherAssignedStep} onOpenChange={setRelearningChoiceOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>재학습을 어디서 시작할까요?</DialogTitle>
              <DialogDescription>구문 분석을 다시 하거나 한글 해석부터 시작할 수 있어요. 기존 답안과 선생님 첨삭 기록은 유지돼요.</DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-2">
              <Button variant="outline" onClick={() => beginRelearning("analysis")}>구문 분석부터 시작</Button>
              <Button onClick={() => beginRelearning("translation")}>한글 해석부터 시작</Button>
            </div>
          </DialogContent>
        </Dialog>
        <div className="flex gap-2">
          {(Object.keys(STEP_LABELS) as Step[]).map((k) => {
            const s = stepStates[k];
            const active = step === k;
            const disabled = s.locked || s.skipped;
            return (
              <button
                key={k}
                onClick={() => !disabled && safeSetStep(k)}
                disabled={disabled}
                className={cn(
                  "flex-1 px-3 py-2.5 rounded-lg border-2 text-xs font-bold transition-all",
                  active
                    ? "border-primary bg-primary text-primary-foreground shadow"
                    : s.skipped
                      ? "border-dashed border-border bg-muted/40 text-muted-foreground cursor-not-allowed opacity-60"
                      : s.done
                        ? "border-primary/40 bg-primary/5 text-primary"
                        : s.locked
                          ? "border-border bg-muted text-muted-foreground cursor-not-allowed opacity-70"
                          : "border-border bg-card text-foreground hover:border-primary/40",
                )}
              >
                <div className="flex items-center justify-center gap-1.5">
                  {s.skipped ? (
                    <span className="text-[10px] font-extrabold opacity-80">스킵</span>
                  ) : s.locked ? (
                    <Lock className="w-3 h-3" />
                  ) : null}
                  {STEP_LABELS[k]}
                </div>
              </button>
            );
          })}
        </div>

        {/* Step content */}
        {relearning && relearningStep && (
          <p className="text-sm font-semibold text-primary" role="status">재학습 시작: {RELEARNING_STEP_LABELS[relearningStep]}</p>
        )}
        {step === "pre" && (
          entries.length === 0 ? (
            <Card className="p-6 space-y-3 border-primary/30 bg-gradient-to-br from-primary/5 to-accent/5">
              <div className="flex items-center gap-2 text-primary">
                <Sparkles className="w-4 h-4" />
                <div className="text-sm font-bold">이번 지문은 학습할 단어가 없어요</div>
              </div>
              <p className="text-sm text-foreground/80">
                이 지문은 단어 학습 없이 진행하는 Passage예요. 혹시 모르는 단어가 나오면 사전 검색을 활용해 주세요.
              </p>
              <Button
                size="sm"
                variant="outline"
                onClick={async () => {
                  setPreDone(true);
                  try {
                    await writeMyProg(sentence.id, { pre_done: true });
                  } catch { /* 진행 저장 실패해도 건너뛰기는 허용 */ }
                  advanceFrom("pre");
                }}
              >
                단어 없이 계속하기
              </Button>
            </Card>
          ) : (
            <WordPreStep
              sentenceId={sentence.id}
              completedAfter={relearning && relearningStep === "pre" ? redoRequestedAt ?? undefined : undefined}
              skipRequestActivityId={relearning && relearningStep === "pre" && redoRequestedAt ? `redo_${redoRequestedAt}` : undefined}
              entries={entries}
              onCompleted={async () => {
                setPreDone(true);
                try {
                  await writeMyProg(sentence.id, { pre_done: true });
                } catch (e) {
                  toast({
                    title: "진행 저장 실패",
                    description: String(e),
                    variant: "destructive",
                  });
                }
                advanceFrom("pre");
              }}
            />
          )
        )}

        {step === "analysis" && (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 px-1">
                <div className="text-xs font-bold text-primary uppercase tracking-wider">
                  구문 분석
                </div>
                {analysisDone && (
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                    <Check className="w-3.5 h-3.5" /> 분석 완료
                  </span>
                )}
              </div>
              <div className="rounded-2xl border border-border/60 bg-card/40 overflow-clip">
                <Index
                  embedMode
                  studentMode={true}
                  masterRegistrationMode={masterMode}
                  onPunctuationStatus={setPunctuationMissing}
                  onShapeOptionsStatus={setShapeOptionsMissing}
                  embedSentenceId={sentence.id}
                  reloadNonce={hydrationReloadNonce}
                  onHydrationError={(info) => {
                    setHydrationError(info.message);
                    toast({
                      title: info.message,
                      description: "'다시 불러오기' 버튼을 눌러 재시도해주세요.",
                      variant: "destructive",
                    });
                  }}
                  onAnalysisDone={() => setAnalysisDone(true)}
                  onAnalysisProgress={(rate, meta) => {
                    setAnalysisRate(rate);
                    setAnalysisHasMaster(meta.hasMaster);
                    setAnalysisCounts({ filled: meta.filled, total: meta.total });
                    setRequiredTotal(meta.requiredTotal ?? 0);
                    setRequiredDone(meta.requiredDone ?? 0);
                    // 마스터 정보 안정 판정: hasMaster=true가 한 번이라도 관측되거나, 콜백이 2회 이상 도착하면 잠금 해제.
                    // (Index.tsx의 progress effect는 masterOwnerIds를 dep으로 가지므로 fetch 완료 후 반드시 한 번 더 호출됨.)
                    masterCallbackCountRef.current += 1;
                    if (meta.hasMaster || masterCallbackCountRef.current >= 2) {
                      setAnalysisMasterLoaded(true);
                    }
                    // The load-failure banner is cleared only by its retry button; this callback also fires after a failed load.
                  }}
                  hintWrongOwnerIds={hintWrongOwnerIds.size > 0 ? hintWrongOwnerIds : undefined}
                  missingConjunctionUnitIndices={missingConjunctionUnits(skeletonQuery.data, sentence.tokens, sentence.english)}
                />
              </div>
            </div>

            {(skeletonApplies || isStaff) && (
              <SkeletonGatePanel
                state={skeletonQuery.data}
                loading={skeletonQuery.isLoading}
                error={skeletonQuery.isError}
                words={sentenceWords(sentence.english)}
                staffView={isStaff}
                regenerating={skeletonRegenerating}
                onRetry={() => void skeletonQuery.refetch()}
                onRegenerate={isStaff ? () => void regenerateSkeleton() : undefined}
              />
            )}

            <Card className="p-4 border-primary/40 bg-primary/5 flex items-center justify-between gap-3 flex-wrap">
              <div className="text-sm text-foreground">
                {masterMode
                  ? "마스터키 분석을 마쳤으면 한글 해석으로 넘어가세요. 분석은 입력하는 대로 저장돼요."
                  : teacherSkipApproved
                  ? "선생님이 분석 스킵을 승인했어요. 한글 해석으로 넘어가세요."
                  : !analysisMasterLoaded
                  ? "정답 정보를 불러오는 중…"
                  : canAdvanceToTranslation
                    ? requiredGateActive
                      ? "⭐ 필수 분석 지점을 모두 분석했어요. 한글 해석으로 넘어가세요."
                      : analysisHasMaster
                        ? "분석을 충분히 진행했어요. 한글 해석으로 넘어가세요."
                        : "분석을 30% 이상 완료했어요. 선생님 정답 등록 후 자동 채점됩니다."
                    : shapeOptionsMissing > 0
                      ? `도형의 필수 옵션을 모두 골라 주세요. (남은 ${shapeOptionsMissing}개)`
                    : punctuationMissing > 0
                      ? `✒ 별표 문장부호의 성격 선택과 하이픈 해석 입력을 모두 완료해야 넘어갈 수 있어요. (남은 ${punctuationMissing}개)`
                    : requiredGateActive
                      ? `⭐ 선생님이 지정한 필수 분석 지점을 모두 분석해야 넘어갈 수 있어요. (필수 ${requiredDone}/${requiredTotal})`
                      : `분석을 30% 이상 완료하면 한글 해석으로 넘어갈 수 있어요. (${Math.round(analysisRate * 100)}% · ${analysisCounts.filled}/${analysisCounts.total})`}
              </div>
              <div className="flex items-center gap-2">
                {!masterMode && (
                  <AnalysisSkipRequestButton
                    sentenceId={sentence.id}
                    onReviewed={async () => { await skeletonQuery.refetch(); }}
                    onApproved={async () => {
                      const refreshed = await skeletonQuery.refetch();
                      if (!refreshed.data?.passedAt) throw new Error("승인 기록을 아직 확인하지 못했어요. 잠시 후 다시 눌러 주세요.");
                      setSkeletonReviewRequired(false);
                      setAnalysisRate(1);
                      setWordtestDone(true);
                      setAnalysisDone(true);
                      advanceFrom("analysis");
                    }}
                  />
                )}
                <Button
                  size="sm"
                  disabled={!masterMode && ((!teacherSkipApproved && !canAdvanceToTranslation) || skeletonBlocked || skeletonChecking)}
                  onClick={() =>
                    masterMode
                      ? void proceedToTranslation()
                      : teacherSkipApproved
                        ? (() => {
                          setSkeletonReviewRequired(false);
                          setWordtestDone(true);
                          setAnalysisDone(true);
                          advanceFrom("analysis");
                        })()
                      : skeletonGateOn
                        ? void runSkeletonCheck()
                        : setSubmitDialogOpen(true)
                  }
                >
                  한글 해석 →
                </Button>
              </div>
            </Card>
          </div>
        )}

        <AnalysisSubmitConfirmDialog
          open={submitDialogOpen}
          onOpenChange={setSubmitDialogOpen}
          sentenceId={sentence.id}
          currentStatus={previousStatus}
          onConfirmSubmit={proceedToTranslation}
          wordAnalysisRate={analysisRate}
        />

        {step === "wordtest" && skipFlags.wordtest && (
          <WordTestStep
            sentenceId={sentence.id}
            entries={entries}
            onPassed={async () => {
              // 3종 모두 통과 → 단어테스트 완료를 즉시 DB에 저장 (선생님 화면 실시간 반영)
              setWordtestDone(true);
              try {
                await writeMyProg(sentence.id, { word_test_done: true });
              } catch (e) {
                console.warn("word_test_done upsert failed", e);
              }
              advanceFrom("wordtest");
            }}
            onTestCompleted={(r) => {
              // 단어테스트 결과는 state에 저장만, attempt log는 한글해석 제출 시 일괄 기록
              setWordTestResult({ passed: r.passed, score: r.score });
            }}
            onSkipToNext={handleSkipToNext}
          />
        )}

        {step === "wordtest" && !skipFlags.wordtest && (
          <Card className="p-6 space-y-4 border-primary/30 bg-primary/5 text-center">
            <div className="text-sm font-bold text-primary">단어시험 단계가 비활성화된 과제예요</div>
            <p className="text-xs text-muted-foreground">
              선생님이 이 과제에서 단어시험 단계를 빼셨어요. 자동으로 통과 처리됩니다.
            </p>
            <div className="flex items-center justify-center gap-2">
              <Button
                size="sm"
                onClick={() => {
                  setWordtestDone(true);
                  setWordTestResult({ passed: true, score: 1 });
                  advanceFrom("wordtest");
                }}
              >
                다음 단계로 →
              </Button>
            </div>
          </Card>
        )}

        {step === "translation" && pendingApproval && (
          <ApprovalWaitingPanel
            englishSentence={sentence.english}
            studentTranslation={submittedTranslation || null}
            status={pendingApproval.status === "held" ? "held" : "pending"}
            heldMemo={pendingApproval.held_memo ?? null}
          />
        )}


        {step === "translation" && masterMode && masterRegistered && (
          <Card
            className={cn(
              "p-5 space-y-3 border-2",
              masterRegistered === "ok"
                ? "border-emerald-500/50 bg-emerald-50/50 dark:bg-emerald-500/10"
                : "border-destructive/50 bg-destructive/5",
            )}
          >
            <div className="text-base font-extrabold text-foreground">
              {masterRegistered === "ok" ? "🔑 마스터키 등록 완료" : "분석이 아직 저장되지 않았어요"}
            </div>
            <div className="text-sm text-muted-foreground">
              {masterRegistered === "ok"
                ? "분석과 한글 해석이 저장됐어요. 요청함으로 돌아가면 승인 버튼이 활성화돼요."
                : "구문 분석에서 한 곳 이상 분석한 뒤 다시 등록해 주세요."}
            </div>
            <div className="flex justify-end gap-2">
              {masterRegistered === "ok" ? (
                <>
                  <Button size="sm" variant="ghost" onClick={() => { setMasterRegistered(null); setStep("analysis"); }}>
                    분석 고치기
                  </Button>
                  <Button size="sm" onClick={() => navigate("/teacher/requests")}>
                    요청함으로 돌아가기
                  </Button>
                </>
              ) : (
                <Button size="sm" onClick={() => { setMasterRegistered(null); setStep("analysis"); }}>
                  구문 분석으로 돌아가기
                </Button>
              )}
            </div>
          </Card>
        )}

        {step === "translation" && !pendingApproval && !(masterMode && masterRegistered) && (
          <div className="space-y-3">
            <div className="text-xs text-muted-foreground px-1">
              {masterMode
                ? "🔑 마스터키용 한글 해석을 입력하고 제출하면 등록이 끝나요."
                : "⚠ 이 단계에서는 이전 단계로 돌아갈 수 없어요. 원문을 보고 직접 해석을 작성하세요."}
            </div>
            <TranslationStep
              sentenceId={sentence.id}
              englishSentence={sentence.english}
              tokens={sentence.tokens}
              masterMode={masterMode}
              redoMode={
                relearning ||
                masterMode ||
                !!redoRequestedAt ||
                (!!lastEvaluation && lastEvaluation.sentenceId === sentence.id)
              }
              onSubmitted={async (submittedText) => {
                if (masterMode) {
                  // 마스터 등록: 승인 요청·채점 기록·다음 문장 이동 없이 등록 완료 처리
                  try {
                    setTranslationDone(true);
                    setSubmittedTranslation(submittedText);
                    const ok = await hasMasterForSentence(sentence.id);
                    setMasterRegistered(ok ? "ok" : "missing");
                    toast(
                      ok
                        ? { title: "🔑 마스터키 등록 완료" }
                        : { title: "분석이 저장되지 않았어요", description: "구문 분석을 입력한 뒤 다시 등록해 주세요.", variant: "destructive" },
                    );
                  } catch (e) {
                    toast({ title: "등록 확인 실패", description: String(e), variant: "destructive" });
                  }
                  return;
                }
                try {
                  const sp = new URLSearchParams(window.location.search);
                  const asnId = sp.get("assignment") || null;
                  // 정책: 한글해석 제출 = 단계 학습 완료, status=pass 확정은 선생님 승인 후.
                  await writeMyProg(sentence.id, {
                    translation_done: true,
                    analysis_done: true,
                    word_test_done: true,
                    assignmentId: asnId,
                  });
                  setTranslationDone(true);
                  await recordAttempt(testWordResultForFinalSubmit());

                  // 선생님 승인 요청 행 생성 (이미 pending 이면 재사용)
                  const ap = await createApprovalRequest(sentence.id, asnId);
                  setSubmittedTranslation(submittedText);
                  // AI는 참고용 1차 분류만 한다. 실패해도 학생 제출·다음 문장 진행은 그대로 유지한다.
                  void requestTranslationAiReview(ap.id).catch((e) => {
                    console.warn("[translation AI review] request failed", e);
                  });
                  void requestReferentAiReview(ap.id).catch((e) => {
                    console.warn("[referent AI review] request failed", e);
                  });
                  void requestPunctuationAiReview(ap.id).catch((e) => {
                    console.warn("[punctuation AI review] request failed", e);
                  });
                  // 메인덱·특별과제 모두: 승인 대기 없이 바로 다음 문장으로 진행
                  await writeMyProg(sentence.id, {
                    status: "pass",
                    passed_at: new Date().toISOString(),
                    pre_done: true,
                    touchActivity: true,
                    assignmentId: asnId,
                  });
                  // 유닛의 마지막 문장이면 인쇄·자료 요청을 자동 등록한다(승인은 선생님). 재학습 재제출은 제외.
                  if (myUserId && !relearning && !redoRequestedAt) {
                    void autoRegisterUnitCompletionRequests(myUserId, sentence.id)
                      .then((result) => {
                        if (!result.printRequested) return;
                        toast({
                          title: "유닛 학습 완료!",
                          description: result.materialRequested
                            ? "워크북 인쇄와 자료열람 요청을 자동으로 등록했어요. 선생님 승인을 기다려 주세요."
                            : "워크북 인쇄 요청을 자동으로 등록했어요. 선생님 승인을 기다려 주세요.",
                        });
                      })
                      .catch((e) => {
                        console.error("[unit completion requests] failed", e);
                        toast({
                          title: "유닛 완료 요청을 자동 등록하지 못했어요",
                          description: "홈 화면의 진도 워크북에서 인쇄·자료열람을 직접 요청해 주세요.",
                          variant: "destructive",
                        });
                      });
                  }
                  {
                    const r = await resolveNextAfterPass(sentence.id, asnId);
                    if (r.sentence && r.sentence.id !== sentence.id) {
                      if (r.redoLock) {
                        toast({
                          title: "재학습 먼저 완료해 주세요",
                          description:
                            memoToPlainText(r.redoMemo ?? null) ||
                            "선생님이 다시 학습을 요청한 문장으로 이동합니다.",
                        });
                      } else if (r.qnaLock) {
                        toast({
                          title: "선생님 질문에 먼저 답해 주세요",
                          description: r.qnaQuestion ?? "첨삭 문답이 도착했어요.",
                        });
                      }
                      const qs = r.assignmentId
                        ? `?assignment=${encodeURIComponent(r.assignmentId)}`
                        : "";
                      navigate(`/learn/sentence/${encodeURIComponent(r.sentence.id)}${qs}`);
                    } else {
                      navigate("/learn");
                    }
                  }



                } catch (e: unknown) {
                  const err = e as { message?: string; details?: string; hint?: string; code?: string };
                  const detail = err?.message || err?.details || String(e);
                  console.error("[translation onSubmitted] save failed", e);
                  toast({
                    title: "저장 실패",
                    description: `${detail}${err?.code ? ` (code: ${err.code})` : ""}`,
                    variant: "destructive",
                  });
                }
              }}
            />
          </div>
        )}

        {/* 분석 게이트에 막혀 PASS 처리되지 않은 경우 — 자기 첨삭 요청 */}
        {/* 분석 단계(analysis)에서만 노출 — 단어시험 완료 화면(post)에선 숨김 */}
        {step === "analysis" && analysisGrade && !analysisGrade.passed && (
          <Card className="p-4 border-2 border-amber-500/40 bg-amber-50/30 dark:bg-amber-500/5 space-y-3">
            <div className="text-sm text-foreground">
              <div className="font-bold">분석 결과에 의문점이 있나요?</div>
              <div className="text-xs text-muted-foreground mt-0.5">
                분석 일치율 {Math.round(analysisGrade.rate * 100)}% · 선생님분석본보기를 요청할 수 있어요.
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 flex-wrap">
              {renderReviewRequestButton()}

            </div>
          </Card>
        )}

        {/* 분석 채점 결과 (선생님/관리자에게만 보임) */}
        {analysisGrade && isStaff && (
          <Card className="p-3 border-dashed border-muted-foreground/30 bg-muted/20 text-xs text-muted-foreground">
            <span className="font-bold text-foreground">[스태프 전용]</span> 분석 일치율{" "}
            <span className="font-mono font-bold">{Math.round(analysisGrade.rate * 100)}%</span>
            {" · "}
            {analysisGrade.passed ? "분석 PASS" : "분석 TRY AGAIN"}
            {" · "}
            틀린 owner {analysisGrade.diffs.length}개
          </Card>
        )}
      </main>
    </div>
  );
};

export default SentenceLearn;
