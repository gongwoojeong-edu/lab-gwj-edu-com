import { Button } from "@/components/ui/button";
import { RELEARNING_STEP_LABELS, type RelearningStep } from "@/lib/learningStepPolicy";

export function RelearningStartSelector({ value, onChange }: { value: RelearningStep; onChange: (step: RelearningStep) => void }) {
  return (
    <div className="space-y-2" role="group" aria-label="재학습 시작 위치">
      <div className="text-xs font-semibold text-muted-foreground">재학습 시작 위치</div>
      <div className="grid grid-cols-3 gap-2">
        {(Object.keys(RELEARNING_STEP_LABELS) as RelearningStep[]).map((step) => (
          <Button key={step} type="button" size="sm" variant={value === step ? "default" : "outline"} aria-pressed={value === step} onClick={() => onChange(step)}>
            {RELEARNING_STEP_LABELS[step]}
          </Button>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">학생은 지정한 단계부터 시작합니다. 기존 답안과 첨삭 기록은 유지됩니다.</p>
    </div>
  );
}