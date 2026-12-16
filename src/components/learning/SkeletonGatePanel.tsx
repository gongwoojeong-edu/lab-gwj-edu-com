import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { skeletonItemLabel, type SkeletonGateState, type SkeletonItem } from "@/lib/analysisSkeleton";

interface Props {
  state: SkeletonGateState | undefined;
  loading: boolean;
  error: boolean;
  words: string[];
  /** 선생님·원장 화면: 전체 뼈대와 다시 만들기 버튼 표시 */
  staffView: boolean;
  regenerating?: boolean;
  onRetry: () => void;
  onRegenerate?: () => void;
}

const Chips = ({ items, words, showClause }: { items: SkeletonItem[]; words: string[]; showClause: boolean }) => (
  <div className="flex flex-wrap gap-1.5">
    {items.map((item, i) => {
      const label = skeletonItemLabel(item, words);
      return (
        <span key={`${item.start}-${item.end}-${item.element}-${i}`} className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2 py-0.5 text-xs">
          <span className="font-bold text-primary">{label.element}</span>
          <span className="text-foreground">{label.text}</span>
          {showClause && <span className="text-muted-foreground">· {label.clause}</span>}
        </span>
      );
    })}
  </div>
);

/** AI 뼈대(SVOC) 정답 안내 — 학생에게는 3번 틀린 뒤에만 정답을 보여 준다. */
export const SkeletonGatePanel = ({ state, loading, error, words, staffView, regenerating, onRetry, onRegenerate }: Props) => {
  if (loading) {
    return <Card className="p-3 text-sm text-muted-foreground" data-testid="skeleton-gate">AI가 뼈대(S·V·O·C) 정답을 준비하는 중이에요…</Card>;
  }
  if (error) {
    return (
      <Card className="p-3 border-amber-500/50 bg-amber-50/50 dark:bg-amber-500/10 flex items-center justify-between gap-3 flex-wrap" data-testid="skeleton-gate">
        <span className="text-sm text-foreground">뼈대 정답을 불러오지 못했어요. 다시 불러온 뒤 진행해 주세요.</span>
        <Button size="sm" variant="outline" onClick={onRetry}>다시 불러오기</Button>
      </Card>
    );
  }
  if (!state) return null;
  if (!state.gate) {
    return staffView ? (
      <Card className="p-3 text-sm text-muted-foreground" data-testid="skeleton-gate">
        이 문장은 원문이 등록되지 않아 뼈대 확인을 하지 않습니다.
      </Card>
    ) : null;
  }
  if (staffView) {
    return (
      <Card className="p-3 space-y-2" data-testid="skeleton-gate">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="text-sm font-semibold text-foreground">
            AI 뼈대 정답 <span className="font-normal text-muted-foreground">
              {state.requiredTotal === 0
                ? "· 제목·구는 뼈대 의무 항목 없음"
                : `· 학생 의무 ${state.requiredTotal}곳 (주절 S·V·O·C, 종속절 V·O·C, to부정사 용법)`}
            </span>
          </div>
          {onRegenerate && (
            <Button size="sm" variant="outline" disabled={regenerating} onClick={onRegenerate}>
              {regenerating ? "다시 만드는 중…" : "AI 뼈대 다시 만들기"}
            </Button>
          )}
        </div>
        <Chips items={state.items ?? state.answers ?? []} words={words} showClause />
      </Card>
    );
  }
  if (state.requiredTotal === 0) {
    return (
      <Card className="p-3 text-sm text-foreground border-primary/30" data-testid="skeleton-gate">
        제목·구처럼 절이 아닌 문장은 뼈대 필수 항목이 없어요. 분석을 마치면 한글 해석으로 넘어갈 수 있어요.
      </Card>
    );
  }
  const left = Math.max(0, state.revealAfter - state.wrongCount);
  return (
    <Card className="p-3 space-y-2 border-primary/30" data-testid="skeleton-gate">
      <div className="text-sm text-foreground">
        뼈대 <b>{state.requiredTotal}곳</b>을 맞혀야 한글 해석으로 넘어갈 수 있어요.
        <span className="text-muted-foreground"> 주절은 S·V·O·C 모두, 종속절은 V·O·C, to부정사는 명사·형용사·부사 용법(어법테이블 5·6·7번)까지 골라야 해요.</span>
      </div>
      {state.answers ? (
        <div className="space-y-1">
          <div className="text-xs font-semibold text-foreground">정답을 보고 그대로 다시 골라 보세요.</div>
          <Chips items={state.answers} words={words} showClause={false} />
        </div>
      ) : state.wrongCount > 0 ? (
        <div className="text-xs text-muted-foreground">틀린 횟수 {state.wrongCount}번 · {left}번 더 틀리면 정답을 보여 줄게요.</div>
      ) : null}
    </Card>
  );
};
