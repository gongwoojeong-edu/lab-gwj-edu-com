import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { describeAnswer, matchesMaster, splitWords, pronounCandidates, STAFF_REFERENT_WORDS, referentCandidates, isReferentReviewComplete, referentReviewStatus, type ReferentAnswer } from "@/lib/pronounReferents";
import { fetchMasterReferents, fetchReferents } from "@/lib/pronounReferentStore";
import { cn } from "@/lib/utils";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";

type AiItem = { word_index: number; verdict: "correct" | "wrong" | "uncertain"; correct_answer: string; reason: string };
interface ReviewProps { approvalId?: string; onInsertMemo?: (text: string) => void; studentUserId: string; sentenceId: string; english: string; onReviewChange: (complete: boolean) => void }

/** 원문에 대상이 없으면 답안·원장 정답·AI를 읽지 않고 검토를 완료한다. */
export const PronounReferentReview = (props: ReviewProps) => {
  const { english, sentenceId, onReviewChange } = props;
  const known = useMemo(() => pronounCandidates(english), [english]);
  const words = useMemo(() => splitWords(english), [english]);
  // the 등은 원장이 따로 지정한 경우에만 대상. 답안 전체 대신 위치만 확인한다.
  const needsDesignatedCheck = known.length === 0 && words.some(word => STAFF_REFERENT_WORDS.has(word.toLowerCase()));
  const designated = useQuery({
    queryKey: ["approval-referent-required-indices", sentenceId, english],
    enabled: !!english.trim() && needsDesignatedCheck,
    retry: false,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("pronoun_referent_required_indices", { _sentence_id: sentenceId });
      if (error) throw new Error(error.message);
      return ((data ?? []) as unknown[]).map(Number).filter(index => Number.isInteger(index) && !!words[index]);
    },
  });
  const skip = !!english.trim() && known.length === 0 && (!needsDesignatedCheck || (designated.isSuccess && designated.data.length === 0));
  useEffect(() => { onReviewChange(skip); }, [skip, onReviewChange]);
  if (skip) return null;
  if (!english.trim()) return <div className="text-sm text-muted-foreground">원문을 불러오는 중…</div>;
  if (needsDesignatedCheck && designated.isError) return <div role="alert" className="text-sm text-destructive">지시어 대상 확인에 실패했어요.<Button variant="outline" size="sm" className="ml-2" onClick={() => void designated.refetch()}>다시 불러오기</Button></div>;
  if (needsDesignatedCheck && !designated.isSuccess) return <div className="text-sm text-muted-foreground">지시어 대상 확인 중…</div>;
  return <ReferentReviewItems key={`${props.approvalId}|${props.studentUserId}|${sentenceId}|${english}`} {...props} requiredIndices={designated.data ?? []} />;
};

