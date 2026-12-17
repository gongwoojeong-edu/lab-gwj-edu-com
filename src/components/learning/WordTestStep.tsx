import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Check, X, Trophy, Flame, Gem, RefreshCw, AlertTriangle } from "lucide-react";
import {
  insertWordTestResult,
  markLatestRemediationDone,
  fetchWordTestAttemptCount,
  fetchPassedWordTestModes,
  type WordTestItem,
  type WrongWord,
} from "@/integrations/supabase/storage";
import type { WordTestEntry } from "@/lib/wordTestBuilder";
import {
  buildQuestions,
  isQuestionCorrect,
  MODE_LABEL,
  type WordTestMode,
  type Question,
} from "@/lib/wordTest";
import { fetchStudentRewards, grantPassReward, resetStreakOnFail } from "@/lib/rewards";
import { WordPreStep } from "@/components/learning/WordPreStep";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { getCurrentUserId } from "@/lib/authState";

interface Props {
  sentenceId: string;
  entries: WordTestEntry[];
  onPassed: () => void;
  /** Fired whenever the test finishes (PASS or TRY AGAIN). Used to record attempt log. */
  onTestCompleted?: (result: { passed: boolean; score: number; wrong: WrongWord[]; mode: WordTestMode }) => void;
  /** Fired when user clicks "다음 지문 →" after a TRY AGAIN result. */
  onSkipToNext?: () => void;
}

type Phase = "intro" | "quiz" | "result" | "remediation" | "remediation_done";

// 학생이 통과해야 하는 3종 시험모드 (학생이 선택할 수 없음 — 자동 진행)
const MODE_SEQUENCE: WordTestMode[] = ["spell", "meaning", "mixed"];
const nextMissingMode = (passed: Set<WordTestMode>): WordTestMode | null => {
  for (const m of MODE_SEQUENCE) if (!passed.has(m)) return m;
  return null;
};

