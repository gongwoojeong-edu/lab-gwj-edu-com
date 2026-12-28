import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Loader2, RefreshCw, Send } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import {
  fetchMyAnalysisSkipRequest,
  requestAnalysisSkip,
  type AnalysisSkipRequest,
} from "@/lib/analysisSkipRequests";

interface Props {
  sentenceId: string;
  /** 승인 후 뼈대 통과를 다시 읽고 해석 단계로 이동한다. */
  onApproved: () => Promise<void>;
  onReviewed?: () => Promise<void>;
}

export const AnalysisSkipRequestButton = ({ sentenceId, onApproved, onReviewed }: Props) => {
  const [request, setRequest] = useState<AnalysisSkipRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [requestKind, setRequestKind] = useState<"skip" | "review">("review");
  const [studentNote, setStudentNote] = useState("");
  const isReview = request?.request_kind === "review";

  const load = useCallback(async () => {
    setLoadError(false);
    try {
      const latest = await fetchMyAnalysisSkipRequest(sentenceId);
      setRequest(latest);
      return latest;
    } catch (error) {
      setLoadError(true);
      throw error;
    } finally {
      setLoading(false);
    }
  }, [sentenceId]);

  useEffect(() => {
    setLoading(true);
    void load().catch(() => {
      toast({ title: "분석 스킵 요청 상태를 불러오지 못했어요", variant: "destructive" });
    });
  }, [load]);

  const submit = async () => {
    setBusy(true);
    try {
      const created = await requestAnalysisSkip(sentenceId, requestKind === "review" ? { request_kind: "review", student_note: studentNote } : undefined);
      setRequest(created);
      setLoadError(false);
      setConfirmOpen(false);
      toast({ title: created.request_kind === "review" ? "선생님께 분석 검토를 요청했어요" : "선생님께 분석 스킵을 요청했어요", description: created.request_kind === "review" ? "검토 결과 확인을 눌러 답변을 확인하세요. 승인되면 한글 해석으로 넘어갑니다." : "승인되면 [승인 확인]을 눌러 한글 해석으로 넘어가세요." });
    } catch (error) {
      toast({ title: "요청이 저장되지 않았어요", description: "네트워크를 확인한 뒤 다시 시도해 주세요.", variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const checkApproval = async () => {
    setBusy(true);
    try {
      const latest = await load();
      if (latest?.request_kind === "review" && latest.status !== "approved") {
        if (latest.status === "pending") { toast({ title: "아직 선생님 검토를 기다리고 있어요" }); return; }
        await onReviewed?.();
        toast({ title: "선생님이 검토 요청을 반려했어요", description: latest.review_note ?? "분석을 고친 뒤 다시 채점해 주세요." });
        return;
      }
      if (latest?.status !== "approved") {
        toast({ title: latest?.status === "rejected" ? "선생님이 요청을 반려했어요" : "아직 선생님 승인을 기다리고 있어요" });
        return;
      }
      await onApproved();
    } catch (error) {
      toast({ title: "승인 상태를 반영하지 못했어요", description: error instanceof Error ? error.message : String(error), variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <Button type="button" variant="ghost" size="sm" disabled><Loader2 className="size-3.5 animate-spin" />요청 확인 중</Button>;

  return (
    <div className="flex items-center justify-end gap-1.5 flex-wrap">
      {loadError && (
        <span role="alert" className="text-[11px] text-destructive">
          요청 상태를 못 읽었어요
          <Button type="button" variant="ghost" size="sm" className="ml-1 h-7 px-2" onClick={() => { setLoading(true); void load().catch(() => undefined); }}>
            다시 불러오기
          </Button>
        </span>
      )}
      {!loadError && request?.status === "pending" && <span className="text-[11px] text-muted-foreground">{isReview ? "선생님 검토 대기 중" : "선생님 승인 대기 중"}</span>}
      {!loadError && request?.status === "rejected" && <span className="text-[11px] text-destructive">반려됨 · 다시 요청할 수 있어요</span>}
      {!loadError && request?.status === "approved" && <span className="text-[11px] font-semibold text-emerald-700">{isReview ? "분석 검토 완료" : "선생님 승인 완료"}</span>}
      {isReview && request?.review_note && <p className="w-full text-sm text-foreground"><b>선생님 답변:</b> {request.review_note}</p>}
      {(request?.status === "pending" || request?.status === "approved") ? (
        <Button type="button" variant="outline" size="sm" className="text-[11px]" disabled={busy} onClick={() => void checkApproval()}>
          {busy ? <Loader2 className="size-3.5 animate-spin" /> : request.status === "approved" ? <CheckCircle2 className="size-3.5" /> : <RefreshCw className="size-3.5" />}
          {request.status === "approved" ? "한글 해석으로 이동" : isReview ? "검토 결과 확인" : "승인 확인"}
        </Button>
      ) : (
        <>
          <Button type="button" variant="outline" size="sm" onClick={() => { setRequestKind("review"); setConfirmOpen(true); }}><Send className="size-3.5" />분석 검토 요청</Button>
          <Button type="button" variant="ghost" size="sm" className="text-[11px] text-muted-foreground" onClick={() => { setRequestKind("skip"); setConfirmOpen(true); }}>
            {request?.status === "rejected" ? "분석 스킵 다시 요청" : "선생님께 분석 스킵 요청"}
          </Button>
          {isReview && (request?.status === "rejected" || request?.status === "approved") && <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void checkApproval()}>검토 결과 확인</Button>}
        </>
      )}

      <Dialog open={confirmOpen} onOpenChange={(open) => !busy && setConfirmOpen(open)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{requestKind === "review" ? "분석 검토 요청" : "분석 스킵을 요청할까요?"}</DialogTitle>
            <DialogDescription>
              {requestKind === "review" ? "정답이나 오답 판정이 이상한 부분을 적어 주세요. 선생님이 내 분석과 정답을 비교해 답변합니다. 승인되면 한글 해석으로 이어갑니다. 요청만으로 분석을 건너뛰지는 않습니다." : "뼈대 분석이 어려울 때 요청하세요. 선생님이 승인하면 이 문장은 한글 해석부터 이어갑니다. 비밀번호는 필요 없습니다."}
            </DialogDescription>
          </DialogHeader>
          {requestKind === "review" && <div className="space-y-2"><Label htmlFor="analysis-review-reason">어느 부분이 왜 이상한가요?</Label><Textarea id="analysis-review-reason" value={studentNote} onChange={e => setStudentNote(e.target.value)} maxLength={1000} placeholder="예: who를 주격 관계대명사로 골랐는데 오답이라고 나와요." /></div>}
          <DialogFooter>
            <Button variant="outline" disabled={busy} onClick={() => setConfirmOpen(false)}>취소</Button>
            <Button disabled={busy || (requestKind === "review" && !studentNote.trim())} onClick={() => void submit()}>{busy && <Loader2 className="size-4 animate-spin" />}요청 등록</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};
