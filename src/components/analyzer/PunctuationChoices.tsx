import { Check } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PUNCTUATION_KINDS, PUNCTUATION_NAMES, type PunctuationAnswer, type PunctuationTarget } from '@/lib/punctuationMarks';

/** Nature choices for the punctuation mark(s) on one clicked unit, shown next to it in the analysis step. */
export function PunctuationChoices({ targets, answers, onChange }: { targets: PunctuationTarget[]; answers: PunctuationAnswer[]; onChange: (answer: PunctuationAnswer) => void }) {
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  return <div className="space-y-3 font-kr">
    {targets.map(t => {
      const chosen = answers.find(a => a.markIndex === t.markIndex && a.mark === t.mark)?.kind;
      return <div key={t.markIndex} className="space-y-1.5">
        <div className="flex items-center gap-2">
          <p className="text-sm font-bold text-foreground">{PUNCTUATION_NAMES[t.mark]} {t.mark === '-' ? '해석' : '성격'}</p>
          <span className="text-[11px] text-muted-foreground">{t.after ? `‘${t.after}’ 뒤 · ` : ''}꼭 골라야 해요</span>
          {chosen && <Check className="ml-auto h-4 w-4 text-primary" aria-label="문장부호 완료" />}
        </div>
        {t.mark === '-' ? <form className="flex min-w-0 gap-1.5" onSubmit={e => {
          e.preventDefault();
          const kind = (drafts[t.markIndex] ?? chosen ?? '').trim();
          if (kind) onChange({ markIndex: t.markIndex, mark: t.mark, kind });
        }}>
          <Input aria-label="하이픈 해석" placeholder="적당한 해석 입력" className="min-w-0 flex-1" value={drafts[t.markIndex] ?? chosen ?? ''}
            onChange={e => setDrafts(prev => ({ ...prev, [t.markIndex]: e.target.value }))} />
          <Button type="submit" size="sm" className="shrink-0" disabled={!(drafts[t.markIndex] ?? chosen ?? '').trim()}>확인</Button>
        </form> : <div className="flex flex-wrap gap-1.5">
          {PUNCTUATION_KINDS[t.mark].filter(kind => kind !== '부사 콤마').map((kind, i) => <Button key={kind} size="sm" className="h-8" variant={chosen === kind ? 'default' : 'outline'} aria-pressed={chosen === kind}
            onClick={() => onChange({ markIndex: t.markIndex, mark: t.mark, kind })}>{i + 1}) {kind}</Button>)}
        </div>}
        {t.mark === ',' && <p className="text-xs text-muted-foreground">부사구: 주어·동사 구조가 없는 부사 역할의 구 · 부사절: 주어·동사 구조가 있는 부사 역할의 절</p>}
        {chosen === '부사 콤마' && <p className="text-xs text-muted-foreground">기존 선택: 부사 콤마 (유지됨). 변경하려면 위에서 부사구 또는 부사절을 골라 주세요.</p>}
      </div>;
    })}
  </div>;
}
