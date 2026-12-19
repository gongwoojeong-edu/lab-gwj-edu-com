import { useEffect, useState } from "react";
import { Loader2, PenLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/hooks/use-toast";
import { fetchTranslationAiReview, requestCoachingDraft, type TranslationAiReview } from "@/lib/translationAiReview";
import { hasCoachingDraft, type CoachingDraft } from "@/lib/coachingDraft";

interface Props {
  approvalId: string;
  onInsert: (draft: Partial<CoachingDraft>) => void;
  disabled?: boolean;
}

/**
 * ‘검토 필요’ 제출의 코칭 초안을 선생님이 눌렀을 때만 코칭 입력란에 넣는다.
 * 입력란은 열려 있는 동안 학생 화면으로 실시간 중계되므로 자동으로 채우지 않는다.
 * 코칭 화면 캡처에 찍혀도 오해가 없도록 버튼에는 초안의 출처를 적지 않는다.
 */
export function CoachingDraftButton({ approvalId, onInsert, disabled }: Props) {
  const [review, setReview] = useState<TranslationAiReview | null>(null);
  const [busy, setBusy] = useState(false);
  const [empty, setEmpty] = useState(false);

  useEffect(() => {
    let alive = true;
    setReview(null);
    setEmpty(false);
    // 초안은 참고용이라 조회 실패가 첨삭을 막지 않는다. 버튼만 보이지 않는다.
    fetchTranslationAiReview(approvalId).then((row) => { if (alive) setReview(row); }).catch(() => undefined);
    return () => { alive = false; };
  }, [approvalId]);

  if (!review || review.status !== "needs_review") return null;
  const ready = hasCoachingDraft(review.coaching);
  // 초안을 만들었지만 넣을 내용이 없는 제출에는 버튼을 보이지 않는다.
  if (review.coaching != null && !ready && !empty) return null;

  const run = async () => {
    if (busy) return;
    if (ready) { onInsert(review.coaching!); return; }
    setBusy(true);
    try {
      const next = await requestCoachingDraft(approvalId);
      setReview(next);
      if (hasCoachingDraft(next.coaching)) onInsert(next.coaching!);
      else setEmpty(true);
    } catch (e) {
      toast({ title: "코칭 초안을 만들지 못했어요", description: e instanceof Error ? e.message : String(e), variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex items-center gap-2 flex-wrap">
      <Button type="button" size="sm" variant="outline" className="h-7 px-2 text-[11px]" onClick={run} disabled={disabled || busy || empty} data-testid="coach-draft-insert" title="초안을 입력란에 넣습니다. 확인·수정한 뒤 전송해 주세요.">
        {busy ? <Loader2 className="size-3 mr-1 animate-spin" /> : <PenLine className="size-3 mr-1" />}
        {ready ? "코칭 초안 넣기" : "코칭 초안 만들기"}
      </Button>
      {empty && <span className="text-[11px] text-muted-foreground">넣을 초안이 없어요. 직접 작성해 주세요.</span>}
    </div>
  );
}
