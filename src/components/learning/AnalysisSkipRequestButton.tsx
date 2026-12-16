import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Loader2, RefreshCw, Send } from "lucide-react";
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
}

export const AnalysisSkipRequestButton = ({ sentenceId, onApproved }: Props) => {
  const [request, setRequest] = useState<AnalysisSkipRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);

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
      const created = await requestAnalysisSkip(sentenceId);
      setRequest(created);
      setConfirmOpen(false);
      toast({ title: "선생님께 분석 스킵을 요청했어요", description: "승인되면 [승인 확인]을 눌러 한글 해석으로 넘어가세요." });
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
      {!loadError && request?.status === "pending" && <span className="text-[11px] text-muted-foreground">선생님 승인 대기 중</span>}
      {!loadError && request?.status === "rejected" && <span className="text-[11px] text-destructive">반려됨 · 다시 요청할 수 있어요</span>}
      {!loadError && request?.status === "approved" && <span className="text-[11px] font-semibold text-emerald-700">선생님 승인 완료</span>}
      {!loadError && (request?.status === "pending" || request?.status === "approved") ? (
        <Button type="button" variant="outline" size="sm" className="text-[11px]" disabled={busy} onClick={() => void checkApproval()}>
          {busy ? <Loader2 className="size-3.5 animate-spin" /> : request.status === "approved" ? <CheckCircle2 className="size-3.5" /> : <RefreshCw className="size-3.5" />}
          {request.status === "approved" ? "한글 해석으로 이동" : "승인 확인"}
        </Button>
      ) : !loadError ? (
        <Button type="button" variant="ghost" size="sm" className="text-[11px] text-muted-foreground" onClick={() => setConfirmOpen(true)}>
          <Send className="size-3.5" />{request?.status === "rejected" ? "분석 스킵 다시 요청" : "선생님께 분석 스킵 요청"}
        </Button>
      ) : null}

      <Dialog open={confirmOpen} onOpenChange={(open) => !busy && setConfirmOpen(open)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>분석 스킵을 요청할까요?</DialogTitle>
            <DialogDescription>
              뼈대 분석이 어렵거나 AI 답이 이상할 때 요청하세요. 선생님이 승인하면 이 문장은 한글 해석부터 이어갑니다. 비밀번호는 필요 없습니다.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" disabled={busy} onClick={() => setConfirmOpen(false)}>취소</Button>
            <Button disabled={busy} onClick={() => void submit()}>{busy && <Loader2 className="size-4 animate-spin" />}요청 등록</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};
