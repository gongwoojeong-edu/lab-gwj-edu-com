import { CONJUNCTION_CHOICES } from "../../../supabase/functions/_shared/skeletonPolicy";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ensureSkeleton, saveSkeleton, sentenceWords, skeletonItemLabel, type SkeletonItem } from "@/lib/analysisSkeleton";
import { toast } from "@/hooks/use-toast";

export function SkeletonKeyEditor({ sentenceId, english, onSaved }: { sentenceId: string; english: string; onSaved?: () => Promise<unknown> | void }) {
  const [open, setOpen] = useState(false);
  return <><Button variant="outline" size="sm" onClick={() => setOpen(true)}>뼈대 정답 수정</Button>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-w-3xl max-h-[85dvh] overflow-y-auto">
      <DialogHeader><DialogTitle>뼈대 정답 수정</DialogTitle><DialogDescription>학생 채점에 쓰는 정답입니다. 학생이 제출한 분석과 해석은 바뀌지 않습니다.</DialogDescription></DialogHeader>
      {open && <Editor sentenceId={sentenceId} english={english} onSaved={onSaved} onClose={() => setOpen(false)} />}
    </DialogContent></Dialog></>;
}

function Editor({ sentenceId, english, onClose, onSaved }: { sentenceId: string; english: string; onClose: () => void; onSaved?: () => Promise<unknown> | void }) {
  const client = useQueryClient();
  const [draft, setDraft] = useState<SkeletonItem[] | null>(null);
  const query = useQuery({ queryKey: ["skeleton-key", sentenceId, english], queryFn: () => ensureSkeleton(sentenceId), staleTime: 0, retry: false });
  const items = draft ?? query.data?.items ?? [];
  const words = sentenceWords(english);
  const save = useMutation({ mutationFn: () => saveSkeleton(sentenceId, english, items), onSuccess: async () => {
    await client.invalidateQueries({ queryKey: ["skeleton-key", sentenceId] });
    await onSaved?.();
    toast({ title: "뼈대 정답을 저장했어요", description: "다음 뼈대 확인부터 수정한 정답으로 채점합니다." }); onClose();
  } });
  const update = (index: number, patch: Partial<SkeletonItem>) => setDraft(items.map((item, i) => i === index ? { ...item, ...patch } : item));
  const selectClass = "rounded border border-input bg-background text-sm p-1.5 min-w-0 w-full";
  return <div className="space-y-3">
    <p className="text-sm leading-relaxed">{english}</p>
    {query.isPending ? <p role="status">정답을 불러오는 중…</p> : query.isError ? <div role="alert">정답을 불러오지 못했어요. <Button variant="outline" onClick={() => query.refetch()}>다시 불러오기</Button></div> : <>
      {items.map((item, index) => <fieldset key={index} className="rounded border border-border p-3 space-y-2">
        <legend className="text-sm px-1">{index + 1}. {skeletonItemLabel(item, words, items).element} · {skeletonItemLabel(item, words, items).text}</legend>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          <label className="text-xs">성분<select className={selectClass} aria-label={`${index + 1}번 성분`} value={item.element} onChange={e => {
            const element = e.target.value as SkeletonItem["element"];
            update(index, { element, grammarId: element === "conjunction" ? "병렬" : undefined, pattern: element === "S" && item.clause === "main" ? item.pattern : undefined, usage: ["toV", "gerund", "participle", "PP"].includes(element) ? element === "gerund" ? "명사" : "형용사" : undefined, form: element === "participle" ? "V-ing" : undefined });
          }}>{["S", "V", "O", "C", "toV", "gerund", "participle", "PP", "conjunction"].map(v => <option key={v}>{v}</option>)}</select></label>
          <label className="text-xs">절<select className={selectClass} aria-label={`${index + 1}번 절`} value={item.clause} onChange={e => update(index, { clause: e.target.value as SkeletonItem["clause"], pattern: e.target.value === "main" && item.element === "S" ? item.pattern : undefined })}>{Object.entries({ main: "주절", sub: "종속절", verbal: "준동사", fragment: "제목·구" }).map(([v, label]) => <option value={v} key={v}>{label}</option>)}</select></label>
          {item.element === "S" && item.clause === "main" && <label className="text-xs">문장 형식<select className={selectClass} aria-label={`${index + 1}번 문장 형식`} value={item.pattern ?? ""} onChange={e => update(index, { pattern: e.target.value as SkeletonItem["pattern"] })}><option value="" disabled>형식 선택</option>{[1, 2, 3, 4, 5].map(n => <option key={n} value={`${n}V`}>{n}형식</option>)}</select></label>}
          {(["start", "end", "head"] as const).map(key => <label key={key} className="text-xs">{{ start: "시작 단어", end: "끝 단어", head: "중심 단어" }[key]}<select className={selectClass} aria-label={`${index + 1}번 ${{ start: "시작 단어", end: "끝 단어", head: "중심 단어" }[key]}`} value={item[key]} onChange={e => {
            const value = Number(e.target.value);
            update(index, { [key]: value, ...(key === "start" && item.head < value ? { head: value } : {}), ...(key === "end" && item.head > value ? { head: value } : {}) });
          }}>{words.map((word, i) => <option value={i} key={i}>{i + 1}. {word}</option>)}</select></label>)}
          {item.element === "conjunction" && <label className="text-xs">접속사 항목<select className={selectClass} aria-label={`${index + 1}번 접속사 항목`} value={item.grammarId ?? ""} onChange={e => update(index, { grammarId: e.target.value })}>{CONJUNCTION_CHOICES.map(v => <option key={v}>{v}</option>)}</select></label>}
          {item.usage && <label className="text-xs">용법<select className={selectClass} aria-label={`${index + 1}번 용법`} value={item.usage} onChange={e => update(index, { usage: e.target.value as SkeletonItem["usage"] })}>{(item.element === "gerund" ? ["명사"] : (item.element === "participle" || item.element === "PP") ? ["형용사", "부사"] : ["명사", "형용사", "부사"]).map(v => <option key={v}>{v}</option>)}</select></label>}
          {item.element === "participle" && <label className="text-xs">형태<select className={selectClass} aria-label={`${index + 1}번 형태`} value={item.form} onChange={e => update(index, { form: e.target.value as SkeletonItem["form"] })}><option>V-ing</option><option>p.p.</option></select></label>}
        </div>
        <Button variant="ghost" size="sm" onClick={() => setDraft(items.filter((_, i) => i !== index))}>이 정답 삭제</Button>
      </fieldset>)}
      <Button variant="outline" onClick={() => setDraft([...items, { element: "V", clause: "main", start: 0, end: 0, head: 0 }])}>정답 추가</Button>
    </>}
    {save.isError && <p role="alert" className="text-sm text-destructive">저장하지 못했어요. {save.error.message} 입력은 유지됩니다.</p>}
    <DialogFooter><Button variant="outline" onClick={onClose} disabled={save.isPending}>취소</Button><Button onClick={() => save.mutate()} disabled={query.isPending || query.isError || !items.length || save.isPending}>{save.isPending ? "저장 중…" : "정답 저장"}</Button></DialogFooter>
  </div>;
}