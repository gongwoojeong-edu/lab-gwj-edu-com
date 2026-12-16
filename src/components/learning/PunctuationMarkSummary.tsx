import { useEffect, useMemo, useState } from "react";
import { describePunctuation, scanPunctuation, type PunctuationAnswer } from "@/lib/punctuationMarks";
import { fetchPunctuationMarks } from "@/lib/punctuationMarkStore";

/** 승인창: 학생이 분석 단계에서 고른 문장부호 성격을 한 줄로 보여 준다 (읽기 전용). */
export const PunctuationMarkSummary = ({ studentUserId, sentenceId, english }: { studentUserId: string; sentenceId: string; english: string }) => {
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
  if (!targets.length) return null;
  if (failed) return <div className="text-sm text-destructive">문장부호 성격을 불러오지 못했어요. 창을 다시 열어 주세요.</div>;
  if (!rows) return <div className="text-sm text-muted-foreground">문장부호 성격 확인 중…</div>;
  if (!rows.length) return <div className="text-sm text-muted-foreground">문장부호 성격: 학생이 고른 내용 없음</div>;
  return (
    <div className="text-sm">
      <span className="font-semibold">문장부호 성격</span>{" "}
      <span className="text-muted-foreground">{targets.map((t) => describePunctuation(t, rows)).join(" · ")}</span>
    </div>
  );
};
