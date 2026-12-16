import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";
import { Check, Eye, EyeOff } from "lucide-react";
import { fetchTranslation, upsertTranslation } from "@/integrations/supabase/storage";
import { toast } from "@/hooks/use-toast";
import { stripKoreanFromEnglishSource } from "@/lib/sentenceSource";
import { UnknownWordActivity } from "@/components/learning/UnknownWordActivity";
import { WordReferentChoices } from "@/components/learning/WordReferentChoices";
import { WordReferentPopover } from "@/components/learning/WordReferentPopover";
import { cn } from "@/lib/utils";
import { STAFF_REFERENT_WORDS, describeAnswer, isAnswerComplete, missingReferents, referentCandidates, shouldBlockForWrongReferents, splitWords, type ReferentAnswer } from "@/lib/pronounReferents";
import { deleteReferentAnswer, fetchPreviousSentence, fetchReferents, fetchRequiredReferentIndices, precheckReferents, saveReferentAnswer, saveReferents } from "@/lib/pronounReferentStore";
import { supabase } from "@/integrations/supabase/client";
import { useQuery } from "@tanstack/react-query";
import type { SentenceToken } from "@/data/sentences";
import { buildTranslationAnalysisLabels, fetchOwnCompletedAnalysis } from "@/lib/translationAnalysis";
import { MAX_REFERENT_RETRIES, type ReferentCorrection } from "../../../supabase/functions/_shared/referentReviewPolicy";

interface Props {
  sentenceId: string;
  englishSentence: string;
  tokens: SentenceToken[];
  onSubmitted: (submittedText: string) => void;
  /** 재학습(다시하기) 진입 시 true — 이전에 제출한 해석을 불러와 그대로 고쳐 쓸 수 있게 한다. */
  redoMode?: boolean;
  /** 정답 등록(마스터): the·such 같은 단어에도 지시어 선택지를 연다. */
  masterMode?: boolean;
}

/**
 * 한글 해석 단계.
 * 정책: 학생이 화면에 들어왔을 때 이전 제출한 한글이 자동으로 보이지 않는다.
 *  - 이전 제출이 있으면 "제출됨" 뱃지만 표시하고, [이전 제출 보기/숨기기] 버튼으로만 노출.
 *  - textarea 는 항상 빈 상태로 시작 → 학생이 새로 작성.
 */
