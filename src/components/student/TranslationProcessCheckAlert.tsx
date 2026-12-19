import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { useProcessCheckRealtime } from "@/hooks/useProcessCheckRealtime";
import { answerProcessCheck, fetchNextProcessCheck, fetchOwnCheckWork, type TranslationProcessCheck } from "@/lib/translationProcessChecks";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import { AnalysisLabeledText } from "@/components/learning/AnalysisLabeledText";

export function ProcessCheckResponse({ check, onDone }: { check: TranslationProcessCheck; onDone: () => void }) {
  const [answers, setAnswers] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const mutation = useMutation({
    mutationFn: () => answerProcessCheck(check, answers, note),
    onSuccess: () => { toast({ title: "선생님께 답변을 보냈어요" }); onDone(); },
    onError: () => toast({ title: "답변을 보내지 못했어요", description: "선택한 내용은 유지됩니다. 다시 보내 주세요.", variant: "destructive" }),
  });
  const work = useQuery({ queryKey: ["translation-process-check", "own-work", check.id], queryFn: () => fetchOwnCheckWork(check), retry: false });
  return <div className="space-y-4">
    {check.english && <div className="space-y-1 rounded border p-3">
      <p className="text-xs font-semibold text-muted-foreground">원문 · 내 분석</p>
      <AnalysisLabeledText english={check.english} answers={work.data?.analysis} className="text-sm" />
    </div>}
    <div className="space-y-1 rounded border p-3">
      <p className="text-xs font-semibold text-muted-foreground">내 해석</p>
      {work.isPending ? <p className="text-sm text-muted-foreground">내 해석과 분석을 불러오는 중…</p>
        : work.isError ? <p className="text-sm text-destructive">내 해석과 분석을 불러오지 못했어요. <Button size="sm" variant="outline" onClick={() => void work.refetch()}>내 해석 다시 불러오기</Button></p>
        : <p className="whitespace-pre-wrap text-sm">{work.data.translation?.trim() || "저장된 해석이 없어요."}</p>}
    </div>
    <p className="whitespace-pre-wrap text-sm">{check.message}</p>
    <fieldset className="space-y-3"><legend className="mb-2 text-sm font-semibold">해당하는 방법을 모두 골라 주세요</legend>
      {check.choices.map(choice => <label key={choice} className="flex items-center gap-3 rounded border p-3 text-sm">
        <Checkbox checked={answers.includes(choice)} disabled={mutation.isPending} onCheckedChange={checked => setAnswers(previous => checked === true ? [...previous, choice] : previous.filter(answer => answer !== choice))} />{choice}
      </label>)}
    </fieldset>
    <label className="block text-sm">추가 설명 (선택)<Textarea value={note} onChange={event => setNote(event.target.value)} maxLength={1000} disabled={mutation.isPending} /></label>
    {mutation.isError && <p role="alert" className="text-sm text-destructive">답변 저장에 실패했어요. 다시 보내 주세요.</p>}
    <Button onClick={() => mutation.mutate()} disabled={!answers.length || mutation.isPending}>{mutation.isPending ? "보내는 중…" : "답변 보내기"}</Button>
  </div>;
}

export function TranslationProcessCheckAlert() {
  const { user, roles } = useAuth();
  const uid = roles.includes("student") && !roles.includes("teacher") && !roles.includes("admin") ? user?.id : undefined;
  const [open, setOpen] = useState(false);
  const client = useQueryClient();
  const query = useQuery({ queryKey: ["translation-process-check", "student", uid], queryFn: () => fetchNextProcessCheck(uid!), enabled: !!uid, retry: false });
  useProcessCheckRealtime(uid);
  useEffect(() => { if (query.isError) toast({ title: "해석 과정 확인 요청을 불러오지 못했어요", description: "다시 불러오기를 눌러 주세요.", variant: "destructive" }); }, [query.isError]);
  if (!uid || (!query.data && !query.isError)) return null;
  return <>
    <div role="status" className="border-b border-primary/30 bg-background px-4 py-3">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold">{query.isError ? "해석 과정 확인 요청을 불러오지 못했어요" : "선생님이 해석 과정을 함께 확인하고 싶어 하세요"}</p>
        <Button size="sm" variant="outline" onClick={() => query.isError ? void query.refetch() : setOpen(true)}>{query.isError ? "다시 불러오기" : "해석 과정 답변하기"}</Button>
      </div>
    </div>
    <Dialog open={open && !!query.data} onOpenChange={setOpen}><DialogContent className="max-h-[85vh] overflow-y-auto">
      <DialogHeader><DialogTitle>해석 과정 확인</DialogTitle><DialogDescription>도움받은 방법을 솔직하게 알려 주세요. 비슷한 해석이라고 잘못한 것은 아니에요.</DialogDescription></DialogHeader>
      {query.data && <ProcessCheckResponse key={query.data.id} check={query.data} onDone={() => { setOpen(false); void client.invalidateQueries({ queryKey: ["translation-process-check"] }); }} />}
    </DialogContent></Dialog>
  </>;
}