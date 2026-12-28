import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AnalysisLabeledText } from "@/components/learning/AnalysisLabeledText";
import { SkeletonKeyEditor } from "@/components/learning/SkeletonKeyEditor";
import { ensureSkeleton, sentenceWords, skeletonItemLabel } from "@/lib/analysisSkeleton";
import { buildAnalysisElementRanges, type TranslationAnalysisAnswers } from "@/lib/translationAnalysis";
import { buildTokensFromEnglish } from "@/lib/sentenceSource";
import type { AnalysisSkipRequest } from "@/lib/analysisSkipRequests";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { toast } from "@/hooks/use-toast";

export function AnalysisSkipReviewDialog({ request, studentName, onReview }: {
  request: AnalysisSkipRequest;
  studentName: string;
  onReview: (decision: "approved" | "rejected", note?: string) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  return <>
    <Button size="sm" variant="outline" onClick={() => setOpen(true)}>분석·정답 검토</Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-4xl max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{request.request_kind === "review" ? "분석 검토 요청" : "분석 스킵 요청 검토"} · {studentName}</DialogTitle>
          <DialogDescription>학생 분석과 채점 정답을 비교하세요. 정답 오류는 수정하고, 학생 오답이면 반려할 수 있습니다. 검토 요청도 승인하면 한글해석으로 이동합니다. 정답 수정만으로 승인되지는 않습니다.</DialogDescription>
        </DialogHeader>
        {open && <ReviewContents request={request} onReview={onReview} onClose={() => setOpen(false)} />}
      </DialogContent>
    </Dialog>
  </>;
}

function ReviewContents({ request, onReview, onClose }: {
  request: AnalysisSkipRequest;
  onReview: (decision: "approved" | "rejected", note?: string) => Promise<void>;
  onClose: () => void;
}) {
  const client = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const isReview = request.request_kind === "review";
  const queryKey = ["analysis-skip-review", request.id, request.user_id, request.sentence_id];
  const query = useQuery({ queryKey, retry: false, staleTime: 0, queryFn: async () => {
    const [passage, progress, skeleton] = await Promise.all([
      supabase.from("textbook_passages").select("english").eq("code", request.sentence_id).maybeSingle(),
      supabase.from("owner_progress").select("owner_id, progress").eq("user_id", request.user_id).eq("sentence_id", request.sentence_id).eq("completed", true),
      // 채점 정답을 못 불러와도 학생 분석 확인과 승인·반려는 할 수 있어야 한다.
      ensureSkeleton(request.sentence_id).then(value => ({ value, error: null as string | null }), (e: unknown) => ({ value: null, error: e instanceof Error ? e.message : String(e) })),
    ]);
    if (passage.error) throw passage.error;
    if (progress.error) throw progress.error;
    if (!passage.data?.english) throw new Error("원문을 찾을 수 없습니다.");
    const answers: TranslationAnalysisAnswers = {};
    for (const row of progress.data ?? []) {
      if (row.progress && typeof row.progress === "object") answers[row.owner_id] = row.progress as TranslationAnalysisAnswers[string];
    }
    const items = skeleton.value?.items ?? null;
    return { english: passage.data.english, answers, skeleton: items ? { ...skeleton.value!, items } : null, skeletonError: items ? null : skeleton.error ?? "채점 정답을 확인할 수 없습니다." };
  } });
  const review = async (decision: "approved" | "rejected") => {
    setBusy(true);
    try { await onReview(decision, ...(isReview ? [note.trim()] : [])); onClose(); }
    catch (error) { toast({ title: "요청을 처리하지 못했어요", description: error instanceof Error ? error.message : String(error), variant: "destructive" }); }
    finally { setBusy(false); }
  };
  if (query.isPending) return <p role="status">학생 분석과 정답을 불러오는 중…</p>;
  if (query.isError) return <div role="alert" className="space-y-2 text-destructive">검토 자료를 불러오지 못했어요. {query.error.message}<div><Button variant="outline" onClick={() => void query.refetch()}>다시 불러오기</Button></div></div>;
  const { english, answers, skeleton, skeletonError } = query.data;
  const words = sentenceWords(english);
  const ranges = buildAnalysisElementRanges(answers, buildTokensFromEnglish(english), words);
  return <div className="space-y-4">
    {request.student_note && <section className="rounded border border-primary/30 p-3"><h3 className="font-semibold">학생의 검토 요청 이유</h3><p className="whitespace-pre-wrap text-sm">{request.student_note}</p></section>}
    {request.review_note && <p className="text-sm"><b>선생님 답변:</b> {request.review_note}</p>}
    <section className="rounded border border-border p-3 space-y-2">
      <h3 className="font-semibold">원문 · 학생 분석</h3>
      <AnalysisLabeledText english={english} answers={answers} />
      {ranges.length ? <ul className="text-sm space-y-1">{ranges.map((range, i) => <li key={i}>{range.element}{range.pattern ? `·${range.pattern[0]}형식` : ""}{range.usage ? `·${range.usage}` : ""} — {words.slice(range.start, range.end + 1).join(" ")}</li>)}</ul> : <p className="text-sm text-muted-foreground">저장된 학생 뼈대 분석이 없습니다.</p>}
    </section>
    <section className="rounded border border-border p-3 space-y-2">
      <h3 className="font-semibold">학생 채점에 쓰는 뼈대 정답</h3>
      <p className="text-xs text-muted-foreground">원장님 마스터키와 별도로 저장된 채점 정답입니다. 학생에게 잘못 안내되는 정답은 아래 ‘뼈대 정답 수정’에서 고쳐 주세요.</p>
      {!skeleton && <div role="alert" className="space-y-2 text-sm text-destructive">채점 정답을 불러오지 못했어요. {skeletonError} 학생 분석을 보고 승인·반려는 그대로 할 수 있습니다.<div><Button variant="outline" size="sm" onClick={() => void query.refetch()}>정답 다시 불러오기</Button></div></div>}
      {skeleton && <ul className="text-sm space-y-1">{skeleton.items.filter(item => !(item.clause === "verbal" && ["S", "V", "O", "C"].includes(item.element))).map((item, i) => { const label = skeletonItemLabel(item, words, skeleton.items); return <li key={i}>{label.clause} · {label.element} — {label.text}</li>; })}</ul>}
      {skeleton && !skeleton.items.length && <p className="text-sm text-muted-foreground">이 문장의 뼈대 정답 항목은 없습니다.</p>}
      <div className="flex flex-wrap gap-2">
        <SkeletonKeyEditor sentenceId={request.sentence_id} english={english} onSaved={() => client.invalidateQueries({ queryKey })} />
        <Button variant="outline" size="sm" onClick={() => window.open(`/learn/sentence/${encodeURIComponent(request.sentence_id)}?master=1`, "_blank", "noopener,noreferrer")}>마스터키 수정</Button>
      </div>
    </section>
    {request.status === "pending" && isReview && <div className="space-y-2"><Label htmlFor="analysis-review-answer">검토 답변</Label><Textarea id="analysis-review-answer" value={note} onChange={e => setNote(e.target.value)} maxLength={1000} placeholder="수정한 정답이나 학생이 고칠 부분을 짧게 적어 주세요." /></div>}
    {request.status === "pending" && <div className="flex flex-wrap justify-end gap-2">
      <Button variant="outline" disabled={busy || query.isFetching || (isReview && !note.trim())} onClick={() => void review("rejected")}>학생 오답 · 반려</Button>
      <Button disabled={busy || query.isFetching || (isReview && !note.trim())} onClick={() => void review("approved")}>{isReview ? "검토 후 승인 · 한글해석 이동" : "검토 후 스킵 승인"}</Button>
    </div>}
  </div>;
}