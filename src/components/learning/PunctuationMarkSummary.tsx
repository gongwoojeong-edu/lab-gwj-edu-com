import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { describePunctuation, scanPunctuation, type PunctuationAnswer } from "@/lib/punctuationMarks";
import { fetchPunctuationMarks, requestPunctuationAiReview } from "@/lib/punctuationMarkStore";
import { wrongPunctuationCharIndices } from "@/lib/workbookEmphasisMeta";
import { Button } from "@/components/ui/button";

/** 승인창: 학생이 고른 문장부호 성격과 틀린 항목의 정답을 보여 준다. 원장 정답 우선, 없는 항목만 AI. */
export const PunctuationMarkSummary = ({ studentUserId, sentenceId, english, approvalId }: { studentUserId: string; sentenceId: string; english: string; approvalId?: string }) => {
  const [rows, setRows] = useState<PunctuationAnswer[] | null>(null);
  const [failed, setFailed] = useState(false);
  const targets = useMemo(() => scanPunctuation(english), [english]);
  useEffect(() => {
    let alive = true;
    setRows(null);
    setFailed(false);
    if (!targets.length) {
      setRows([]);
      return;
    }
    fetchPunctuationMarks(studentUserId, sentenceId)
      .then((r) => { if (alive) setRows(r); })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [studentUserId, sentenceId, targets]);
  const answersKey = JSON.stringify(rows ?? []);
  const review = useQuery({
    queryKey: ["punctuation-ai-review", approvalId, studentUserId, sentenceId, english, answersKey],
    enabled: !!approvalId && targets.length > 0 && !!rows?.length,
    retry: false,
    queryFn: () => requestPunctuationAiReview(approvalId!),
  });
  const items = review.data?.items ?? [];
  const wrongChars = useMemo(() => new Set(wrongPunctuationCharIndices(english, rows ?? [], [], items)), [english, rows, items]);
  if (!targets.length) return null;
  if (failed) return <div className="text-sm text-destructive">문장부호 성격을 불러오지 못했어요. 창을 다시 열어 주세요.</div>;
  if (!rows) return <div className="text-sm text-muted-foreground">문장부호 성격 확인 중…</div>;
  if (!rows.length) return <div className="text-sm text-muted-foreground">문장부호 성격: 학생이 고른 내용 없음</div>;
  return (
    <div className="text-sm space-y-1">
      <div>
        <span className="font-semibold">문장부호 성격</span>{" "}
        <span className="text-muted-foreground">
          {targets.map((t) => {
            const judgment = items.find(i => i.mark_index === t.markIndex);
            const wrong = wrongChars.has(t.charIndex);
            return <span key={t.markIndex} className={wrong ? "text-destructive" : undefined}>
              {describePunctuation(t, rows)}
              {wrong && judgment?.correct_kind && <span> · 틀림 · 정답: {judgment.correct_kind}</span>}
              {!wrong && judgment?.verdict === "uncertain" && <span> · 판단 불가</span>}
              {t.markIndex < targets.length - 1 ? " · " : ""}
            </span>;
          })}
        </span>
      </div>
      {approvalId && review.isPending && <div className="text-[11px] text-muted-foreground">문장부호 정답 확인 중…</div>}
      {review.isError && <div role="alert" className="text-[11px] text-destructive">문장부호 정답 판정을 불러오지 못했어요.<Button type="button" variant="link" size="sm" className="h-auto p-0 ml-1 text-[11px]" onClick={() => void review.refetch()}>다시 판정</Button></div>}
    </div>
  );
};
