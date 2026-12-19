import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { fetchProcessCheckPage } from "@/lib/translationProcessChecks";
import { TranslationProcessCheckDialog } from "./TranslationProcessCheckDialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/hooks/use-toast";

export function TranslationProcessCheckInbox() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const value = Number(params.get("processPage") ?? 0);
  const page = Number.isSafeInteger(value) && value >= 0 ? value : 0;
  const query = useQuery({ queryKey: ["translation-process-check", "inbox", user?.id, page], queryFn: () => fetchProcessCheckPage(page), enabled: !!user, retry: false });
  useEffect(() => { if (query.isError) toast({ title: "해석 과정 확인함을 불러오지 못했습니다", description: "확인함 새로고침으로 다시 불러와 주세요.", variant: "destructive" }); }, [query.isError]);
  const move = (next: number) => setParams(previous => { const copy = new URLSearchParams(previous); copy.set("processPage", String(next)); return copy; });
  return <section className="space-y-3" aria-label="해석 과정 확인함">
    <div className="flex items-center justify-between gap-2"><p className="text-sm text-muted-foreground">승인 여부와 관계없이 보낸 요청과 학생 답변을 확인합니다.</p><Button size="sm" variant="outline" onClick={() => void query.refetch()}>확인함 새로고침</Button></div>
    {query.isPending ? <p role="status">요청을 불러오는 중…</p> : query.isError ? <p role="alert">확인함을 불러오지 못했습니다. 확인함 새로고침으로 다시 불러와 주세요.</p> : !query.data?.length ? <Card className="p-6 text-sm text-muted-foreground">해석 과정 확인 요청이 없습니다.</Card> : query.data.slice(0, 50).map(check => <Card key={check.id} className="space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2"><span className="font-semibold">{check.student_name}</span><span className="text-xs text-muted-foreground">{check.sentence_id}</span><Badge variant="outline">{check.answered_at ? "학생 응답 완료" : "학생 응답 대기"}</Badge></div>
        <TranslationProcessCheckDialog approvalId={check.approval_id} studentId={check.user_id} studentName={check.student_name} canSend={false} />
      </div>
      <p className="text-sm">{check.english}</p>
      {check.answers && <p className="text-sm text-muted-foreground">{check.answers.join(" / ")}</p>}
      <p className="text-xs text-muted-foreground">요청: {new Date(check.created_at).toLocaleString("ko-KR")}</p>
    </Card>)}
    <div className="flex items-center gap-2"><Button size="sm" variant="outline" disabled={page === 0 || query.isFetching} onClick={() => move(page - 1)}>이전 요청</Button><span className="text-sm">{page + 1}페이지</span><Button size="sm" variant="outline" disabled={!query.data || query.data.length <= 50 || query.isFetching} onClick={() => move(page + 1)}>다음 요청</Button></div>
  </section>;
}