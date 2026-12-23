import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { VERB_PATTERNS, type VerbPattern } from "@/lib/verbPattern";
import { useState } from "react";
import { ChevronDown, Hand } from "lucide-react";

const PATTERN_STRUCTURES: Record<VerbPattern, string> = {
  "1V": "S + V",
  "2V": "S + V + S.C",
  "3V": "S + V + O",
  "4V": "S + V + 간접 O + 직접 O",
  "5V": "S + V + O + O.C",
};

/** 주어 분석의 형식 선택은 원문 선택·드래그와 분리한다. */
export function SubjectPatternPicker({ subject, value, onChange, disabled = false }: {
  subject: string;
  value?: VerbPattern | null;
  onChange: (value: VerbPattern) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const compactLabel = value ? value.toLowerCase() : null;
  return <div className={value ? "absolute -top-10 left-0 z-20" : "absolute -top-12 left-0 z-20"} onPointerDown={e => e.stopPropagation()} onClick={e => e.stopPropagation()}>
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild><Button variant="outline" size="sm" disabled={disabled} className={value ? "h-5 px-1.5 text-[11px] font-bold leading-none whitespace-nowrap border border-primary/60 text-primary bg-background shadow-sm hover:bg-primary/10" : "h-8 gap-1 px-2 text-xs font-bold whitespace-nowrap border-2 border-primary/60 text-primary bg-background shadow-sm hover:bg-primary/10"} aria-label={`${subject} 주어 문장 형식 선택`} title={value ? `${value[0]}형식 (눌러서 변경)` : "문장 형식 고르기"}>
        {!value && <Hand className="h-3.5 w-3.5" aria-hidden="true" />}
        {compactLabel ?? "문장 형식 고르기"}
        {!value && <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />}
      </Button></PopoverTrigger>
      <PopoverContent className="w-72 max-w-[calc(100vw-2rem)] p-3" align="start" sideOffset={6}>
        <p className="text-sm font-bold mb-1">주어 문장 형식</p>
        <p className="text-xs text-muted-foreground mb-3">문장 구조에 맞는 형식을 골라 주세요.</p>
        <div className="flex flex-col gap-2">{VERB_PATTERNS.map(pattern => <Button key={pattern} size="sm" className="min-h-11 h-auto justify-start gap-3 px-3 py-2 text-xs" variant={value === pattern ? "default" : "outline"} aria-label={`${pattern[0]}형식`} aria-pressed={value === pattern} onClick={() => { onChange(pattern); setOpen(false); }}><span className="font-bold shrink-0">{pattern.toLowerCase()} ({pattern[0]}형식)</span><span>{PATTERN_STRUCTURES[pattern]}</span></Button>)}</div>
        <p className="mt-3 text-xs text-muted-foreground">선택 후 ‘분석 확인’에서 정답 여부를 확인해요.</p>
      </PopoverContent>
    </Popover>
  </div>;
}