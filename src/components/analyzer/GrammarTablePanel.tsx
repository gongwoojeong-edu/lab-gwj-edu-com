import { useState } from 'react';
import { ArrowLeft, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { grammarEntries, grammarEntry, grammarVariants, grammarElementOptions, inferGrammarId, inferGrammarVariant, makeGrammarChoice, type FlatGrammarProgress, type GrammarChoice, type GrammarPos } from '@/lib/grammarTable';

interface Props {
  pos: GrammarPos;
  initialId?: string;
  progress: FlatGrammarProgress;
  onCommit: (choice: GrammarChoice) => void;
}
export function GrammarTablePanel({ pos, initialId, progress, onCommit }: Props) {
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
