import { useState, type ReactNode } from 'react';
import { ArrowLeft, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { grammarEntries, grammarEntry, grammarVariants, grammarElementOptions, inferGrammarId, inferGrammarVariant, makeGrammarChoice, type FlatGrammarProgress, type GrammarChoice, type GrammarPos, type MainElement } from '@/lib/grammarTable';

interface Props {
  pos: GrammarPos;
  initialId?: string;
  /** Rendered under the clickable chart: no back button, explicit step-2 element row. */
  chart?: boolean;
  progress: FlatGrammarProgress;
  onCommit: (choice: GrammarChoice) => void;
}
const ELEMENT_NAME = { S: '주어', V: '동사', O: '목적어', C: '보어' } as const;
/** Step 2: the S·V·O·C skeleton row, always visible so learners see the step even when it is automatic. */
export function MainElementStep({ options, active, hint, onPick, children }: { options: MainElement[]; active?: string | null; hint?: string; onPick?: (el: 'S' | 'O' | 'C') => void; children?: ReactNode }) {
  return <div className="space-y-1.5">
    <p className="text-sm font-bold text-foreground">2) 문장성분 선택 <span className="text-xs font-normal text-muted-foreground">뼈대 S · V · O · C</span></p>
    <div className="flex flex-wrap items-center gap-1.5">
      {(['S', 'V', 'O', 'C'] as const).map(el => <Button key={el} variant="outline" size="sm" disabled={!options.includes(el) && active !== el} aria-pressed={active === el} className={cn('h-8 px-3', active === el && 'border-primary bg-primary/10 text-primary disabled:opacity-100')} onClick={() => { if (el !== 'V' && options.includes(el)) onPick?.(el); }}>{el} {ELEMENT_NAME[el]}</Button>)}
      {children}
    </div>
    {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
  </div>;
}
export function GrammarTablePanel({ pos, initialId, chart, progress, onCommit }: Props) {
  const [id, setId] = useState<string | undefined>(() => initialId ?? inferGrammarId(progress));
  const [variant, setVariant] = useState<string | undefined>(() => inferGrammarVariant(progress));
  const entry = id ? grammarEntry(id) : undefined;
  const variants = id ? grammarVariants(id) : [];
  const commit = (nextId: string, element?: 'S' | 'O' | 'C', nextVariant?: string) => {
    const choice = makeGrammarChoice(nextId, element, nextVariant);
    if (choice) onCommit(choice);
  };
  const select = (nextId: string) => {
    setId(nextId);
    setVariant(undefined);
    if (['2', '3', '4', '14', '15'].includes(nextId) || nextId.startsWith('13-')) {
      // 14 still offers C after its default modifier selection.
      commit(nextId);
    }
  };
  if (!entry) return <div className="space-y-2">
    <p className="text-xs font-bold text-foreground">어법테이블 위치</p>
    <div className="grid grid-cols-2 gap-2">
      {grammarEntries(pos).map(e => <Button key={e.id} variant="outline" className="min-h-10 h-auto justify-start text-left whitespace-normal gap-2 text-xs" onClick={() => select(e.id)}>
        <span className="font-mono text-primary shrink-0">{e.id}</span><span>{e.label}</span>
      </Button>)}
    </div>
  </div>;
  const needsVariant = variants.length > 0 && !variant;
  const elementOptions = grammarElementOptions(entry);
  const isComplete = progress.grammarId === id || inferGrammarId(progress) === id && !!progress.role;
  if (chart) return <div className="space-y-2">
    {variants.length > 0 && <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-xs font-bold text-foreground">{entry.id} {entry.label} 형태</span>
      {variants.map(v => <Button key={v} variant={variant === v ? 'secondary' : 'outline'} size="sm" className="h-8" aria-pressed={variant === v} onClick={() => { setVariant(v); if (entry.pos === '부사') commit(entry.id, undefined, v); }}>{v}</Button>)}
    </div>}
    <MainElementStep options={needsVariant ? [] : elementOptions} active={isComplete ? progress.element : undefined}
      hint={needsVariant ? '먼저 형태를 고르세요.' : entry.id === '3' ? '보어 자리이므로 C로 자동 지정됩니다.' : elementOptions.length === 0 ? `${entry.pos === '부사' ? '부사' : '명사'} 수식어라 뼈대 성분이 아닙니다.` : undefined}
      onPick={el => commit(entry.id, el, variant)}>
      {!needsVariant && entry.pos === '형용사' && !['2', '3'].includes(entry.id) && <Button variant="outline" size="sm" className={cn('h-8', progress.element === 'M' && isComplete && 'border-primary bg-primary/10 text-primary')} aria-pressed={progress.element === 'M' && isComplete} onClick={() => commit(entry.id, undefined, variant)}>수식으로 완료</Button>}
    </MainElementStep>
  </div>;
  return <div className="space-y-3">
    <div className="flex items-center gap-2">
      <Button variant="ghost" size="icon" aria-label="어법테이블 위치 다시 선택" title="어법테이블 위치 다시 선택" onClick={() => { setId(undefined); setVariant(undefined); }}><ArrowLeft className="h-4 w-4" /></Button>
      <span className="text-sm font-bold text-foreground">{entry.id} {entry.label}</span>
      {isComplete && <Check className="ml-auto h-4 w-4 text-primary" aria-label="분석 완료" />}
    </div>
    {variants.length > 0 && <div className="flex flex-wrap gap-2">
      {variants.map(v => <Button key={v} variant={variant === v ? 'secondary' : 'outline'} size="sm" aria-pressed={variant === v} onClick={() => { setVariant(v); if (entry.pos === '부사') commit(entry.id, undefined, v); }}>{v}</Button>)}
    </div>}
    {!needsVariant && elementOptions.length > 0 && <div className="space-y-2">
      <p className="text-xs font-bold text-muted-foreground">주요 문장성분</p>
      <div className="flex flex-wrap gap-2">
        {elementOptions.map(el => <Button key={el} variant="outline" size="sm" aria-pressed={progress.element === el && isComplete} className={cn(progress.element === el && isComplete && 'border-primary text-primary')} onClick={() => commit(entry.id, el as 'S' | 'O' | 'C', variant)}>{el} {{ S: '주어', O: '목적어', C: '보어', V: '동사' }[el]}</Button>)}
        {entry.pos === '형용사' && !['2','3'].includes(entry.id) && <Button variant="outline" size="sm" aria-pressed={progress.element === 'M' && isComplete} onClick={() => commit(entry.id, undefined, variant)}>수식으로 완료</Button>}
      </div>
    </div>}
    {!needsVariant && elementOptions.length === 0 && <div className="text-xs text-muted-foreground">{entry.pos === '부사' ? '부사 수식' : '명사 수식'}</div>}
  </div>;
}