export const WordTestStep = ({ sentenceId, entries, onPassed, onTestCompleted, onSkipToNext }: Props) => {
  const [phase, setPhase] = useState<Phase>("intro");
  const [threshold, setThreshold] = useState(0.8);
  const [attemptNo, setAttemptNo] = useState(1);
  const [passedModes, setPassedModes] = useState<Set<WordTestMode>>(new Set());
  const [timeLimitSec, setTimeLimitSec] = useState(20);
  const [timeLeft, setTimeLeft] = useState(20);
  // 현재 시도해야 할 모드 = 아직 통과 못 한 첫 모드 (모두 통과면 마지막 = mixed)
  const mode: WordTestMode = nextMissingMode(passedModes) ?? "mixed";
  const allModesPassed = MODE_SEQUENCE.every((m) => passedModes.has(m));
  const [questions, setQuestions] = useState<Question[]>([]);
  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [graded, setGraded] = useState<Record<string, boolean>>({});
  const [submitting, setSubmitting] = useState(false);
  const [wrongWords, setWrongWords] = useState<WrongWord[]>([]);
  const [score, setScore] = useState(0);
  const [passed, setPassed] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const advanceRef = useRef<() => void>(() => {});

  useEffect(() => {
    let mounted = true;
    (async () => {
      const r = await fetchStudentRewards();
      const a = await fetchWordTestAttemptCount(sentenceId);
      const passed = await fetchPassedWordTestModes(sentenceId);
      // 학생 시간제한 로드
      const userId = await getCurrentUserId();
      let limit = 20;
      if (userId) {
        const { data } = await supabase
          .from("student_profiles")
          .select("word_test_time_limit_sec")
          .eq("user_id", userId)
          .maybeSingle();
        limit = Number((data as { word_test_time_limit_sec?: number } | null)?.word_test_time_limit_sec ?? 20);
      }
      if (!mounted) return;
      if (r) setThreshold(r.threshold);
      setAttemptNo(a + 1);
      setTimeLimitSec(limit);
      setPassedModes(new Set(passed.filter((m): m is WordTestMode =>
        m === "spell" || m === "meaning" || m === "mixed"
      )));
    })();
    return () => {
      mounted = false;
    };
  }, [sentenceId]);

  const startQuiz = () => {
    if (entries.length === 0) {
      toast({ title: "테스트할 단어가 없습니다", variant: "destructive" });
      return;
    }
    setQuestions(buildQuestions(entries, mode, attemptNo));
    setIdx(0);
    setAnswers({});
    setGraded({});
    setTimeLeft(timeLimitSec);
    setPhase("quiz");
    setTimeout(() => inputRef.current?.focus(), 50);
  };

  const cur = questions[idx];

  const advance = () => {
    if (!cur) return;
    const given = answers[cur.ownerId] ?? "";
    const correct = isQuestionCorrect(cur, given);
    setGraded((g) => ({ ...g, [cur.ownerId]: correct }));
    if (idx + 1 < questions.length) {
      setIdx(idx + 1);
      setTimeLeft(timeLimitSec);
      setTimeout(() => inputRef.current?.focus(), 30);
    } else {
      void finalize({ ...graded, [cur.ownerId]: correct });
    }
  };
  advanceRef.current = advance;

  // 카운트다운 타이머 — quiz 단계에서만, 시간제한 > 0 일 때만 동작
  useEffect(() => {
    if (phase !== "quiz" || timeLimitSec <= 0 || !cur) return;
    if (timeLeft <= 0) {
      advanceRef.current();
      return;
    }
    const t = window.setTimeout(() => setTimeLeft((s) => s - 1), 1000);
    return () => window.clearTimeout(t);
  }, [phase, timeLeft, timeLimitSec, cur, idx]);

  const finalize = async (finalGraded: Record<string, boolean>) => {
    const items: WordTestItem[] = questions.map((q) => {
      const given = answers[q.ownerId] ?? "";
      return { word: q.word, expected: q.expected, given, correct: !!finalGraded[q.ownerId] };
    });
    const correctCount = items.filter((i) => i.correct).length;
    const sc = correctCount / items.length;
    const isPass = sc >= threshold;
    const wrong: WrongWord[] = items.filter((i) => !i.correct).map((i) => ({
      word: i.word,
      expected: i.expected,
      given: i.given,
    }));
    setScore(sc);
    setPassed(isPass);
    setWrongWords(wrong);
    setSubmitting(true);
    try {
      await insertWordTestResult(sentenceId, items, sc, isPass, {
        mode,
        attempt_no: attemptNo,
        wrong_words: wrong,
        remediation_done: false,
      });
      if (isPass) {
        setPassedModes((prev) => {
          const next = new Set(prev);
          next.add(mode);
          return next;
        });
        const r = await grantPassReward(sentenceId, sc, attemptNo);
        if (r) {
          toast({
            title: `🎉 통과! +${r.delta}P · 🔥 연속 ${r.streak}회`,
            description: `누적 ${r.totalPoints}P${r.milestoneHit ? " · 연속 보너스!" : ""}`,
          });
        }
      } else {
        await resetStreakOnFail();
      }
      try {
        onTestCompleted?.({ passed: isPass, score: sc, wrong, mode });
      } catch (cbErr) {
        console.warn("onTestCompleted callback failed", cbErr);
      }
      setPhase("result");
    } catch (e) {
      toast({ title: "저장 실패", description: String(e), variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  const goRemediation = () => setPhase("remediation");

  const onRemediationDone = async () => {
    try {
      await markLatestRemediationDone(sentenceId);
    } catch (e) {
      // best-effort
      console.warn("remediation flag save failed", e);
    }
    setPhase("remediation_done");
  };

  const startRetry = () => {
    setAttemptNo((n) => n + 1);
    setPhase("intro");
  };

  // Build wrong-only entries for WordPreStep remediation
  const wrongEntries: WordTestEntry[] = useMemo(
    () =>
      wrongWords
        .map((w) => entries.find((e) => e.word === w.word))
        .filter(Boolean) as WordTestEntry[],
    [wrongWords, entries],
  );

  if (entries.length === 0) {
    return (
      <Card className="p-4 text-sm text-muted-foreground">
        테스트할 단어가 없습니다. 분석 단계에서 명사·동사·형용사·부사의 한글 뜻을 입력해 주세요.
      </Card>
    );
  }

  // ---------- INTRO ----------
  if (phase === "intro") {
    return (
      <Card className="p-6 space-y-5 border-primary/30 bg-gradient-to-br from-primary/5 to-accent/5">
        <div>
          <div className="text-xs text-muted-foreground uppercase tracking-wider">3. 단어 테스트</div>
          <div className="text-lg font-extrabold text-foreground">시험 모드</div>
          <div className="text-xs text-muted-foreground mt-1">
            {entries.length}문제 · 시도 {attemptNo}회
          </div>
        </div>
        <div className="space-y-2">
          <div className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
            이번 모드 (자동) · {passedModes.size} / {MODE_SEQUENCE.length} 통과
          </div>
          <div className="grid grid-cols-3 gap-2">
            {MODE_SEQUENCE.map((m, i) => {
              const isCurrent = m === mode;
              const isPassed = passedModes.has(m);
              return (
                <div
                  key={m}
                  className={cn(
                    "px-3 py-3 rounded-xl border-2 text-xs font-bold text-center transition-all relative",
                    isPassed
                      ? "border-emerald-500/60 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                      : isCurrent
                      ? "border-primary bg-primary text-primary-foreground shadow"
                      : "border-border bg-muted/40 text-muted-foreground",
                  )}
                >
                  <div className="text-[10px] opacity-80 mb-0.5">
                    {i + 1}단계 {isPassed && "✓"}
                  </div>
                  {MODE_LABEL[m]}
                </div>
              );
            })}
          </div>
          <div className="text-[11px] text-muted-foreground">
            <b>스펠링 → 뜻 → 혼합</b> 3종을 모두 통과해야 단어 테스트가 완료됩니다.
          </div>
        </div>
        <div className="flex justify-end">
          <Button onClick={startQuiz} size="lg">시작하기 →</Button>
        </div>
      </Card>
    );
  }

  // ---------- QUIZ ----------
  if (phase === "quiz" && cur) {
    const progress = ((idx) / questions.length) * 100;
    return (
      <Card className="p-6 sm:p-8 space-y-6 border-primary/20">
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-primary">
              {idx + 1} / {questions.length}
            </span>
            <span className="text-muted-foreground">
              {cur.kind === "spell" ? "스펠링 쓰기" : "뜻 쓰기 (초성힌트)"}
            </span>
          </div>
          <div className="h-1.5 rounded-full bg-muted overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-primary to-accent transition-all duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
          {timeLimitSec > 0 && (
            <div className="space-y-1 pt-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-muted-foreground">남은 시간</span>
                <span
                  className={cn(
                    "font-bold tabular-nums",
                    timeLeft <= 5 ? "text-destructive" : "text-foreground",
                  )}
                >
                  {timeLeft}초
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                <div
                  className={cn(
                    "h-full transition-all duration-1000 ease-linear",
                    timeLeft <= 5 ? "bg-destructive" : "bg-primary",
                  )}
                  style={{ width: `${Math.max(0, (timeLeft / timeLimitSec) * 100)}%` }}
                />
              </div>
            </div>
          )}
        </div>

        <div className="text-center space-y-2 py-4">
          {cur.kind === "spell" ? (
            <>
              <div className="text-xs text-muted-foreground">다음 뜻의 영단어 스펠링은?</div>
              <div className="text-3xl font-extrabold text-foreground">{cur.expected}</div>
            </>
          ) : (
            <>
              <div className="text-xs text-muted-foreground">다음 단어의 한글 뜻은?</div>
              <div className="text-3xl font-extrabold text-foreground">{cur.word}</div>
              <div className="text-base font-bold text-primary tracking-[0.3em]">{cur.hint}</div>
            </>
          )}
        </div>

        <Input
          ref={inputRef}
          value={answers[cur.ownerId] ?? ""}
          onChange={(e) => setAnswers((p) => ({ ...p, [cur.ownerId]: e.target.value }))}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              advance();
            }
          }}
          placeholder={cur.kind === "spell" ? "영단어 입력" : "한글 뜻 입력"}
          className="h-14 text-center text-xl font-bold"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
        />

        <div className="flex justify-end">
          <Button onClick={advance} size="lg" disabled={submitting}>
            {idx + 1 === questions.length ? "제출" : "다음 →"}
          </Button>
        </div>
      </Card>
    );
  }

  // ---------- RESULT ----------
  if (phase === "result") {
    return (
      <Card
        className={cn(
          "p-6 sm:p-8 space-y-5 border-2",
          passed
            ? "border-emerald-500/50 bg-emerald-50/30 dark:bg-emerald-500/5"
            : "border-amber-500/50 bg-amber-50/30 dark:bg-amber-500/5",
        )}
      >
        <div className="flex items-center gap-4">
          {passed ? (
            <Trophy className="w-12 h-12 text-emerald-600 dark:text-emerald-400" />
          ) : (
            <AlertTriangle className="w-12 h-12 text-amber-600 dark:text-amber-400" />
          )}
          <div className="space-y-1">
            <div
              className={cn(
                "inline-flex items-center px-4 py-1.5 rounded-full text-base font-extrabold tracking-wider",
                passed
                  ? "bg-emerald-500 text-white"
                  : "bg-amber-500 text-white",
              )}
            >
              {passed ? "PASS 🎉" : "TRY AGAIN"}
            </div>
            <div className="text-sm text-muted-foreground font-medium">
              {passed
                ? "단어 테스트 통과! 다음 단계로 넘어가세요."
                : `틀린 단어 ${wrongWords.length}개를 복습하면 재시험을 볼 수 있어요.`}
            </div>
          </div>
        </div>

        {wrongWords.length > 0 && (
          <div className="space-y-2">
            <div className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
              틀린 단어 ({wrongWords.length})
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {wrongWords.map((w) => (
                <div
                  key={w.word}
                  className="flex flex-col gap-1 p-2 rounded-md border border-amber-500/40 bg-card"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold">{w.word}</span>
                    <span className="text-xs text-muted-foreground truncate">{w.expected}</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px]">
                    <span className="text-muted-foreground shrink-0">내 답:</span>
                    {w.given?.trim() ? (
                      <span className="font-semibold text-destructive line-through truncate">
                        {w.given}
                      </span>
                    ) : (
                      <span className="italic text-muted-foreground">(빈 답)</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2 flex-wrap">
          {passed ? (
            allModesPassed ? (
              <Button size="lg" onClick={onPassed}>
                <Check className="w-4 h-4 mr-1" /> 3종 모두 통과! 학습 홈으로
              </Button>
            ) : (
              <Button
                size="lg"
                onClick={() => {
                  setAttemptNo((n) => n + 1);
                  setPhase("intro");
                }}
              >
                다음 시험으로 → ({passedModes.size}/{MODE_SEQUENCE.length} 통과)
              </Button>
            )
          ) : (
            <>
              {onSkipToNext && (
                <Button size="lg" variant="outline" onClick={onSkipToNext}>
                  다음 지문 →
                </Button>
              )}
              <Button size="lg" onClick={goRemediation}>
                틀린 단어 복습 시작 →
              </Button>
            </>
          )}
        </div>
      </Card>
    );
  }

  // ---------- REMEDIATION (WordPreStep 재사용) ----------
  if (phase === "remediation") {
    return (
      <div className="space-y-3">
        <Card className="p-3 border-amber-500/40 bg-amber-50/40 dark:bg-amber-500/10 text-xs font-bold text-amber-700 dark:text-amber-300">
          🔁 틀린 단어 {wrongEntries.length}개의 4단계 복습을 완료해야 재시험 버튼이 활성화됩니다.
        </Card>
        <WordPreStep
          sentenceId={`${sentenceId}__remediation_${attemptNo}`}
          skipRequestSentenceId={sentenceId}
          skipRequestActivityId={`remediation_${attemptNo}`}
          entries={wrongEntries}
          onCompleted={onRemediationDone}
        />
      </div>
    );
  }

  // ---------- REMEDIATION DONE → RETRY ----------
  return (
    <Card className="p-6 space-y-4 border-primary/30 bg-gradient-to-br from-primary/5 to-accent/5">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-full bg-primary/15 flex items-center justify-center">
          <RefreshCw className="w-5 h-5 text-primary" />
        </div>
        <div>
          <div className="text-lg font-extrabold text-primary">복습 완료!</div>
          <div className="text-xs text-muted-foreground">
            이제 재시험을 볼 수 있어요.
          </div>
        </div>
      </div>
      <div className="flex justify-end">
        <Button size="lg" onClick={startRetry}>재시험 보기 →</Button>
      </div>
    </Card>
  );
};
