import { useCallback, useEffect, useState } from "react";
import { Check, Inbox, Loader2, RefreshCw, Send, X } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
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
  const [target, setTarget] = useState<{ row: Row; decision: "approved" | "rejected" } | null>(null);
  const [reviewing, setReviewing] = useState(false);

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
      toast({ title: "분석 스킵 요청을 불러오지 못했어요", description: message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [onCount]);

  useEffect(() => { void load(); }, [load]);

  const review = async () => {
    if (!target) return;
    setReviewing(true);
    try {
      await reviewAnalysisSkipRequest(target.row.id, target.decision);
      toast({
        title: target.decision === "approved" ? "분석 스킵을 승인했어요" : "요청을 반려했어요",
        description: target.decision === "approved" ? "학생이 [승인 확인]을 선택하면 한글 해석으로 이동합니다." : "학생 화면에 반려 상태가 표시됩니다.",
      });
      // 처리한 요청은 바로 빼고 목록은 뒤에서 최신화한다 (실패하면 load 가 안내한다)
      const doneId = target.row.id;
      setRows((prev) => prev.filter((row) => row.id !== doneId));
      setTarget(null);
      void load(true);
    } catch (error) {
      toast({ title: "요청을 처리하지 못했어요", description: error instanceof Error ? error.message : String(error), variant: "destructive" });
    } finally {
      setReviewing(false);
    }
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
          <div className="font-semibold">대기 중인 분석 스킵 요청이 없어요</div>
          <div className="text-xs">학생이 구문 분석 화면에서 요청하면 이곳에 표시됩니다.</div>
        </Card>
      )}
      {rows.map((row) => (
        <Card key={row.id} className="p-4 space-y-3">
          <div className="flex items-center gap-2 flex-wrap text-sm">
            <Badge>{row.studentName} {row.studentNo && `(${row.studentNo})`}</Badge>
            <span className="font-mono text-xs">{row.sentence_id}</span>
            <span className="text-xs text-muted-foreground">{new Date(row.requested_at).toLocaleString("ko-KR")}</span>
          </div>
          <div className="rounded-md bg-muted/50 px-3 py-2 text-sm leading-snug">{row.english}</div>
          <div className="flex gap-2 justify-end">
            <Button size="sm" variant="outline" onClick={() => setTarget({ row, decision: "rejected" })}><X className="size-4" />반려</Button>
            <Button size="sm" onClick={() => setTarget({ row, decision: "approved" })}><Check className="size-4" />스킵 승인</Button>
          </div>
        </Card>
      ))}

      <AlertDialog open={!!target} onOpenChange={(open) => !open && !reviewing && setTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{target?.decision === "approved" ? "분석 스킵을 승인할까요?" : "요청을 반려할까요?"}</AlertDialogTitle>
            <AlertDialogDescription>
              {target?.decision === "approved"
                ? `${target.row.studentName} 학생은 이 문장에서 뼈대 분석 없이 한글 해석으로 이동합니다. 기존 해석·승인 기록은 바뀌지 않습니다.`
                : `${target?.row.studentName ?? "학생"} 화면에 반려 상태가 표시되며, 학생은 계속 분석하거나 다시 요청할 수 있습니다.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={reviewing}>취소</AlertDialogCancel>
            <AlertDialogAction disabled={reviewing} onClick={(event) => { event.preventDefault(); void review(); }}>
              {reviewing && <Loader2 className="size-4 animate-spin" />}{target?.decision === "approved" ? "스킵 승인" : "요청 반려"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};
