import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { grammarEntry, inferGrammarId, makeGrammarChoice, type FlatGrammarProgress, type GrammarChoice } from '@/lib/grammarTable';
import { GrammarTablePanel } from './GrammarTablePanel';

interface Props {
  progress: FlatGrammarProgress;
  onCommit: (choice: GrammarChoice) => void;
  onVerbSelect: () => void;
  verbPanel: ReactNode;
}
const ROWS = [
  { label: '역할 · 품사', groups: [['1'], ['2', '3'], ['4']] },
  { label: '동사\n준동사', groups: [['5'], ['6'], ['7']] },
  { label: 'V-ing / p.p.', groups: [['8'], ['9'], ['10']] },
  { label: 'S + V\n절', groups: [['11-1', '11-2', '11-3', '11-4', '11-5'], ['12-1', '12-2'], ['13-1', '13-2', '13-3', '13-4', '13-5', '13-6']] },
  { label: '전치사 + N\n구', groups: [[], ['14'], ['15']] },
];
const NOTES: Record<string, string> = {
  '1': '주어 · 목적어 · 보어 / ~것', '2': '명사 수식 / ~한', '3': '보어 / ~한', '4': '독자적 해석',
  '5': '~하는 것 · 의문사 + to V', '6': '~하는 · ~할', '7': '목적 · 원인 · 판단 · 결과',
  '8': '~하는 것 · ~하기', '9': '~하는 / ~된', '10': '~하면서 / ~된 상태에서',
  '14': '~하는 · ~에 있는', '15': '독자적 해석',
};
export function GrammarChart({ progress, onCommit, onVerbSelect, verbPanel }: Props) {
  const [selected, setSelected] = useState<string | undefined>(() => progress.pos === '동사' ? 'verb' : inferGrammarId(progress));
  const entry = selected ? grammarEntry(selected) : undefined;
  const select = (id: string) => {
    setSelected(id);
    const choice = makeGrammarChoice(id);
    if (choice) onCommit(choice);
  };
  const matches = selected === inferGrammarId(progress);
  return <div className="space-y-3 font-kr">
    <h3 className="text-lg font-bold text-foreground">어법테이블</h3>
    <div className="grid grid-cols-[repeat(3,minmax(0,1fr))_minmax(56px,0.65fr)] sm:grid-cols-[64px_repeat(3,minmax(0,1fr))_80px] border border-primary/40 rounded-md overflow-hidden bg-background">
      <div className="hidden sm:flex items-center justify-center bg-primary/5 p-2 text-[10px] text-muted-foreground">역할 / 품사 / 해석</div>
      {['명사', '형용사', '부사', '동사'].map(label => <div key={label} className="bg-primary/5 text-primary text-center font-bold text-sm sm:text-base p-2 border-l border-border">{label}</div>)}
      {ROWS.map((row, rowIndex) => <div key={row.label} className="contents">
        <div className="hidden sm:flex items-center justify-center whitespace-pre-line text-center text-xs font-bold text-primary bg-primary/5 border-t border-border p-2">{row.label}</div>
        {row.groups.map((ids, column) => <div key={column} className="min-w-0 border-t border-l border-border p-1 sm:p-2 space-y-1">
          {ids.map(id => {
            const item = grammarEntry(id);
            if (!item) return null;
            return <Button key={id} variant="ghost" aria-label={`${id} ${item.label}`} aria-pressed={selected === id} className={cn('w-full h-auto min-h-9 px-1 sm:px-2 py-2 flex-col items-start gap-1 whitespace-normal text-left rounded-sm', selected === id && 'bg-primary/10 ring-1 ring-inset ring-primary')} onClick={() => select(id)}>
              <span className="flex flex-wrap items-baseline gap-x-1 text-[11px] sm:text-sm font-bold"><span className="text-destructive">{id}</span><span>{item.label}</span></span>
              {NOTES[id] && <span className="text-[10px] sm:text-xs text-muted-foreground font-normal leading-relaxed">{NOTES[id]}</span>}
            </Button>;
          })}
        </div>)}
        {rowIndex === 0 && <div className="row-span-5 border-t border-l border-border p-1 sm:p-2 flex flex-col">
          <Button variant="ghost" aria-label="동사 선택" aria-pressed={selected === 'verb'} className={cn('w-full flex-1 h-auto whitespace-normal px-1 flex-col gap-3 rounded-sm text-primary', selected === 'verb' && 'bg-primary/10 ring-1 ring-inset ring-primary')} onClick={() => { setSelected('verb'); onVerbSelect(); }}>
            <span className="text-3xl" aria-hidden="true">↓</span><span className="text-base font-bold">수<br />시제<br />태</span><span className="text-[10px] font-normal leading-relaxed">단수 · 복수<br />현재 · 과거 · 미래<br />능동 · 수동</span>
          </Button>
        </div>}
      </div>)}
    </div>
    {entry && <div className="border-t border-border pt-3">
      <GrammarTablePanel key={entry.id} pos={entry.pos} initialId={entry.id} progress={matches ? progress : { pos: entry.pos }} onCommit={onCommit} />
    </div>}
    {selected === 'verb' && <div className="border-t border-border pt-3">{verbPanel}</div>}
  </div>;
}