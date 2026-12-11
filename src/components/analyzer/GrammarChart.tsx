import { useEffect, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { grammarEntry, grammarSummary, inferGrammarId, makeGrammarChoice, type FlatGrammarProgress, type GrammarChoice } from '@/lib/grammarTable';
import { GrammarTablePanel, MainElementStep } from './GrammarTablePanel';

interface Props {
  progress: FlatGrammarProgress;
  allowNoElement?: boolean;
  onCommit: (choice: GrammarChoice) => void;
  onVerbSelect: () => void;
  verbPanel: ReactNode;
  /** Referent / modifier pickers, shown above the confirm bar. */
  extra?: ReactNode;
  /** Collapses the chart; choices are already saved by onCommit. */
  onConfirm?: () => void;
}
const ROWS = [
  { label: '단어', groups: [['1'], ['2', '3'], ['4']] },
  { label: 'to V', groups: [['5'], ['6'], ['7']] },
  { label: 'V-ing·p.p.', groups: [['8'], ['9'], ['10']] },
  { label: '절 (S+V)', groups: [['11-1', '11-2', '11-3', '11-4', '11-5'], ['12-1', '12-2'], ['13-1', '13-2', '13-3', '13-4', '13-5', '13-6']] },
  { label: '구 (전+N)', groups: [[], ['14'], ['15']] },
];
/** Meaning hints, shown as a tooltip so the chart stays one line per row. */
const NOTES: Record<string, string> = {
  '1': '주어 · 목적어 · 보어 / ~것', '2': '명사 수식 / ~한', '3': '보어 / ~한', '4': '독자적 해석',
  '5': '~하는 것 · 의문사 + to V', '6': '~하는 · ~할', '7': '목적 · 원인 · 판단 · 결과',
  '8': '~하는 것 · ~하기', '9': '~하는 / ~된', '10': '~하면서 / ~된 상태에서',
  '14': '~하는 · ~에 있는', '15': '독자적 해석',
};
/** Shorter on-chart names where the row already says "절"; the accessible name keeps the full label. */
const SHORT: Record<string, string> = { '11-5': '~ever', '13-1': '시간', '13-2': '이유', '13-3': '결과', '13-4': '양보', '13-5': '조건', '13-6': '목적' };
const CHIP = 'min-h-7 sm:min-h-0 h-auto sm:h-[22px] max-w-full rounded-full px-[5px] py-0.5 sm:py-0 gap-0.5 whitespace-normal text-[11px] sm:text-xs leading-tight font-medium';
export function GrammarChart({ progress, onCommit, onVerbSelect, verbPanel, extra, onConfirm, allowNoElement = false }: Props) {
  const [selected, setSelected] = useState<string | undefined>(() => progress.pos === '동사' ? 'verb' : inferGrammarId(progress));
  // A saved answer can arrive after the chart opened; show it unless the learner already picked a cell.
  const saved = progress.pos === '동사' ? 'verb' : inferGrammarId(progress);
  useEffect(() => { setSelected(current => current ?? saved); }, [saved]);
  const entry = selected ? grammarEntry(selected) : undefined;
  const select = (id: string) => {
    setSelected(id);
    const choice = makeGrammarChoice(id);
    if (choice) onCommit(choice);
  };
  const matches = selected === inferGrammarId(progress);
  const summary = selected === 'verb' ? (progress.pos === '동사' ? grammarSummary(progress) : undefined) : matches ? grammarSummary(progress) : undefined;
  return <div className="max-w-3xl space-y-1">
    <div role="group" aria-label="1) 어법테이블 선택" className="grid grid-cols-[repeat(3,minmax(0,1fr))] sm:grid-cols-[56px_minmax(0,1.25fr)_minmax(0,0.85fr)_minmax(0,1.1fr)_40px] border border-border rounded-lg overflow-hidden bg-card text-xs">
      <div className="hidden sm:flex items-center justify-center bg-secondary/60 text-[10px] font-semibold text-muted-foreground">1) 어법</div>
      {['명사', '형용사', '부사', '동사'].map(label => <div key={label} className={cn("bg-secondary/60 text-center text-[11px] font-semibold text-foreground py-px border-l border-border", label === "동사" && "hidden sm:block")}>{label}</div>)}
      {ROWS.map((row, rowIndex) => <div key={row.label} className="contents">
        <div className="hidden sm:flex items-center justify-center text-center text-[10px] leading-tight font-semibold text-muted-foreground bg-secondary/60 border-t border-border px-0.5">{row.label}</div>
        {row.groups.map((ids, column) => <div key={column} className="min-w-0 border-t border-l border-border p-0.5 flex flex-wrap content-start gap-0.5">
          {ids.map(id => {
            const item = grammarEntry(id);
            if (!item) return null;
            const on = selected === id;
            return <Button key={id} variant="outline" title={NOTES[id]} aria-label={`${id} ${item.label}`} aria-pressed={on} className={cn(CHIP, on && 'border-primary bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground')} onClick={() => select(id)}>
              <span className={cn('text-[10px] tabular-nums', on ? 'text-primary-foreground/80' : 'text-primary')}>{id}</span><span className="min-w-0 break-words">{SHORT[id] ?? item.label}</span>
            </Button>;
          })}
        </div>)}
        {rowIndex === 0 && <div className="col-span-3 sm:col-span-1 sm:row-span-5 border-t border-l border-border p-0.5 flex flex-col">
          <Button variant="outline" aria-label="동사 선택" aria-pressed={selected === 'verb'} className={cn('w-full flex-1 h-auto min-h-0 whitespace-normal rounded-md px-0.5 text-xs font-medium leading-tight', selected === 'verb' && 'border-primary bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground')} onClick={() => { setSelected('verb'); onVerbSelect(); }}>
            <span className="sm:hidden">동사 · 수 · 시제 · 태</span><span className="hidden sm:inline">수<br />시제<br />태</span>
          </Button>
        </div>}
      </div>)}
    </div>
    {selected === 'verb' && <div className="min-w-0 space-y-1"><p className="text-xs font-bold text-foreground">동사 분석</p>{verbPanel}</div>}
    {extra}
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <div className="min-w-0 w-full basis-full">
        {entry ? <GrammarTablePanel allowNoElement={allowNoElement} key={entry.id} chart pos={entry.pos} initialId={entry.id} progress={matches ? progress : { pos: entry.pos }} onCommit={onCommit} />
          : selected === 'verb' ? <MainElementStep allowNoElement={allowNoElement} options={[]} active="V" />
          : <MainElementStep allowNoElement={allowNoElement} options={[]} hint="먼저 위 표에서 칸을 고르세요." />}
      </div>
      {onConfirm && <div className="w-full sm:w-auto ml-auto flex items-center justify-between gap-2 border-t sm:border-t-0 border-border pt-1.5 sm:pt-0">
        <p className={cn('min-w-0 break-words text-xs', summary ? 'font-bold text-primary' : 'text-muted-foreground')} role="status">{summary ? `✓ 선택됨: ${summary}` : selected ? '아직 선택이 끝나지 않았습니다.' : '아직 고른 것이 없습니다.'}</p>
        <Button size="sm" className="h-8 sm:h-7 shrink-0 px-4" disabled={!summary} onClick={onConfirm}>확인</Button>
      </div>}
    </div>
  </div>;
}
