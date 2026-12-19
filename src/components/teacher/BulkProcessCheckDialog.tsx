import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { sendProcessChecks } from "@/lib/translationProcessChecks";
import { PROCESS_CHECK_CHOICES, PROCESS_CHECK_MESSAGE } from "@/lib/translationProcessPolicy";
import { toast } from "@/hooks/use-toast";

export interface BulkProcessCheckTarget {
  id: string;
  display_name?: string | null;
  student_no?: string | null;
  process_check?: "waiting" | "answered" | null;
}

/** 복붙 의심 제출 여러 건에 같은 해석 과정 질문을 보낸다. 이미 보낸 건은 다시 보내지 않는다. */
export function BulkProcessCheckDialog({ targets, onOpenChange }: { targets: BulkProcessCheckTarget[]; onOpenChange: (open: boolean) => void }) {
  const [message, setMessage] = useState(PROCESS_CHECK_MESSAGE);
  const [remaining, setRemaining] = useState(() => targets.filter(target => !target.process_check));
  const [failed, setFailed] = useState(0);
  const alreadySent = targets.length - targets.filter(target => !target.process_check).length;
  const client = useQueryClient();
  const send = useMutation({
    mutationFn: () => sendProcessChecks(remaining.map(target => target.id), message),
    onSuccess: async result => {
      await client.invalidateQueries({ queryKey: ["translation-process-check"] });
      setFailed(result.failed.length);
      setRemaining(previous => previous.filter(target => result.failed.includes(target.id)));
      if (result.failed.length) {
        toast({ title: `${result.sent.length}건 전송, ${result.failed.length}건 실패`, description: "실패한 건은 남겨 두었습니다. 다시 보내 주세요.", variant: "destructive" });
      } else {
        toast({ title: `${result.sent.length}건에 해석 과정 질문을 보냈습니다`, description: "학생이 답하면 승인가능함으로 이동합니다." });
        onOpenChange(false);
      }
    },
    onError: () => toast({ title: "질문을 보내지 못했습니다", description: "잠시 후 다시 보내 주세요.", variant: "destructive" }),
  });
  return <Dialog open onOpenChange={open => { if (!send.isPending) onOpenChange(open); }}>
    <DialogContent className="max-h-[85vh] overflow-y-auto">
      <DialogHeader>
        <DialogTitle>해석 과정 질문 보내기 · {remaining.length}건</DialogTitle>
        <DialogDescription>복사를 단정하지 않는 안내입니다. 학생은 원문·본인 분석·본인 해석을 보면서 답하고, 답하면 승인가능함으로 이동합니다. 승인은 선생님이 합니다.</DialogDescription>
      </DialogHeader>
      <div className="space-y-3">
        {alreadySent > 0 && <p className="text-sm text-muted-foreground">이미 질문을 보낸 {alreadySent}건은 제외합니다.</p>}
        <p className="text-sm">{remaining.map(target => target.display_name ?? target.student_no ?? "학생").join(", ") || "새로 보낼 제출이 없습니다."}</p>
        <label htmlFor="bulk-process-message" className="text-sm font-medium">학생에게 보낼 안내</label>
        <Textarea id="bulk-process-message" value={message} onChange={event => setMessage(event.target.value)} maxLength={2000} rows={6} disabled={send.isPending} />
        <p className="text-sm font-medium">학생 선택지 · 복수 선택</p>
        {PROCESS_CHECK_CHOICES.map(choice => <p key={choice} className="text-sm">· {choice}</p>)}
        {failed > 0 && <p role="alert" className="text-sm text-destructive">{failed}건을 보내지 못했습니다. 다시 보내기를 눌러 주세요.</p>}
      </div>
      <DialogFooter>
        <Button variant="outline" disabled={send.isPending} onClick={() => onOpenChange(false)}>닫기</Button>
        <Button disabled={send.isPending || !message.trim() || remaining.length === 0} onClick={() => send.mutate()}>
          {send.isPending ? "보내는 중…" : failed > 0 ? `실패 ${remaining.length}건 다시 보내기` : `${remaining.length}건에 질문 보내기`}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}
