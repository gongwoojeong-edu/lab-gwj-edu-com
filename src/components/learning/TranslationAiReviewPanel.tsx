import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Eye, EyeOff, HelpCircle, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import {
  fetchTranslationAiReview,
  requestTranslationAiReview,
  type TranslationAiReview,
  type TranslationAiReviewStatus,
} from "@/lib/translationAiReview";

const meta: Record<TranslationAiReviewStatus, { label: string; className: string }> = {
  needs_review: { label: "AI 검토 필요", className: "border-destructive/40 bg-destructive/5 text-destructive" },
  looks_good: { label: "AI 대체로 양호", className: "border-primary/30 bg-primary/5 text-primary" },
  uncertain: { label: "AI 판단 불가", className: "border-border bg-muted/40 text-muted-foreground" },
  failed: { label: "AI 분류 실패", className: "border-destructive/40 bg-destructive/5 text-destructive" },
};

function StatusIcon({ status }: { status: TranslationAiReviewStatus }) {
  if (status === "looks_good") return <CheckCircle2 className="size-4 shrink-0" />;
  if (status === "uncertain") return <HelpCircle className="size-4 shrink-0" />;
  return <AlertTriangle className="size-4 shrink-0" />;
}

/**
 * 학생 제출본에 대한 참고용 1차 분류만 표시한다. 등급·승인은 선생님이 결정한다.
 * 기본은 가려 둔다(한글해석 정답과 같은 방식) — 코칭 화면을 캡처해 보낼 때 AI 안내가 함께 찍히지 않도록.
 */
export function TranslationAiReviewPanel({ approvalId }: { approvalId: string }) {
  const [review, setReview] = useState<TranslationAiReview | null>(null);
  const [loading, setLoading] = useState(true);
  const [requesting, setRequesting] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [open, setOpen] = useState(false);

  // 다른 제출로 넘어가면 다시 가린다.
  useEffect(() => { setOpen(false); }, [approvalId]);

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let attempts = 0;
    setReview(null);
    setLoading(true);
    setLoadError(false);
    const load = async () => {
      try {
        const row = await fetchTranslationAiReview(approvalId);
        if (!alive) return;
        setReview(row);
        attempts += 1;
        // 제출 직후 승인창을 열어도 잠시 뒤 도착한 결과를 보여준다.
        if (!row && attempts < 10) timer = setTimeout(load, 2000);
        else setLoading(false);
      } catch {
        if (!alive) return;
        setLoadError(true);
        setLoading(false);
      }
    };
    void load();
    return () => { alive = false; if (timer) clearTimeout(timer); };
  }, [approvalId, reloadNonce]);

  const retry = async () => {
    if (requesting) return;
    setRequesting(true);
    try {
      const row = await requestTranslationAiReview(approvalId);
      setReview(row);
      setLoadError(false);
      if (row.status === "failed") toast({ title: "AI 분류를 완료하지 못했어요", description: "직접 검토하거나 다시 시도해 주세요.", variant: "destructive" });
    } catch (e) {
      toast({ title: "AI 1차 검수를 다시 실행하지 못했어요", description: e instanceof Error ? e.message : String(e), variant: "destructive" });
      setReloadNonce((n) => n + 1);
    } finally {
      setRequesting(false);
    }
  };

  const busy = loading || requesting;
  // 조회 오류는 다시 읽기만 한다. 결과가 정말 없거나 분류 실패인 경우에만 실행한다.
  const canClassify = !loadError && (!review || review.status === "failed");
  const currentMeta = review ? meta[review.status] : null;
  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1 self-start text-[11px] px-1.5 py-0.5 rounded border border-border text-muted-foreground hover:bg-muted"
        title="참고 검토 보기"
        aria-label="참고 검토 보기"
        data-testid="ai-review-reveal"
      >
        <Eye className="w-3 h-3" />
      </button>
    );
  }
  return (
    <section aria-label="AI 1차 검수 결과" className={cn("rounded-md border p-2.5 text-xs", currentMeta?.className ?? "border-border bg-muted/30")}>
      <div className="flex items-center gap-2 flex-wrap">
        {busy ? <Loader2 className="size-4 animate-spin text-muted-foreground" /> : review ? <StatusIcon status={review.status} /> : <HelpCircle className="size-4 text-muted-foreground" />}
        <span className="font-semibold">
          {requesting ? "AI 1차 검수 중…" : loading && !review ? "AI 1차 검수 결과를 기다리는 중…" : currentMeta?.label ?? "AI 1차 검수 결과 없음"}
        </span>
        {!busy && (loadError || !review || review.status === "failed") && (
          <Button type="button" size="sm" variant="outline" className="ml-auto h-7 px-2 text-[11px]" onClick={canClassify ? retry : () => setReloadNonce((n) => n + 1)}>
            <RefreshCw className="size-3 mr-1" />{canClassify ? review ? "다시 분류" : "AI 검수 실행" : "다시 불러오기"}
          </Button>
        )}
        <button
          type="button"
          onClick={() => setOpen(false)}
          className={cn("inline-flex items-center gap-1 text-[11px] px-1.5 py-0.5 rounded border border-border bg-background text-muted-foreground hover:bg-muted", busy || !(loadError || !review || review.status === "failed") ? "ml-auto" : "")}
          title="가리기"
          aria-label="가리기"
        >
          <EyeOff className="w-3 h-3" />
        </button>
      </div>
      {loadError && <p className="mt-1 text-destructive">결과를 불러오지 못했어요. 직접 검토는 계속할 수 있어요.</p>}
      {!loadError && review?.reason && <p className="mt-1.5 leading-relaxed text-foreground">{review.reason}</p>}
      {!loadError && !busy && !review && <p className="mt-1 text-muted-foreground">자동 분류 결과가 없어요. AI 검수를 실행하거나 직접 검토해 주세요.</p>}
      <p className="mt-1 text-[11px] text-muted-foreground">학생 제출본에 대한 참고 결과이며, 최종 승인은 선생님이 합니다.</p>
    </section>
  );
}
