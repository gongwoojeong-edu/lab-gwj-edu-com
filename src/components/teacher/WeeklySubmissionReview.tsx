import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, ChevronDown, ChevronUp, RefreshCw, Loader2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { fetchAllPages, fetchInChunks } from "@/lib/paginatedQuery";
import { toast } from "@/hooks/use-toast";
import { koreanDate, submissionWeek, shiftSubmissionWeek, visibleWeeklyStudents, mergeWeeklySubmissions, summarizeWeeklySubmissions, type WeeklyStudent, type WeeklySubmission } from "@/lib/weeklySubmissions";

const statusLabel: Record<string, string> = { pending: "승인 대기", held: "보류", approved: "승인 완료" };
const formatTime = (value: string) => new Date(value).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });

export function WeeklySubmissionReview({ viewerId, isAdmin, onOpenPending }: {
  viewerId: string | null; isAdmin: boolean; onOpenPending: (studentNo: string) => void;
}) {
  const [date, setDate] = useState(koreanDate);
  const [query, setQuery] = useState("");
  const [students, setStudents] = useState<WeeklyStudent[]>([]);
  const [rows, setRows] = useState<WeeklySubmission[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const week = useMemo(() => submissionWeek(date), [date]);

  const load = useCallback(async (isActive: () => boolean) => {
    setLoading(true); setError(null); setRows([]); setStudents([]); setExpanded(null);
    try {
      if (!viewerId && !isAdmin) throw new Error("강사 정보를 확인하지 못했습니다. 다시 불러와 주세요.");
      const profiles = await fetchAllPages<WeeklyStudent>((from, to) => supabase.from("student_profiles")
        .select("user_id, display_name, student_no, teacher_id, learning_teacher_ids, orbit_enrollment_active")
        .order("user_id").range(from, to));
      const visible = visibleWeeklyStudents(profiles, viewerId, isAdmin);
      const ids = visible.map(s => s.user_id);
      const [attempts, approvals] = await Promise.all([
        fetchInChunks(ids, chunk => fetchAllPages((from, to) => supabase.from("sentence_attempt_logs")
          .select("id, user_id, sentence_id, attempt_no, attempt_source, assignment_id, completed_at, translation_text")
          .in("user_id", chunk).gte("completed_at", week.start).lt("completed_at", week.end)
          .order("completed_at").order("id").range(from, to))),
        fetchInChunks(ids, chunk => fetchAllPages((from, to) => supabase.from("sentence_approvals")
          .select("id, user_id, sentence_id, attempt_no, assignment_id, requested_at, status")
          .in("user_id", chunk).gte("requested_at", week.start).lt("requested_at", week.end)
          .order("requested_at").order("id").range(from, to))),
      ]);
      if (!isActive()) return;
      setStudents(visible);
      setRows(mergeWeeklySubmissions(
        attempts.map(r => ({ ...r, submitted_at: r.completed_at })),
        approvals.map(r => ({ ...r, submitted_at: r.requested_at })),
      ));
    } catch (e) {
      if (!isActive()) return;
      const message = e instanceof Error ? e.message : (e as { message?: string })?.message ?? "잠시 후 다시 시도해 주세요.";
      setError(message);
      toast({ title: "주간 제출 기록을 불러오지 못했어요", description: message, variant: "destructive" });
    } finally { if (isActive()) setLoading(false); }
  }, [viewerId, isAdmin, week.start, week.end]);
  useEffect(() => { let active = true; void load(() => active); return () => { active = false; }; }, [load, reload]);
  const studentMap = useMemo(() => new Map(students.map(s => [s.user_id, s])), [students]);
  const summaries = useMemo(() => summarizeWeeklySubmissions(rows), [rows]);
  const filtered = summaries.filter(s => {
    const student = studentMap.get(s.userId);
    return `${student?.display_name ?? ""} ${student?.student_no ?? ""}`.toLowerCase().includes(query.trim().toLowerCase());
  });
  const total = summaries.reduce((sum, s) => sum + s.total, 0);

  return <section className="space-y-4" aria-label="주간 제출 요약">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="icon" variant="outline" aria-label="이전 주" title="이전 주" onClick={() => setDate(shiftSubmissionWeek(date, -1))}><ChevronLeft className="h-4 w-4" /></Button>
        <h2 className="text-base font-semibold">{week.startDate} ~ {week.endDate}</h2>
        <Button size="icon" variant="outline" aria-label="다음 주" title="다음 주" disabled={week.startDate >= submissionWeek(koreanDate()).startDate} onClick={() => setDate(shiftSubmissionWeek(date, 1))}><ChevronRight className="h-4 w-4" /></Button>
        <Button size="sm" variant="ghost" onClick={() => setDate(koreanDate())}>이번 주</Button>
      </div>
      <Button size="sm" variant="outline" disabled={loading} onClick={() => setReload(v => v + 1)}><RefreshCw className={`mr-1 h-4 w-4 ${loading ? "animate-spin" : ""}`} />새로고침</Button>
    </div>
    <div className="flex flex-wrap items-end justify-between gap-3 border-y py-3">
      <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
        <div><span className="text-muted-foreground">제출 학생 </span><strong>{summaries.length}명</strong></div>
        <div><span className="text-muted-foreground">학습·해석 제출 </span><strong>{total}건</strong></div>
        <div><span className="text-muted-foreground">새 학습 </span><strong>{summaries.reduce((sum, s) => sum + s.fresh, 0)}문장</strong></div>
        <div><span className="text-muted-foreground">재학습 </span><strong>{summaries.reduce((sum, s) => sum + s.relearn, 0)}문장</strong></div>
      </div>
      <span className="text-xs text-muted-foreground">한국 시간 · 월~일 · 문장 수는 학생별 중복 제외</span>
    </div>
    <div className="relative max-w-xs"><Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" /><Input className="pl-9" aria-label="주간 제출 학생 검색" placeholder="학생 이름 · 학번" value={query} onChange={e => setQuery(e.target.value)} /></div>
    {error ? <div role="alert" className="space-y-2 border border-destructive/40 p-4 text-sm text-destructive"><p>{error}</p><Button variant="outline" size="sm" onClick={() => setReload(v => v + 1)}>다시 불러오기</Button></div>
      : loading ? <div role="status" className="flex items-center justify-center gap-2 py-12 text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin" />제출 기록을 불러오는 중...</div>
      : filtered.length === 0 ? <p className="py-10 text-center text-sm text-muted-foreground">{query ? "검색한 학생의 제출 기록이 없습니다." : "이 주의 제출 기록이 없습니다."}</p>
      : <div className="space-y-2">{filtered.map(s => {
        const student = studentMap.get(s.userId);
        const open = expanded === s.userId;
        return <div key={s.userId} className="rounded-md border bg-card">
          <div className="flex flex-wrap items-center justify-between gap-3 p-3">
            <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><strong className="text-sm">{student?.display_name ?? student?.student_no}</strong><span className="text-xs text-muted-foreground">{student?.student_no}</span><Badge variant="secondary">{s.total}건</Badge></div><p className="mt-1 text-xs text-muted-foreground">{s.activeDays}일 학습 · 마지막 제출 {formatTime(s.lastSubmittedAt)}</p></div>
            <div className="flex flex-wrap items-center gap-3 text-xs"><span>새 학습 <b>{s.fresh}</b> · 재학습 <b>{s.relearn}</b></span><span className="text-muted-foreground">현재 대기 {s.pending} · 보류 {s.held} · 승인 {s.approved}</span><Button variant="ghost" size="sm" aria-expanded={open} onClick={() => setExpanded(open ? null : s.userId)}>{open ? <ChevronUp className="mr-1 h-4 w-4" /> : <ChevronDown className="mr-1 h-4 w-4" />}제출 내역</Button></div>
          </div>
          {open && <div className="space-y-3 border-t p-3">
            {s.pending > 0 && <Button variant="outline" size="sm" onClick={() => onOpenPending(student?.student_no ?? "")}>승인 대기 보기</Button>}
            {s.submissions.map((r, index) => <div key={index} className="border-b pb-3 last:border-0 last:pb-0"><div className="flex flex-wrap items-center gap-2 text-xs"><span className="font-mono">{r.sentence_id}</span><span>{r.attempt_no}회차</span><span className="text-muted-foreground">{formatTime(r.submitted_at)}</span><Badge variant="outline">{statusLabel[r.status ?? ""] ?? "학습 제출"}</Badge></div>{r.translation_text && <p className="mt-2 whitespace-pre-wrap break-words text-sm">{r.translation_text}</p>}</div>)}
          </div>}
        </div>;
      })}</div>}
  </section>;
}
