import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { skeletonItemLabel, studentRangeLabel, type SkeletonGateState, type SkeletonItem } from "@/lib/analysisSkeleton";

const extraElementLabel = (raw: string): string => {
  const v = raw.trim().toUpperCase();
  return v === "V" ? "동사(V)" : v.endsWith("C") ? "보어(C)" : v.endsWith("O") ? "목적어(O)" : "주어(S)";
};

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

const itemKey = (item: SkeletonItem) => `${item.start}-${item.end}-${item.element}`;

const unmetReason = (item: SkeletonItem) => {
  if (item.element === "S") return item.pattern ? "주어·형식 선택이 없거나 달라요" : "주어 선택이 없거나 달라요";
  if (item.element === "V") return "동사 선택이 없거나 달라요";
  if (item.element === "O") return "목적어 선택이 없거나 달라요";
  if (item.element === "C") return "보어 선택이 없거나 달라요";
  if (item.element === "conjunction") return item.grammarId === "12-1" ? "관계사·격 선택이 없거나 달라요" : "접속사 선택이 없거나 달라요";
  if (item.element === "PP") return "전치사구 범위·용법이 없거나 달라요";
  return "준동사 번호·용법이 없거나 달라요";
};

const Chips = ({ items, words, showClause, unmet }: { items: SkeletonItem[]; words: string[]; showClause: boolean; unmet?: SkeletonItem[] | null }) => {
  const unmetKeys = new Set((unmet ?? []).map(itemKey));
  return (
  <div className="flex flex-wrap gap-1.5">
    {items.filter(item => !(item.clause === "verbal" && ["S", "V", "O", "C"].includes(item.element))).map((item, i) => {
      const label = skeletonItemLabel(item, words, items);
      const wrong = unmetKeys.has(itemKey(item));
      return (
        <span
          key={`${itemKey(item)}-${i}`}
          data-testid={wrong ? "skeleton-unmet" : undefined}
          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs ${wrong ? "border-destructive bg-destructive/10" : "border-border bg-background"}`}
        >
          {wrong && <span className="font-bold text-destructive">✗ 여기가 달라요</span>}
          <span className="font-bold text-primary">{label.element}</span>
          <span className="text-foreground">{label.text}</span>
          {showClause && <span className="text-muted-foreground">· {label.clause}</span>}
        </span>
      );
    })}
  </div>
  );
};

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
  if (state.skippedByTeacher) {
    return <Card className="p-3 text-sm text-foreground border-primary/30" data-testid="skeleton-gate">선생님이 분석 스킵을 승인했어요. 다시 채점하지 않고 한글 해석으로 넘어갈 수 있어요.</Card>;
  }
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
                : `· 학생 의무 ${state.requiredTotal}곳 (주절 S·V·O·C, 종속절 V·O·C, 접속사 필수, ${state.verbalRequired ? "준동사·전치사구 필수" : "준동사·전치사구 선택"})`}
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
  if (state.answers) {
    return (
      <Card className="p-3 space-y-2 border-destructive/30" data-testid="skeleton-gate">
        {state.unmet?.some((item, i) => item.element === "conjunction" && state.mine?.[i] === null) && (
          <div className="text-sm text-destructive">원문의 빨간 테두리와 ! 표시는 빠뜨린 접속사예요. 그 단어를 눌러 분석한 뒤 다시 확인해 주세요.</div>
        )}
        {state.unmet?.length ? state.unmet.map((item, i) => {
          const label = skeletonItemLabel(item, words, state.answers!);
          const mine = state.mine?.[i];
          return (
            <div key={`${itemKey(item)}-${i}`} className="rounded-md border border-destructive/40 p-2 text-sm" data-testid="skeleton-unmet">
              <div className="font-semibold text-destructive">✗ {label.text}</div>
              <div className="text-foreground"><span className="text-muted-foreground">정답</span> <b>{label.element}</b> <span className="text-muted-foreground">({label.clause}{item.element === "PP" ? " · 이 범위 전체" : ""})</span></div>
              {state.mine && (
                <div className="text-foreground"><span className="text-muted-foreground">내 선택</span>{" "}
                  {mine ? <><b>{studentRangeLabel(mine)}</b> <span className="text-muted-foreground">— {words.slice(mine.start, mine.end + 1).join(" ")}</span></> : <b>아직 고르지 않았어요</b>}
                </div>
              )}
              <div className="text-xs text-muted-foreground">{unmetReason(item)}</div>
            </div>
          );
        }) : state.unmet == null ? (
          <div className="text-sm text-foreground">다시 채점하면 고칠 부분만 보여 줄게요.</div>
        ) : !state.extra?.length ? (
          <div className="text-sm text-foreground">필수 뼈대는 맞았어요. 정답에 없는 표시를 확인해 주세요.</div>
        ) : null}
        {state.extra?.map((s, i) => (
          <div key={`extra-${s.ownerId}-${i}`} className="rounded-md border border-destructive/40 p-2 text-sm" data-testid="skeleton-extra">
            <div className="font-semibold text-destructive">✗ {words.slice(s.start, s.end + 1).join(" ")}</div>
            <div className="text-foreground"><span className="text-muted-foreground">내 선택</span> <b>{studentRangeLabel(s)}</b></div>
            <div className="text-xs text-muted-foreground">정답에 없는 {extraElementLabel(s.element)} 표시예요. 이 표시를 지우거나 다른 성분으로 바꿔 주세요.</div>
          </div>
        ))}
      </Card>
    );
  }
  return (
    <Card className="p-3 space-y-2 border-primary/30" data-testid="skeleton-gate">
      <div className="text-sm text-foreground">
        뼈대 <b>{state.requiredTotal}곳</b>과 동사 위 문장 형식(1~5형식)을 맞혀야 한글 해석으로 넘어갈 수 있어요.
        <span className="block text-muted-foreground">잘못 추가한 S·V·O·C도 고쳐야 해요. 준동사를 동사(V)로 표시하면 통과할 수 없어요.</span>
        <span className="text-muted-foreground"> 주절은 S·V·O·C 모두, 종속절은 V·O·C를 골라야 해요. 접속사는 어법테이블 11~13번 또는 기타 → 접속에서 맞게 골라야 해요. {state.verbalRequired ? "to부정사·동명사·분사는 형태와 용법(어법테이블 5~10번)까지, 전치사+명사구는 전체 범위와 형용사·부사 용법(14·15번)을 골라야 해요." : "to부정사·동명사·분사·전치사구는 선택해서 기록할 수 있지만 필수는 아니에요."}</span>
      </div>
      {state.wrongCount > 0 ? (
        <div className="text-xs text-muted-foreground">틀린 횟수 {state.wrongCount}번 · {left}번 더 틀리면 정답을 보여 줄게요.</div>
      ) : null}
    </Card>
  );
};
