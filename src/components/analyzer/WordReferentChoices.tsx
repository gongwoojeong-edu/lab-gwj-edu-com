import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NON_PRONOUN_TYPES, isAnswerComplete, type ReferentAnswer } from '@/lib/pronounReferents';

interface Props {
  wordIndex: number;
  word: string;
  answer?: ReferentAnswer;
  /** Display text of the in-sentence target, when one is chosen. */
  targetWord?: string;
  required: boolean;
  onPickInSentence: () => void;
  onChange: (answer: ReferentAnswer) => void;
  onClear?: () => void;
}

/** Referent choices for one word, shown next to that word in the analysis step. */
export function WordReferentChoices({ wordIndex, word, answer, targetWord, required, onPickInSentence, onChange, onClear }: Props) {
  const [mode, setMode] = useState<ReferentAnswer['kind'] | null>(answer?.kind ?? null);
  const [outside, setOutside] = useState(answer?.kind === 'outside' ? answer.outsideText ?? '' : '');
  useEffect(() => { setMode(answer?.kind ?? null); if (answer?.kind === 'outside') setOutside(answer.outsideText ?? ''); }, [answer]);
  const done = isAnswerComplete(answer);
  const outsideValid = /[A-Za-z]/.test(outside) && !/[가-힣]/.test(outside);
  const summary = !done ? null : answer!.kind === 'in_sentence' ? `→ ${targetWord ?? '?'}` : answer!.kind === 'outside' ? `→ ${answer!.outsideText} (문장 밖)` : `→ ${answer!.nonPronounType}`;
  return <div className="space-y-2 font-kr">
    <div className="flex items-center gap-2">
      <p className="text-sm font-bold text-foreground">‘{word}’ 지시어</p>
      <span className="text-[11px] text-muted-foreground">{required ? '꼭 골라야 해요' : '필요하면 지정'}</span>
      {done && <Check className="ml-auto h-4 w-4 text-primary" aria-label="지시어 완료" />}
    </div>
    {summary && <p role="status" className="text-xs font-bold text-primary">✓ {word} {summary}</p>}
    <div className="flex flex-wrap gap-1.5">
      <Button size="sm" className="h-8" variant={mode === 'in_sentence' ? 'default' : 'outline'} onClick={onPickInSentence}>문장에서 고르기</Button>
      <Button size="sm" className="h-8" variant={mode === 'outside' ? 'default' : 'outline'} onClick={() => setMode('outside')}>문장 밖</Button>
      <Button size="sm" className="h-8" variant={mode === 'non_pronoun' ? 'default' : 'outline'} onClick={() => setMode('non_pronoun')}>대명사 아님</Button>
      {answer && onClear && <Button size="sm" variant="ghost" className="h-8" onClick={onClear}>지우기</Button>}
    </div>
    {mode === 'outside' && <form className="flex gap-1.5" onSubmit={e => { e.preventDefault(); if (outsideValid) onChange({ wordIndex, word, kind: 'outside', outsideText: outside.trim() }); }}>
      <Input value={outside} onChange={e => setOutside(e.target.value)} aria-label={`${word} 문장 밖 지시어`} placeholder="가리키는 말을 영어로 (예: the scientists)" className="h-8" />
      <Button type="submit" size="sm" className="h-8" disabled={!outsideValid}>저장</Button>
    </form>}
    {mode === 'outside' && outside && !outsideValid && <p className="text-[11px] text-destructive">영어로 적어 주세요.</p>}
    {mode === 'non_pronoun' && <div className="flex flex-wrap gap-1">
      {NON_PRONOUN_TYPES.map(t => <Button key={t} size="sm" className="h-7" variant={answer?.kind === 'non_pronoun' && answer.nonPronounType === t ? 'default' : 'secondary'} onClick={() => onChange({ wordIndex, word, kind: 'non_pronoun', nonPronounType: t })}>{t}</Button>)}
    </div>}
  </div>;
}
