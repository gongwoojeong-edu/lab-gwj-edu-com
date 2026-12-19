import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { fetchProcessCheck, sendProcessCheck } from "@/lib/translationProcessChecks";
import { PROCESS_CHECK_CHOICES, PROCESS_CHECK_MESSAGE } from "@/lib/translationProcessPolicy";
import { useProcessCheckRealtime } from "@/hooks/useProcessCheckRealtime";
import { toast } from "@/hooks/use-toast";

export function TranslationProcessCheckDialog({ approvalId, studentId, studentName, canSend }: { approvalId: string; studentId: string; studentName: string; canSend: boolean }) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState(PROCESS_CHECK_MESSAGE);
  const client = useQueryClient();
  const query = useQuery({ queryKey: ["translation-process-check", "approval", approvalId], queryFn: () => fetchProcessCheck(approvalId), enabled: open, retry: false });
  useEffect(() => { if (query.isError) toast({ title: "해석 과정 확인 요청을 불러오지 못했습니다", description: "다시 불러오기를 눌러 주세요.", variant: "destructive" }); }, [query.isError]);
  useProcessCheckRealtime(open ? studentId : undefined);
  const send = useMutation({
    mutationFn: () => sendProcessCheck(approvalId, message),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["translation-process-check"] });
      toast({ title: "해석 과정 확인 요청을 보냈습니다", description: "승인 상태와 학습 진도는 바꾸지 않습니다." });
    },
    onError: () => toast({ title: "확인 요청을 보내지 못했습니다", description: "안내문을 확인하고 다시 보내 주세요.", variant: "destructive" }),
  });
  const check = query.data;
  return <Dialog open={open} onOpenChange={setOpen}>
    <Button size="sm" variant="outline" onClick={() => setOpen(true)}>해석 과정 확인</Button>
    <DialogContent className="max-h-[85vh] overflow-y-auto">
      <DialogHeader><DialogTitle>해석 과정 확인 · {studentName}</DialogTitle><DialogDescription>복사를 단정하지 않는 안내입니다. 학생의 답변만으로 자동 승인하거나 불이익을 주지 않습니다.</DialogDescription></DialogHeader>
      {query.isPending ? <p role="status">요청을 불러오는 중…</p> : query.isError ? <div role="alert">요청을 불러오지 못했습니다. <Button variant="outline" onClick={() => void query.refetch()}>다시 불러오기</Button></div> : check ? <div className="space-y-3">
        <p className="text-sm whitespace-pre-wrap">{check.message}</p>
        <p className="font-semibold">{check.answered_at ? "학생 응답 완료" : "학생 응답 대기"}</p>
        {check.answers?.map(answer => <p key={answer} className="rounded border p-2 text-sm">{answer}</p>)}
        {check.student_note && <p className="whitespace-pre-wrap text-sm">추가 설명: {check.student_note}</p>}
        {check.answered_at && <p className="text-xs text-muted-foreground">{new Date(check.answered_at).toLocaleString("ko-KR")}</p>}
        <p className="text-xs text-muted-foreground">선택한 짧은 구절의 단어 뜻과 어법을 학생이 직접 설명하도록 지도해 주세요. 최종 승인은 기존 승인하기에서 판단합니다.</p>
      </div> : canSend ? <div className="space-y-3">
        <label htmlFor={`process-message-${approvalId}`} className="text-sm font-medium">학생에게 보낼 안내</label>
        <Textarea id={`process-message-${approvalId}`} value={message} onChange={event => setMessage(event.target.value)} maxLength={2000} rows={6} />
        <p className="text-sm font-medium">학생 선택지 · 복수 선택</p>
        {PROCESS_CHECK_CHOICES.map(choice => <p key={choice} className="text-sm">· {choice}</p>)}
        {send.isError && <p role="alert" className="text-sm text-destructive">전송에 실패했습니다. 작성한 안내는 유지되며 다시 보낼 수 있습니다.</p>}
        <Button disabled={send.isPending || !message.trim()} onClick={() => send.mutate()}>{send.isPending ? "보내는 중…" : "학생에게 확인 요청 보내기"}</Button>
      </div> : <p className="text-sm">등록된 확인 요청이 없습니다. 복붙 의심 문항에서 요청을 보낼 수 있습니다.</p>}
    </DialogContent>
  </Dialog>;
}