/** 승인창: 맞은 지시어는 숨기고, 틀리거나 확인이 필요한 항목만 한 줄씩 표시 */
const ReferentReviewItems = ({ studentUserId, sentenceId, english, onReviewChange, approvalId, onInsertMemo, requiredIndices }: ReviewProps & { requiredIndices: number[] }) => {
  const [rows, setRows] = useState<ReferentAnswer[]>([]);
  const [master, setMaster] = useState<Map<number, ReferentAnswer>>(new Map());
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [reload, setReload] = useState(0);
  const [reviewed, setReviewed] = useState<Set<number>>(new Set());
  const [ai, setAi] = useState<Map<number, AiItem> | null>(null);
  const [aiState, setAiState] = useState<"idle" | "loading" | "error">("idle");
  const [showPending, setShowPending] = useState(false);
  useEffect(() => {
    let alive = true;
    setError(null);
    setLoaded(false);
    setRows([]);
    setMaster(new Map());
    setReviewed(new Set());
    setAi(null);
    setAiState("idle");
    onReviewChange(false);
    Promise.all([fetchReferents(studentUserId, sentenceId), fetchMasterReferents(sentenceId)])
      .then(([r, m]) => { if (alive) { setRows(r); setMaster(m); setLoaded(true); } })
      .catch((e) => { if (alive) {
        setError(String(e?.message ?? e));
        toast({ title: "대명사 지시어를 불러오지 못했어요", description: "다시 불러온 후 검토해 주세요.", variant: "destructive" });
      } });
    return () => { alive = false; };
  }, [studentUserId, sentenceId, english, reload, onReviewChange]);
  useEffect(() => {
    if (!loaded || !approvalId || !rows.length) return;
    // 원장 정답이 모든 항목에 있으면 AI 호출 없이 정답과 비교
    if (rows.every(r => master.has(r.wordIndex))) return;
    let alive = true;
    setAiState("loading");
    supabase.functions.invoke("review-referents", { body: { approvalId } }).then(({ data, error }) => {
      if (!alive) return;
      if (error || data?.ok === false) { setAiState("error"); return; }
      const items = (data?.review?.items ?? data?.items ?? []) as AiItem[];
      setAi(new Map(items.map(i => [i.word_index, i])));
      setAiState("idle");
    });
    return () => { alive = false; };
  }, [loaded, approvalId, rows, master]);
  const candidates = referentCandidates(english, [...requiredIndices, ...master.keys(), ...rows.map(a => a.wordIndex)]);
  const items = candidates.map(c => {
    const answer = rows.find(r => r.wordIndex === c.index);
    const m = master.get(c.index);
    const aiItem = !m ? ai?.get(c.index) : undefined;
    return { c, answer, m, aiItem, status: referentReviewStatus(answer, m, aiItem?.verdict) };
  });
  // 맞은 항목은 선생님 체크 없이 통과. 틀림·확인 필요만 직접 확인한다.
  const open = items.filter(i => i.status !== "correct");
  const complete = isReferentReviewComplete(loaded && !!english.trim(), !!error, open.map(i => i.c.index), reviewed);
  useEffect(() => { onReviewChange(complete); }, [complete, onReviewChange]);
  if (error) return <div className="text-sm text-destructive">대명사 지시어를 불러오지 못했어요: {error}<Button variant="outline" size="sm" className="ml-2" onClick={() => setReload(n => n + 1)}>다시 불러오기</Button></div>;
  if (!loaded || !english.trim()) return <div className="text-sm text-muted-foreground">대명사 지시어 확인 중…</div>;
  if (!candidates.length) return <div className="text-sm text-muted-foreground">대명사 지시어 검토 항목 없음</div>;
  const words = splitWords(english);
  // 판정을 기다리는 동안에는 아직 틀렸는지 모르는 항목을 펼치지 않는다(원하면 직접 확인 가능).
  const judging = aiState === "loading" && !showPending;
  const shown = judging ? open.filter(i => i.status === "wrong" || !i.answer) : open;
  if (!open.length) return <div className="text-sm text-muted-foreground">대명사 지시어 {candidates.length}개 · 틀린 항목 없음</div>;
  return (
    <div>
      <div className="text-sm font-medium">대명사 지시어 · {judging ? "확인 중" : `확인 필요 ${open.length}개`}{candidates.length > open.length && <span className="ml-1 font-normal text-muted-foreground">(맞은 {candidates.length - open.length}개는 숨김)</span>}</div>
      <ul className="text-sm space-y-2 mt-2">
        {shown.map(({ c, answer: a, m, aiItem, status }) => (
            <li key={c.index} className={cn(status === "wrong" && "text-destructive")}>
              <label className="flex items-start gap-2 cursor-pointer">
              <Checkbox aria-label={`${c.word} 지시어 검토 완료`} checked={reviewed.has(c.index)} onCheckedChange={(checked) => setReviewed(prev => {
                const next = new Set(prev);
                if (checked === true) next.add(c.index); else next.delete(c.index);
                return next;
              })} />
              <span>{a ? describeAnswer(a, words) : `${c.word} → 미제출`}
              {status === "wrong" && m && <span className="ml-2 text-[11px]">(정답: {describeAnswer(m, words)})</span>}
              {aiItem && <span className={cn("ml-2 text-[11px]", aiItem.verdict === "wrong" ? "text-destructive" : "text-muted-foreground")}>AI {aiItem.verdict === "wrong" ? `틀림 · 정답 제안: ${aiItem.correct_answer}` : "판단 불가"} — {aiItem.reason}</span>}
              {a && !m && !aiItem && <span className="ml-2 text-[11px] text-muted-foreground">판정 없음 · 직접 확인</span>}
              <span className="ml-2 text-[11px] text-muted-foreground">검토 완료</span></span>
              </label>
            </li>
        ))}
      </ul>
      {judging && <div className="text-[11px] text-muted-foreground mt-1">AI가 지시어를 판정하는 중…<Button type="button" variant="link" size="sm" className="h-auto p-0 ml-2 text-[11px]" onClick={() => setShowPending(true)}>기다리지 않고 직접 확인</Button></div>}
      {aiState === "loading" && showPending && <div className="text-[11px] text-muted-foreground mt-1">AI가 지시어를 판정하는 중…</div>}
      {aiState === "error" && <div className="text-[11px] text-destructive mt-1">AI 판정을 불러오지 못했어요. 직접 검토해 주세요.</div>}
      {(() => {
        const wrong = candidates.flatMap(c => {
          const m = master.get(c.index); const a = rows.find(r => r.wordIndex === c.index);
          if (m) return a && !matchesMaster(a, m) ? [`${c.word} → ${describeAnswer(m, words)}`] : [];
          const i = ai?.get(c.index); return i?.verdict === "wrong" ? [`${c.word} → ${i.correct_answer}`] : [];
        });
        return wrong.length > 0 && onInsertMemo ? (
          <Button type="button" variant="outline" size="sm" className="mt-2" onClick={() => { onInsertMemo(`대명사 지시어 정답: ${wrong.join(", ")}`); toast({ title: "코칭 메모에 정답을 넣었어요" }); }}>
            틀린 지시어 정답을 코칭 메모에 넣기 ({wrong.length})
          </Button>
        ) : null;
      })()}
    </div>
  );
};
