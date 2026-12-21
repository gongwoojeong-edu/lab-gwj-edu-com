import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { VERB_PATTERNS, type VerbPattern } from "@/lib/verbPattern";
import { useState } from "react";

/** 주어 분석의 형식 선택은 원문 선택·드래그와 분리한다. */
export function SubjectPatternPicker({ subject, value, onChange, disabled = false }: {
  subject: string;
  value?: VerbPattern | null;
  onChange: (value: VerbPattern) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return <div className="absolute -top-12 left-1/2 -translate-x-1/2 z-20" onPointerDown={e => e.stopPropagation()} onClick={e => e.stopPropagation()}>
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild><Button variant="outline" size="sm" disabled={disabled} className="h-6 px-1.5 text-[10px] whitespace-nowrap bg-background" aria-label={`${subject} 주어 문장 형식 선택`}>
        {value ? `${value[0]}형식` : "몇 형식?"}
      </Button></PopoverTrigger>
      <PopoverContent className="w-auto p-2" align="center">
        <p className="text-xs mb-2">주어 문장 형식</p>
        <div className="flex gap-1">{VERB_PATTERNS.map(pattern => <Button key={pattern} size="sm" variant={value === pattern ? "default" : "outline"} aria-pressed={value === pattern} onClick={() => { onChange(pattern); setOpen(false); }}>{pattern[0]}형식</Button>)}</div>
      </PopoverContent>
    </Popover>
  </div>;
}