export const TranslationStep = ({ sentenceId, englishSentence, tokens, onSubmitted, redoMode = false, masterMode = false }: Props) => {
  const [text, setText] = useState("");
  const [previousText, setPreviousText] = useState<string | null>(null);
  const [showPrevious, setShowPrevious] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const safeEnglishSentence = stripKoreanFromEnglishSource(englishSentence);
  const [referents, setReferents] = useState<ReferentAnswer[]>([]);
  // 지시어는 이 단계에서 원문의 단어를 눌러 그 자리에서 고른다 (고르는 즉시 저장).
  const [requiredRefs, setRequiredRefs] = useState<number[]>([]);
  const [referentLoadFailed, setReferentLoadFailed] = useState(false);
  const [popupWord, setPopupWord] = useState<number | null>(null);
  const [pendingWord, setPendingWord] = useState<number | null>(null);
  /** 바로 앞 문장: undefined = 불러오는 중, null = 없음 */
  const [previousSentence, setPreviousSentence] = useState<string | null | undefined>(undefined);
  const wordRefs = useRef<Map<number, HTMLElement>>(new Map());
  const rawWords = useMemo(() => safeEnglishSentence.trim().split(/\s+/).filter(Boolean), [safeEnglishSentence]);
  const cleanWords = useMemo(() => splitWords(safeEnglishSentence), [safeEnglishSentence]);
  const candidateSet = useMemo(() => new Set(referentCandidates(safeEnglishSentence, requiredRefs).map((c) => c.index)), [safeEnglishSentence, requiredRefs]);
  const missing = missingReferents(safeEnglishSentence, referents, requiredRefs);
  const [wrongRefs, setWrongRefs] = useState<number[]>([]);
  const [refRetries, setRefRetries] = useState(0);
  const [refCorrections, setRefCorrections] = useState<ReferentCorrection[]>([]);
  const [refAnswersShown, setRefAnswersShown] = useState(false);
  const analysisQuery = useQuery({
    queryKey: ["own-completed-analysis", sentenceId],
    queryFn: () => fetchOwnCompletedAnalysis(sentenceId),
    retry: 1,
  });
  const analysisLabels = useMemo(
    () => buildTranslationAnalysisLabels(analysisQuery.data ?? {}, tokens, rawWords),
    [analysisQuery.data, tokens, rawWords],
  );

  useEffect(() => {
    if (!analysisQuery.error) return;
    toast({ title: "분석 라벨을 불러오지 못했어요", description: "원문 아래의 다시 불러오기 버튼을 눌러 주세요.", variant: "destructive" });
  }, [analysisQuery.error]);

  useEffect(() => {
    // 정책: 새 학습 진입 시 이전 제출 내용을 불러오지 않는다.
    // (예전 attempt 해석이 붙어 있거나 "제출됨"으로 보이는 문제 방지)
    // 예외: 재학습(다시하기)에서는 이전 해석을 불러와 고쳐 쓸 수 있게 한다.
    setText("");
    setShowPrevious(false);
    setPreviousText(null);
    setSubmitted(false);
    setReferents([]);
    setWrongRefs([]);
    setRefRetries(0);
    setRefCorrections([]);
    setRefAnswersShown(false);
    setRequiredRefs([]);
    setReferentLoadFailed(false);
    setPopupWord(null);
    setPendingWord(null);
    setPreviousSentence(undefined);
    let alive = true;
    fetchPreviousSentence(sentenceId)
      .then((prev) => { if (alive) setPreviousSentence(prev ? stripKoreanFromEnglishSource(prev) : null); })
      .catch(() => { if (alive) setPreviousSentence(null); });
    // 이미 고른 지시어를 불러온다. 불러오는 사이 고른 답은 덮어쓰지 않는다.
    supabase.auth.getUser().then(async ({ data }) => {
      const uid = data.user?.id;
      if (!uid) return;
      const required = await fetchRequiredReferentIndices(sentenceId);
      if (!alive) return;
      setRequiredRefs(required);
      try {
        const rows = await fetchReferents(uid, sentenceId);
        if (!alive) return;
        setReferents((cur) => [...rows.filter((r) => !cur.some((c) => c.wordIndex === r.wordIndex)), ...cur].sort((x, y) => x.wordIndex - y.wordIndex));
      } catch {
        if (alive) {
          setReferentLoadFailed(true);
          toast({ title: "지시어를 불러오지 못했어요", description: "밑줄 친 단어를 눌러 다시 골라 주세요.", variant: "destructive" });
        }
      }
    });
    if (!redoMode) {
      setLoading(false);
      return () => { alive = false; };
    }
    // 이전 제출본 조회가 늦거나 실패해도 학생이 새 답안을 입력하는 작업은 막지 않는다.
    setLoading(false);
    fetchTranslation(sentenceId)
      .then((prev) => {
        if (!alive) return;
        const t = (prev ?? "").trim();
        if (t) {
          setPreviousText(t);
          // 조회 중 학생이 이미 입력했다면 그 내용을 덮어쓰지 않는다.
          setText((current) => current.trim() || t);
          setShowPrevious(false);
        }
      })
      .catch(() => {
        /* 이전 해석을 못 불러와도 빈 칸으로 작성 가능 */
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [sentenceId, redoMode]);

  const referentOffered = (i: number) =>
    candidateSet.has(i) || referents.some((a) => a.wordIndex === i) || (masterMode && STAFF_REFERENT_WORDS.has((cleanWords[i] ?? "").toLowerCase()));
  const saveWordReferent = (a: ReferentAnswer) => {
    setReferents((prev) => [...prev.filter((x) => x.wordIndex !== a.wordIndex), a].sort((x, y) => x.wordIndex - y.wordIndex));
    setWrongRefs((prev) => prev.filter((i) => i !== a.wordIndex));
    setPopupWord(null);
    supabase.auth.getUser()
      .then(({ data }) => { if (!data.user) throw new Error("로그인이 필요해요"); return saveReferentAnswer(data.user.id, sentenceId, a); })
      .then(() => toast({ title: "👉 지시어 저장됨", description: describeAnswer(a, cleanWords) }))
      .catch(() => toast({ title: "지시어를 저장하지 못했어요", description: "네트워크 상태를 확인한 뒤 다시 골라 주세요.", variant: "destructive" }));
  };
  const clearWordReferent = (wordIndex: number) => {
    setReferents((prev) => prev.filter((x) => x.wordIndex !== wordIndex));
    supabase.auth.getUser()
      .then(({ data }) => { if (!data.user) throw new Error("로그인이 필요해요"); return deleteReferentAnswer(data.user.id, sentenceId, wordIndex); })
      .catch(() => toast({ title: "지시어를 지우지 못했어요", description: "네트워크 상태를 확인한 뒤 다시 시도해 주세요.", variant: "destructive" }));
  };
  const handleWordClick = (i: number) => {
    if (pendingWord !== null) {
      if (i !== pendingWord) saveWordReferent({ wordIndex: pendingWord, word: cleanWords[pendingWord], kind: "in_sentence", targetIndex: i });
      setPendingWord(null);
      return;
    }
    if (referentOffered(i)) setPopupWord(i);
  };
  const referentDone = referents.filter((a) => candidateSet.has(a.wordIndex) && isAnswerComplete(a) && !wrongRefs.includes(a.wordIndex)).length;
  const popupAnswer = popupWord === null ? undefined : referents.find((a) => a.wordIndex === popupWord);

  const handleSubmit = async () => {
    if (!text.trim()) {
      toast({ title: "해석을 입력하세요", variant: "destructive" });
      return;
    }
    if (missing.length) {
      toast({ title: "밑줄 친 단어를 눌러 지시어를 모두 골라 주세요", description: missing.map((m) => m.word).join(", "), variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) throw new Error("로그인이 필요해요");
      const { wrong, corrections } = await precheckReferents(sentenceId, referents, refRetries);
      if (shouldBlockForWrongReferents(wrong, refRetries)) {
        setWrongRefs(wrong);
        setRefRetries((n) => n + 1);
        const names = referents.filter((r) => wrong.includes(r.wordIndex)).map((r) => r.word).join(", ");
        toast({ title: "대명사 지시어를 다시 골라 보세요", description: `틀린 것 같은 대명사: ${names}`, variant: "destructive" });
        return;
      }
      if (wrong.length && refRetries >= MAX_REFERENT_RETRIES && corrections.length && !refAnswersShown) {
        setWrongRefs(wrong);
        setRefCorrections(corrections);
        setRefAnswersShown(true);
        toast({ title: "지시어 정답을 확인해 주세요", description: "두 번 다시 골라도 틀린 항목의 정답을 보여 드려요. 정답을 확인하고 다시 제출해 주세요." });
        return;
      }
      setWrongRefs([]);
      await saveReferents(auth.user.id, sentenceId, referents);
      await upsertTranslation(sentenceId, text.trim());
      setPreviousText(text.trim());
      setSubmitted(true);
      toast({ title: "해석 저장 완료" });
      onSubmitted(text.trim());
    } catch (e) {
      toast({ title: "저장 실패", description: String(e), variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="p-4 space-y-3">
      <div className="space-y-1">
        <div className="text-xs text-muted-foreground">원문</div>
        <div className="flex flex-wrap gap-x-1.5 gap-y-1 text-base font-medium leading-relaxed" aria-label="원문">
          {rawWords.map((w, i) => {
            const answer = referents.find((a) => a.wordIndex === i);
            const done = isAnswerComplete(answer) && !wrongRefs.includes(i);
            const needs = candidateSet.has(i) || wrongRefs.includes(i);
            const labels = analysisLabels[i] ?? [];
            const clickable = pendingWord !== null || referentOffered(i);
            return (
              <span key={i} className="inline-flex flex-col items-center" title={labels.length ? `내 분석: ${labels.join(", ")}` : undefined}>
                <span aria-hidden="true" className="flex h-3 items-center gap-0.5 text-[9px] font-bold leading-3 text-primary/70">
                  {labels.map((label) => <span key={label}>{label}</span>)}
                </span>
                {clickable ? (
                  <button
                    type="button"
                    ref={(el) => { if (el) wordRefs.current.set(i, el); else wordRefs.current.delete(i); }}
                    disabled={pendingWord === i}
                    onClick={() => handleWordClick(i)}
                    className={cn(
                      "rounded px-0.5 hover:bg-accent disabled:bg-muted",
                      done ? "shadow-[inset_0_-2px_0_hsl(var(--primary)/0.55)]" : needs ? "shadow-[inset_0_-3px_0_hsl(var(--destructive))]" : "",
                    )}
                  >
                    {w}
                  </button>
                ) : <span>{w}</span>}
              </span>
            );
          })}
        </div>
        {analysisQuery.isError && (
          <div role="alert" className="flex items-center justify-between gap-2 rounded-md border border-destructive/30 bg-destructive/5 px-2 py-1 text-[11px] text-destructive">
            <span>저장된 분석 라벨을 불러오지 못했어요.</span>
            <button type="button" className="shrink-0 font-bold underline underline-offset-2" disabled={analysisQuery.isFetching} onClick={() => void analysisQuery.refetch()}>
              {analysisQuery.isFetching ? "불러오는 중…" : "다시 불러오기"}
            </button>
          </div>
        )}
        {pendingWord !== null ? (
          <div className="inline-flex items-center gap-2 rounded-lg border border-border bg-muted px-3 py-1.5 text-[11px] font-bold">
            👉 ‘{cleanWords[pendingWord]}’이(가) 가리키는 단어를 원문에서 누르세요
            <button type="button" className="text-[10px] font-semibold underline underline-offset-2" onClick={() => { setPopupWord(pendingWord); setPendingWord(null); }}>취소</button>
          </div>
        ) : candidateSet.size > 0 && (
          <p role="status" className={cn("text-[11px] font-bold", referentDone === candidateSet.size ? "text-primary" : "text-destructive")}>
            👉 지시어 {referentDone}/{candidateSet.size} — 밑줄 친 단어를 누르면 그 자리에서 지시어를 고를 수 있어요 (필수)
          </p>
        )}
        {referentLoadFailed && <p className="text-[11px] text-destructive">이전에 고른 지시어를 불러오지 못했어요. 밑줄 친 단어를 눌러 다시 골라 주세요.</p>}
        {popupWord !== null && pendingWord === null && (
          <WordReferentPopover key={popupWord} anchor={wordRefs.current.get(popupWord) ?? null} onClose={() => setPopupWord(null)}>
            <WordReferentChoices
              wordIndex={popupWord}
              word={cleanWords[popupWord] ?? ""}
              answer={popupAnswer}
              targetWord={popupAnswer?.targetIndex != null ? cleanWords[popupAnswer.targetIndex] : undefined}
              required={candidateSet.has(popupWord)}
              previousSentence={previousSentence}
              onPickInSentence={() => { setPendingWord(popupWord); setPopupWord(null); }}
              onChange={saveWordReferent}
              onClear={() => { clearWordReferent(popupWord); setPopupWord(null); }}
            />
          </WordReferentPopover>
        )}
      </div>
      <UnknownWordActivity key={sentenceId} sentenceId={sentenceId} englishSentence={safeEnglishSentence} />
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <label className="text-sm font-semibold">정독 기준 한글 해석</label>
          {previousText && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-6 px-2 text-[11px]"
              onClick={() => setShowPrevious((v) => !v)}
            >
              {showPrevious ? (
                <>
                  <EyeOff className="w-3 h-3 mr-1" /> 이전 제출 숨기기
                </>
              ) : (
                <>
                  <Eye className="w-3 h-3 mr-1" /> 이전 제출 보기
                </>
              )}
            </Button>
          )}
        </div>
        {showPrevious && previousText && (
          <div className="text-xs p-2 rounded-md bg-muted/40 border border-border whitespace-pre-wrap">
            <span className="text-muted-foreground font-bold">이전 제출:</span> {previousText}
          </div>
        )}
        <Textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={
            submitted
              ? "새로 작성한 뒤 [다시 제출]을 누르세요. (이전에 쓴 내용은 위 버튼으로 볼 수 있어요)"
              : "문장의 의미를 한국어로 정확하게 적어주세요."
          }
          rows={3}
          aria-label="한글해석 입력"
        />
        {wrongRefs.length > 0 && (
          <p className="text-[11px] text-destructive text-right">
            다시 골라야 할 대명사: {referents.filter((r) => wrongRefs.includes(r.wordIndex)).map((r) => r.word).join(", ")}
          </p>
        )}
        {refCorrections.length > 0 && (
          <div className="rounded-md border border-primary/30 bg-primary/5 p-3 space-y-1" role="region" aria-label="지시어 정답">
            <p className="text-sm font-semibold">지시어 정답</p>
            <p className="text-xs text-muted-foreground">두 번 다시 골라도 틀린 항목이에요. 정답을 확인하고 다시 제출해 주세요.</p>
            {refCorrections.map((c) => (
              <p key={c.wordIndex} className="text-sm">{cleanWords[c.wordIndex]} → {c.answer}</p>
            ))}
          </div>
        )}
        {missing.length > 0 && text.trim() && (
          <p className="text-[11px] text-destructive text-right">
            지시어를 골라야 할 단어: {missing.map((m) => m.word).join(", ")}
          </p>
        )}
        {submitted && !text.trim() && !loading && (
          <p className="text-[11px] text-amber-700 dark:text-amber-300 text-right">
            칸에 해석을 입력해야 [다시 제출] 버튼이 켜집니다.
          </p>
        )}
        <div className="flex items-center gap-2 justify-end flex-wrap">
          {submitted && (
            <span className="inline-flex items-center gap-1 text-sm text-emerald-600 dark:text-emerald-400">
              <Check className="w-4 h-4" /> 제출됨
            </span>
          )}
          {previousText && !text.trim() && !loading && (
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={() => {
                setText(previousText);
                setShowPrevious(true);
              }}
            >
              이전 내용 불러오기
            </Button>
          )}
          <Button onClick={handleSubmit} disabled={saving || loading || !text.trim() || missing.length > 0}>
            {submitted ? "다시 제출" : "해석 제출"}
          </Button>
        </div>
      </div>
    </Card>
  );
};
