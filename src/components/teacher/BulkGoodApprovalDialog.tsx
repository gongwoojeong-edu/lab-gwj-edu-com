import { useCallback, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PronounReferentReview } from "@/components/learning/PronounReferentReview";
import { approveGoodRequests, type BulkGoodApprovalResult } from "@/lib/bulkGoodApprovals";
import { toast } from "@/hooks/use-toast";

export interface BulkGoodApprovalItem {
  id: string;
  user_id: string;
  sentence_id: string;
  english?: string | null;
  display_name?: string | null;
  student_no?: string | null;
}

interface ReviewItemProps {
  item: BulkGoodApprovalItem;
  failure?: string;
  onReviewed: (approvalId: string, complete: boolean) => void;
}

const BulkReferentReviewItem = ({ item, failure, onReviewed }: ReviewItemProps) => {
  const onReviewChange = useCallback(
    (complete: boolean) => onReviewed(item.id, complete),
    [item.id, onReviewed],
  );

  return (
    <Card className="p-3 space-y-2" data-testid="bulk-good-review-item">
      <div className="flex items-center gap-2 flex-wrap">
        <Badge>{item.student_no ?? "학생"}</Badge>
        <span className="font-semibold text-sm">{item.display_name ?? "이름 없음"}</span>
        <span className="font-mono text-xs text-muted-foreground">{item.sentence_id}</span>
      </div>
      <PronounReferentReview
        approvalId={item.id}
        studentUserId={item.user_id}
        sentenceId={item.sentence_id}
        english={item.english ?? ""}
        onReviewChange={onReviewChange}
      />
      {failure && <p role="alert" className="text-xs text-destructive">승인 저장 실패: {failure}</p>}
    </Card>
  );
};

interface Props {
  targets: BulkGoodApprovalItem[];
  onOpenChange: (open: boolean) => void;
  onItemApproved: (approvalId: string) => void;
  onFinished: (result: BulkGoodApprovalResult) => void;
}

export const BulkGoodApprovalDialog = ({ targets, onOpenChange, onItemApproved, onFinished }: Props) => {
  const [remaining, setRemaining] = useState(targets);
  const [reviewed, setReviewed] = useState<Record<string, boolean>>({});
  const [failures, setFailures] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [doneCount, setDoneCount] = useState(0);
  const reviewedCount = remaining.filter((item) => reviewed[item.id]).length;

  const onReviewed = useCallback((approvalId: string, complete: boolean) => {
    setReviewed((prev) => ({ ...prev, [approvalId]: complete }));
  }, []);

  const approveAll = async () => {
    if (saving) return;
    const pendingTargets = remaining.filter((item) => reviewed[item.id] === true);
    if (pendingTargets.length === 0) {
      toast({ title: "승인할 제출의 대명사 지시어를 검토해 주세요", variant: "destructive" });
      return;
    }
    setSaving(true);
    setFailures({});
    const unreviewedCount = remaining.length - pendingTargets.length;
    try {
      const result = await approveGoodRequests(
        pendingTargets.map((item) => ({ id: item.id, sentenceId: item.sentence_id, studentUserId: item.user_id })),
        (approvalId) => {
          setDoneCount((n) => n + 1);
          setRemaining((prev) => prev.filter((item) => item.id !== approvalId));
          onItemApproved(approvalId);
        },
      );
      setFailures(Object.fromEntries(result.failures.map((failure) => [failure.id, failure.message])));
      if (result.failures.length === 0) {
        toast({ title: `${result.succeeded.length}건을 잘함으로 승인했습니다` });
        if (unreviewedCount === 0) onOpenChange(false);
      } else {
        toast({
          title: `${result.succeeded.length}건 승인, ${result.failures.length}건 실패`,
          description: "실패한 항목은 다시 시도할 수 있고, 미검토 항목은 검토 후 승인할 수 있습니다.",
          variant: "destructive",
        });
      }
      onFinished(result);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !saving) onOpenChange(false); }}>
      <DialogContent className="max-w-3xl max-h-[85vh] flex flex-col" data-testid="bulk-good-approval-dialog">
        <DialogHeader>
          <DialogTitle>선택한 {targets.length}건을 잘함으로 승인</DialogTitle>
          <DialogDescription>
            지시어 검토가 완료된 제출만 모아서 승인합니다. 지시어 대상이 없는 제출도 포함되며, 미검토 항목은 남겨둡니다.
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto space-y-3 pr-1">
          {remaining.map((item) => (
            <BulkReferentReviewItem
              key={item.id}
              item={item}
              failure={failures[item.id]}
              onReviewed={onReviewed}
            />
          ))}
        </div>
        <DialogFooter className="items-center gap-3 sm:justify-between">
          <span className="text-xs text-muted-foreground">
            {saving ? `승인 저장 중 · 누적 ${doneCount}건 완료` : `지시어 검토 완료 ${reviewedCount}/${remaining.length}건 · 미검토 ${remaining.length - reviewedCount}건`}
          </span>
          <div className="flex gap-2">
            <Button variant="outline" disabled={saving} onClick={() => onOpenChange(false)}>취소</Button>
            <Button
              data-testid="bulk-good-approve-button"
              disabled={saving || reviewedCount === 0}
              onClick={() => void approveAll()}
            >
              <ShieldCheck className="w-4 h-4 mr-1" />
              {saving ? "승인 중…" : `검토 완료 ${reviewedCount}건 승인(잘함)`}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
