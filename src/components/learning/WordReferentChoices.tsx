import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NON_PRONOUN_TYPES, PREVIOUS_SENTENCE_SITUATION, PREVIOUS_SENTENCE_SITUATION_LABEL, describeOutsideReferent, isAnswerComplete, type ReferentAnswer } from '@/lib/pronounReferents';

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
  /** Sentence right before this one: undefined while loading, null when there is none. */
  previousSentence?: string | null;
}

/** Referent choices for one word, shown next to that word in the translation step. */
export function WordReferentChoices({ wordIndex, word, answer, targetWord, required, onPickInSentence, onChange, onClear, previousSentence }: Props) {
  const [mode, setMode] = useState<ReferentAnswer['kind'] | null>(answer?.kind ?? null);
  const [outside, setOutside] = useState(answer?.kind === 'outside' ? answer.outsideText ?? '' : '');
  useEffect(() => { setMode(answer?.kind ?? null); if (answer?.kind === 'outside') setOutside(answer.outsideText ?? ''); }, [answer]);
  const done = isAnswerComplete(answer);
  const outsideValid = /[A-Za-z]/.test(outside) && !/[가-힣]/.test(outside);
  const summary = !done ? null : answer!.kind === 'in_sentence' ? `→ ${targetWord ?? '?'}` : answer!.kind === 'outside' ? `→ ${describeOutsideReferent(answer!.outsideText)} (문장 밖)` : `→ ${answer!.nonPronounType}`;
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
    {mode === 'outside' && <div className="rounded-md border border-border bg-muted/40 p-2 space-y-1">
      <Button type="button" size="sm" className="h-8" variant={answer?.kind === 'outside' && answer.outsideText === PREVIOUS_SENTENCE_SITUATION ? 'default' : 'outline'}
        disabled={!previousSentence?.trim()}
        onClick={() => { setOutside(PREVIOUS_SENTENCE_SITUATION); onChange({ wordIndex, word, kind: 'outside', outsideText: PREVIOUS_SENTENCE_SITUATION }); }}>
        {PREVIOUS_SENTENCE_SITUATION_LABEL}
      </Button>
      <p className="text-[11px] font-bold text-muted-foreground">앞 문장 <span className="font-normal">— 단어를 누르면 아래 칸에 들어가요</span></p>
      {previousSentence === undefined ? <p className="text-xs text-muted-foreground">불러오는 중…</p>
        : !previousSentence ? <p className="text-xs text-muted-foreground">앞 문장이 없어요. 가리키는 말을 직접 적어 주세요.</p>
        : <p className="flex flex-wrap gap-x-1 gap-y-0.5 text-sm leading-relaxed" aria-label="앞 문장">
          {previousSentence.trim().split(/\s+/).map((w, i) => <button key={i} type="button" className="rounded px-0.5 hover:bg-accent"
            onClick={() => { const clean = w.replace(/^[^A-Za-z0-9']+|[^A-Za-z0-9']+$/g, ''); if (clean) setOutside(v => (v.trim() && v !== PREVIOUS_SENTENCE_SITUATION ? `${v.trim()} ${clean}` : clean)); }}>{w}</button>)}
        </p>}
    </div>}
    {mode === 'outside' && outside !== PREVIOUS_SENTENCE_SITUATION && <form className="flex gap-1.5" onSubmit={e => { e.preventDefault(); if (outsideValid) onChange({ wordIndex, word, kind: 'outside', outsideText: outside.trim() }); }}>
      <Input value={outside} onChange={e => setOutside(e.target.value)} aria-label={`${word} 문장 밖 지시어`} placeholder="가리키는 말을 영어로 (예: the scientists)" className="h-8" />
      <Button type="submit" size="sm" className="h-8" disabled={!outsideValid}>저장</Button>
    </form>}
    {mode === 'outside' && outside && !outsideValid && <p className="text-[11px] text-destructive">영어로 적어 주세요.</p>}
    {mode === 'non_pronoun' && <div className="flex flex-wrap gap-1">
      {NON_PRONOUN_TYPES.map(t => <Button key={t} size="sm" className="h-7" variant={answer?.kind === 'non_pronoun' && answer.nonPronounType === t ? 'default' : 'secondary'} onClick={() => onChange({ wordIndex, word, kind: 'non_pronoun', nonPronounType: t })}>{t}</Button>)}
    </div>}
  </div>;
}
