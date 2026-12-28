import { useCallback, useEffect, useState } from "react";
import { Inbox, Loader2, RefreshCw } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { AnalysisSkipReviewDialog } from "@/components/teacher/AnalysisSkipReviewDialog";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { fetchAllPages, fetchInChunks } from "@/lib/paginatedQuery";
import {
  fetchPendingAnalysisSkipRequests,
  reviewAnalysisSkipRequest,
  type AnalysisSkipRequest,
} from "@/lib/analysisSkipRequests";

interface Row extends AnalysisSkipRequest {
  studentName?: string;
  studentNo?: string;
  english?: string;
}

export const AnalysisSkipRequestInbox = ({ onCount }: { onCount: (count: number) => void }) => {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setLoadError(null);
    try {
      const requests = await fetchPendingAnalysisSkipRequests();
      onCount(requests.length);
      const userIds = [...new Set(requests.map((row) => row.user_id))];
      const sentenceIds = [...new Set(requests.map((row) => row.sentence_id))];
      const [profiles, passages] = await Promise.all([
        fetchInChunks(userIds, (ids) => fetchAllPages((from, to) => supabase
          .from("student_profiles").select("user_id, display_name, student_no")
          .in("user_id", ids).order("user_id").range(from, to))),
        fetchInChunks(sentenceIds, (ids) => fetchAllPages((from, to) => supabase
          .from("textbook_passages").select("code, english")
          .in("code", ids).order("id").range(from, to))),
      ]);
      const profileMap = new Map((profiles as { user_id: string; display_name: string | null; student_no: string }[])
        .map((profile) => [profile.user_id, profile]));
      const passageMap = new Map((passages as { code: string; english: string }[]).map((passage) => [passage.code, passage.english]));
      setRows(requests.map((row) => ({
        ...row,
        studentName: profileMap.get(row.user_id)?.display_name ?? "학생",
        studentNo: profileMap.get(row.user_id)?.student_no ?? "",
        english: passageMap.get(row.sentence_id) ?? "원문을 찾을 수 없습니다.",
      })));
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setLoadError(message);
      toast({ title: "분석 요청을 불러오지 못했어요", description: message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [onCount]);

  useEffect(() => { void load(); }, [load]);

  const review = async (row: Row, decision: "approved" | "rejected", note?: string) => {
    await reviewAnalysisSkipRequest(row.id, decision, ...(note !== undefined ? [note] : []));
    toast({
      title: decision === "approved" ? (row.request_kind === "review" ? "분석 검토를 승인했어요" : "분석 스킵을 승인했어요") : "요청을 반려했어요",
      description: decision === "approved" ? (row.request_kind === "review" ? "학생이 답변을 확인하고 한글 해석으로 이동합니다." : "학생이 [승인 확인]을 선택하면 한글 해석으로 이동합니다.") : "학생 화면에 반려 상태가 표시됩니다.",
    });
    setRows((prev) => prev.filter((item) => item.id !== row.id));
    void load(true);
  };

  if (loading && rows.length === 0) return <Card className="p-8 text-center text-muted-foreground"><Loader2 className="inline size-4 animate-spin" /> 불러오는 중…</Card>;

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <Button variant="outline" size="sm" disabled={loading} onClick={() => void load()}><RefreshCw className={loading ? "size-4 animate-spin" : "size-4"} />새로고침</Button>
      </div>
      {loadError && (
        <Card role="alert" className="p-4 border-destructive/40 text-sm text-destructive">
          요청 목록을 모두 불러오지 못했어요. {loadError}
          <Button variant="outline" size="sm" className="ml-2" onClick={() => void load()}>다시 불러오기</Button>
        </Card>
      )}
      {!loading && rows.length === 0 && !loadError && (
        <Card className="p-10 text-center text-muted-foreground flex flex-col items-center gap-2">
          <Inbox className="size-8" />
          <div className="font-semibold">대기 중인 분석 요청이 없어요</div>
          <div className="text-xs">학생이 구문 분석 화면에서 요청하면 이곳에 표시됩니다.</div>
        </Card>
      )}
      {rows.map((row) => (
        <Card key={row.id} className="p-4 space-y-3">
          <div className="flex items-center gap-2 flex-wrap text-sm">
            <Badge>{row.request_kind === "review" ? "분석검토" : "분석스킵"}</Badge>
            <Badge>{row.studentName} {row.studentNo && `(${row.studentNo})`}</Badge>
            <span className="font-mono text-xs">{row.sentence_id}</span>
            <span className="text-xs text-muted-foreground">{new Date(row.requested_at).toLocaleString("ko-KR")}</span>
          </div>
          <div className="rounded-md bg-muted/50 px-3 py-2 text-sm leading-snug">{row.english}</div>
          {row.student_note && <p className="text-sm">{row.student_note}</p>}
          <div className="flex gap-2 justify-end">
            <AnalysisSkipReviewDialog request={row} studentName={row.studentName ?? "학생"} onReview={(decision, note) => review(row, decision, note)} />
          </div>
        </Card>
      ))}


    </div>
  );
};
