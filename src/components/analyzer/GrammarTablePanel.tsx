import { useState, type ReactNode } from 'react';
import { ArrowLeft, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { isVerbalGrammarId, grammarEntries, grammarEntry, grammarVariants, grammarElementOptions, inferGrammarId, inferGrammarVariant, makeGrammarChoice, type FlatGrammarProgress, type GrammarChoice, type GrammarPos, type MainElement, type SelectableElement, ELEMENT_LABEL, BASE_ELEMENTS, grammarSelectedElement } from '@/lib/grammarTable';

interface Props {
  pos: GrammarPos;
  initialId?: string;
  /** Rendered under the clickable chart: no back button, explicit step-2 element row. */
  chart?: boolean;
  progress: FlatGrammarProgress;
  allowNoElement?: boolean;
  onCommit: (choice: GrammarChoice) => void;
}
const ELEMENT_NAME = ELEMENT_LABEL;
const ELEMENT_SHORT: Partial<Record<MainElement, string>> = { '전치사의 o': '전치사 O', 'to V의 o': 'to V O', 'V-ing의 o': 'V-ing O' };
/** Step 2: the S·V·O·C skeleton row, always visible so learners see the step even when it is automatic. */
export function MainElementStep({ options, active, hint, onPick, children, allowNoElement = false }: { options: MainElement[]; active?: string | null; hint?: string; onPick?: (el: SelectableElement) => void; children?: ReactNode; allowNoElement?: boolean }) {
  return <div className="min-w-0 w-full space-y-1">
    <div className="flex min-w-0 items-center gap-1.5">
      <p className="shrink-0 whitespace-nowrap text-xs font-bold text-foreground">2) 문장성분 선택</p>
      <div role="group" aria-label="문장성분" tabIndex={0} className="flex min-w-0 flex-1 flex-nowrap items-center gap-1 overflow-x-auto overscroll-x-contain py-1">
        {(Object.keys(ELEMENT_NAME) as MainElement[]).filter(el => !['S.R.P', 'O.R.P'].includes(el) && (el !== '성분 없음' || allowNoElement)).map(el => <Button key={el} variant="outline" size="sm" title={el === '성분 없음' ? '제목 등 문장성분으로 나누지 않는 표현' : `${el} · ${ELEMENT_NAME[el]}`} aria-label={el === '성분 없음' || el.includes('의 o') ? el : `${el} ${ELEMENT_NAME[el]}`} disabled={!options.includes(el) && active !== el} aria-pressed={active === el} className={cn('h-7 shrink-0 whitespace-nowrap', BASE_ELEMENTS.includes(el) ? 'min-w-8 border-2 border-foreground/40 px-2.5 text-sm font-extrabold' : 'px-1.5 text-[11px] font-normal text-muted-foreground', active === el && 'border-primary bg-primary/10 text-primary disabled:opacity-100')} onClick={() => { if (el !== 'V' && options.includes(el)) onPick?.(el); }}>{ELEMENT_SHORT[el] ?? el}</Button>)}
        {children}
      </div>
    </div>
    {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
  </div>;
}
export function GrammarTablePanel({ pos, initialId, chart, progress, onCommit, allowNoElement = false }: Props) {
  const [id, setId] = useState<string | undefined>(() => initialId ?? inferGrammarId(progress));
  const [variant, setVariant] = useState<string | undefined>(() => inferGrammarVariant(progress));
  const entry = id ? grammarEntry(id) : undefined;
  const variants = id ? grammarVariants(id) : [];
  const commit = (nextId: string, element?: SelectableElement, nextVariant?: string) => {
    if (element === '성분 없음' && !allowNoElement) return;
    const choice = makeGrammarChoice(nextId, element, nextVariant);
    if (choice) onCommit(choice);
  };
  const select = (nextId: string) => {
    setId(nextId);
    setVariant(undefined);
    if (['2', '3', '4', '5', '6', '8', '14', '15'].includes(nextId) || nextId.startsWith('13-')) {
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
  const elementOptions = grammarElementOptions(entry).filter(el => el !== '성분 없음' || allowNoElement);
  const isComplete = progress.grammarId === id || inferGrammarId(progress) === id && !!progress.role;
  if (isVerbalGrammarId(entry.id)) return <div className="space-y-2">
    {!chart && <Button variant="ghost" size="sm" onClick={() => setId(undefined)}>어법테이블 위치 다시 선택</Button>}
    <p className="text-xs font-bold text-foreground">준동사 · {entry.id}번 {entry.label} ({entry.pos})</p>
    {variants.length > 0 && <div role="group" aria-label="준동사 형태·용법" className="flex flex-wrap gap-2">
      {variants.map(v => <Button key={v} variant={variant === v ? 'secondary' : 'outline'} size="sm"
        aria-pressed={variant === v} onClick={() => { setVariant(v); commit(entry.id, undefined, v); }}>{v}</Button>)}
    </div>}
    <p className="text-xs text-muted-foreground">어법번호{variants.length ? '와 형태·용법을' : '를'} 고르면 준동사 분석이 끝납니다.</p>
    {!needsVariant && elementOptions.length > 0 && <details>
      <summary className="cursor-pointer text-xs text-muted-foreground">문장성분 추가 (선택)</summary>
      <p className="text-xs text-muted-foreground">주절·종속절의 S·O·C도 표시할 때만 추가하세요. 준동사 안쪽 목적어·보어는 필수가 아닙니다.</p>
      <div className="flex flex-wrap gap-2 mt-1">
        {elementOptions.map(el => <Button key={el} variant="outline" size="sm" onClick={() => commit(entry.id, el as SelectableElement, variant)}>{el === '성분 없음' || el.includes('의 o') ? el : `${el} ${ELEMENT_NAME[el]}`}</Button>)}
      </div>
    </details>}
  </div>;
  if (entry.id === '12-1') return <div className="space-y-2">
    {!chart && <Button variant="ghost" size="sm" onClick={() => setId(undefined)}>어법테이블 위치 다시 선택</Button>}
    <p className="text-xs font-bold text-foreground">12-1 관계대명사의 격 선택</p>
    <div role="group" aria-label="관계대명사의 격" className="flex flex-wrap gap-2">
      {(['S.R.P', 'O.R.P'] as const).map(el => <Button key={el} variant="outline" size="sm"
        aria-pressed={isComplete && grammarSelectedElement(progress) === el}
        className={cn(isComplete && grammarSelectedElement(progress) === el && 'border-primary bg-primary/10 text-primary')}
        onClick={() => commit(entry.id, el)}>{el} ({el === 'S.R.P' ? '주격' : '목적격'})</Button>)}
    </div>
    <p className="text-xs text-muted-foreground">관계사절 전체가 아니라, 관계대명사 자체가 절 안에서 하는 역할을 고르세요.</p>
  </div>;
  if (chart) return <div className="flex min-w-0 w-full flex-wrap items-center gap-x-3 gap-y-1">
    {variants.length > 0 && <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-xs font-bold text-foreground">{entry.id} {entry.label} 형태</span>
      {variants.map(v => <Button key={v} variant={variant === v ? 'secondary' : 'outline'} size="sm" className="h-7 px-2.5 text-xs" aria-pressed={variant === v} onClick={() => { setVariant(v); if (entry.pos === '부사') commit(entry.id, undefined, v); }}>{v}</Button>)}
    </div>}
    <MainElementStep allowNoElement={allowNoElement} options={needsVariant ? [] : elementOptions} active={isComplete ? grammarSelectedElement(progress) : undefined}
      hint={needsVariant ? '먼저 형태를 고르세요.' : undefined}
      onPick={el => commit(entry.id, el, variant)}>
      {!needsVariant && entry.pos === '형용사' && !['2', '3'].includes(entry.id) && <Button variant="outline" size="sm" className={cn('h-7 px-2.5 text-xs', progress.element === 'M' && isComplete && 'border-primary bg-primary/10 text-primary')} aria-pressed={progress.element === 'M' && isComplete} onClick={() => commit(entry.id, undefined, variant)}>수식으로 완료</Button>}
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
        {elementOptions.map(el => <Button key={el} variant="outline" size="sm" aria-pressed={grammarSelectedElement(progress) === el && isComplete} className={cn(grammarSelectedElement(progress) === el && isComplete && 'border-primary text-primary')} onClick={() => commit(entry.id, el as SelectableElement, variant)}>{el === '성분 없음' || el.includes('의 o') ? el : `${el} ${ELEMENT_NAME[el]}`}</Button>)}
        {entry.pos === '형용사' && !['2','3'].includes(entry.id) && <Button variant="outline" size="sm" aria-pressed={progress.element === 'M' && isComplete} onClick={() => commit(entry.id, undefined, variant)}>수식으로 완료</Button>}
      </div>
    </div>}
    {!needsVariant && elementOptions.length === 0 && <div className="text-xs text-muted-foreground">{entry.pos === '부사' ? '부사 수식' : '명사 수식'}</div>}
  </div>;
}
