import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { describeAnswer, matchesMaster, splitWords, pronounCandidates, STAFF_REFERENT_WORDS, referentCandidates, isReferentReviewComplete, type ReferentAnswer } from "@/lib/pronounReferents";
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

/** 승인창: 학생이 적은 대명사 지시어를 한 줄씩, 정답과 다르면 표시 */
const ReferentReviewItems = ({ studentUserId, sentenceId, english, onReviewChange, approvalId, onInsertMemo, requiredIndices }: ReviewProps & { requiredIndices: number[] }) => {
  const [rows, setRows] = useState<ReferentAnswer[]>([]);
  const [master, setMaster] = useState<Map<number, ReferentAnswer>>(new Map());
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [reload, setReload] = useState(0);
  const [reviewed, setReviewed] = useState<Set<number>>(new Set());
  const [ai, setAi] = useState<Map<number, AiItem> | null>(null);
  const [aiState, setAiState] = useState<"idle" | "loading" | "error">("idle");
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
      // AI가 맞다고 본 항목은 검토 완료로 미리 체크(틀림·판단 불가만 선생님이 직접 확인)
      setReviewed(prev => new Set([...prev, ...items.filter(i => i.verdict === "correct" && !master.has(i.word_index)).map(i => i.word_index)]));
      setAiState("idle");
    });
    return () => { alive = false; };
  }, [loaded, approvalId, rows, master]);
  const candidates = referentCandidates(english, [...requiredIndices, ...master.keys(), ...rows.map(a => a.wordIndex)]);
  const complete = isReferentReviewComplete(loaded && !!english.trim(), !!error, candidates.map(c => c.index), reviewed);
  useEffect(() => { onReviewChange(complete); }, [complete, onReviewChange]);
  if (error) return <div className="text-sm text-destructive">대명사 지시어를 불러오지 못했어요: {error}<Button variant="outline" size="sm" className="ml-2" onClick={() => setReload(n => n + 1)}>다시 불러오기</Button></div>;
  if (!loaded || !english.trim()) return <div className="text-sm text-muted-foreground">대명사 지시어 확인 중…</div>;
  if (!candidates.length) return <div className="text-sm text-muted-foreground">대명사 지시어 검토 항목 없음</div>;
  const words = splitWords(english);
  return (
    <div>
      <div className="text-sm font-medium">대명사 지시어 · 검토 {reviewed.size}/{candidates.length}</div>
      <ul className="text-sm space-y-2 mt-2">
        {candidates.map((c) => {
          const a = rows.find(r => r.wordIndex === c.index);
          const m = master.get(c.index);
          const aiItem = !m ? ai?.get(c.index) : undefined;
          const ok = a ? (m ? matchesMaster(a, m) : aiItem ? aiItem.verdict !== "wrong" : null) : false;
          return (
            <li key={c.index} className={cn(ok === false && "text-destructive")}>
              <label className="flex items-start gap-2 cursor-pointer">
              <Checkbox aria-label={`${c.word} 지시어 검토 완료`} checked={reviewed.has(c.index)} onCheckedChange={(checked) => setReviewed(prev => {
                const next = new Set(prev);
                if (checked === true) next.add(c.index); else next.delete(c.index);
                return next;
              })} />
              <span>{a ? describeAnswer(a, words) : `${c.word} → 미제출`}
              {ok === false && m && <span className="ml-2 text-[11px]">(정답: {describeAnswer(m, words)})</span>}
              {aiItem && <span className={cn("ml-2 text-[11px]", aiItem.verdict === "wrong" ? "text-destructive" : "text-muted-foreground")}>AI {aiItem.verdict === "correct" ? "맞음" : aiItem.verdict === "wrong" ? `틀림 · 정답 제안: ${aiItem.correct_answer}` : "판단 불가"} — {aiItem.reason}</span>}
              <span className="ml-2 text-[11px] text-muted-foreground">검토 완료</span></span>
              </label>
            </li>
          );
        })}
      </ul>
      {aiState === "loading" && <div className="text-[11px] text-muted-foreground mt-1">AI가 지시어를 판정하는 중…</div>}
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
