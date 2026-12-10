import type { POS, NounForm, AdjForm, AdvForm } from '@/data/sentences';

export type GrammarPos = Exclude<POS, '동사' | '기타'>;
export type MainElement = 'S' | 'V' | 'O' | 'C';
export interface GrammarEntry {
  id: string;
  label: string;
  pos: GrammarPos;
  form: NounForm | AdjForm | AdvForm;
  role?: string;
}
export interface GrammarChoice {
  grammarId: string;
  pos: GrammarPos;
  form: string;
  element?: 'S' | 'O' | 'C' | 'M';
  role: string;
}
export interface FlatGrammarProgress {
  pos?: string | null;
  grammarId?: string;
  form?: string | null;
  element?: string | null;
  role?: string | null;
}
export const GRAMMAR_TABLE: readonly GrammarEntry[] = [
  { id: '1', label: '명사', pos: '명사', form: '명사' },
  { id: '5', label: 'to V', pos: '명사', form: 'to V' },
  { id: '8', label: 'V-ing', pos: '명사', form: 'V-ing' },
  { id: '11-1', label: 'that', pos: '명사', form: '접SV', role: 'that' },
  { id: '11-2', label: 'whether/if', pos: '명사', form: '접SV', role: 'whether/if' },
  { id: '11-3', label: '의문사', pos: '명사', form: '접SV', role: '의문사' },
  { id: '11-4', label: '관대 what', pos: '명사', form: '접SV', role: '관대what' },
  { id: '11-5', label: '복합관대 ~ever', pos: '명사', form: '접SV', role: '복합관대~ever' },
  { id: '2', label: '명사 수식', pos: '형용사', form: '형용사', role: 'a명사수식' },
  { id: '3', label: '보어', pos: '형용사', form: '형용사', role: '형용사' },
  { id: '6', label: 'to V', pos: '형용사', form: 'to V', role: 'to 명사뒤수식' },
  { id: '9', label: 'V-ing / p.p.', pos: '형용사', form: 'V-ing/PP' },
  { id: '12-1', label: '관계대명사', pos: '형용사', form: '접SV', role: '관계대명사' },
  { id: '12-2', label: '관계부사', pos: '형용사', form: '접SV', role: '관계부사' },
  { id: '14', label: '전N구', pos: '형용사', form: '전N', role: '형용사 전치사구' },
  { id: '4', label: '부사', pos: '부사', form: '부사', role: '부사' },
  { id: '7', label: 'to V', pos: '부사', form: 'to V' },
  { id: '10', label: 'V-ing / p.p.', pos: '부사', form: 'ing/pp', role: '분사구문' },
  { id: '13-1', label: '접SV 시간', pos: '부사', form: '접SV', role: '시간' },
  { id: '13-2', label: '접SV 이유', pos: '부사', form: '접SV', role: '이유' },
  { id: '13-3', label: '접SV 결과', pos: '부사', form: '접SV', role: '결과' },
  { id: '13-4', label: '접SV 양보', pos: '부사', form: '접SV', role: '양보' },
  { id: '13-5', label: '접SV 조건', pos: '부사', form: '접SV', role: '조건' },
  { id: '13-6', label: '접SV 목적', pos: '부사', form: '접SV', role: '목적' },
  { id: '15', label: '전N구', pos: '부사', form: '전N', role: '부사 전치사구' },
];
export const grammarEntries = (pos: GrammarPos) => GRAMMAR_TABLE.filter(e => e.pos === pos);
export const grammarEntry = (id: string) => GRAMMAR_TABLE.find(e => e.id === id);
export const grammarElementOptions = (entry: GrammarEntry): MainElement[] =>
  entry.pos === '명사' ? ['S', 'O', 'C'] : entry.pos === '형용사' && entry.id !== '2' ? ['C'] : [];
export const grammarVariants = (id: string): string[] =>
  id === '9' ? ['V-ing', 'p.p.'] : id === '10' ? ['V-ing', 'p.p.'] :
  id === '7' ? ['목적', '감정의원인', '판단의근거', '결과'] : [];
const ELEMENT_LABEL = { S: '주어', O: '목적어', C: '보어' } as const;
export function makeGrammarChoice(id: string, element?: 'S' | 'O' | 'C', variant?: string): GrammarChoice | null {
  const entry = grammarEntry(id);
  if (!entry) return null;
  if (entry.pos === '명사' && (!element || !grammarElementOptions(entry).includes(element))) return null;
  if (entry.pos !== '명사' && element && element !== 'C') return null;
  if ((entry.pos === '부사' || id === '2') && element) return null;
  const variants = grammarVariants(id);
  if (variants.length && (!variant || !variants.includes(variant))) return null;
  const el = entry.pos === '명사' ? element : id === '3' ? 'C' : entry.pos === '형용사' ? element ?? 'M' : undefined;
  let role = entry.role ?? variant ?? entry.label;
  if (entry.pos === '명사' && element) {
    const stem = id === '1' ? '' : id === '5' ? 'toV' : id === '8' ? '동명사' : entry.role;
    role = stem ? `${stem}(${ELEMENT_LABEL[element]})` : ELEMENT_LABEL[element];
  }
  if (id === '3') role = '형용사';
  if (id === '10') role = `분사구문 ${variant}`;
  return { grammarId: id, pos: entry.pos, form: entry.form, element: el, role };
}
/** Legacy detail labels are read-only aliases; never rewrite historical answers. */
export function inferGrammarId(p: FlatGrammarProgress): string | undefined {
  if (p.grammarId && grammarEntry(p.grammarId)?.pos === p.pos) return p.grammarId;
  const role = p.role ?? '';
  if (p.pos === '명사') {
    if (p.form === '명사') return '1';
    if (p.form === 'to V') return '5';
    if (p.form === 'V-ing') return '8';
    if (p.form === '접SV') return GRAMMAR_TABLE.find(e => e.pos === '명사' && e.role && role.replace(/\s/g, '').startsWith(e.role))?.id;
  }
  if (p.pos === '형용사') {
    if (p.form === '형용사') return p.element === 'C' || /보어/.test(role) ? '3' : '2';
    if (p.form === 'to V') return '6';
    if (p.form === 'V-ing/PP') return '9';
    if (p.form === '전N') return '14';
    if (p.form === '접SV') return /관부|관계부사/.test(role) ? '12-2' : /관대|관계대명사/.test(role) ? '12-1' : undefined;
  }
  if (p.pos === '부사') {
    if (p.form === '부사') return '4';
    if (p.form === 'to V') return '7';
    if (p.form === 'ing/pp') return '10';
    if (p.form === '전N') return '15';
    if (p.form === '접SV') return GRAMMAR_TABLE.find(e => e.pos === '부사' && e.form === '접SV' && e.role === role)?.id;
  }
  return undefined;
}
export function inferGrammarVariant(p: FlatGrammarProgress): string | undefined {
  const id = inferGrammarId(p);
  if (id === '9' || id === '10') return /pp|p\.p\./i.test(p.role ?? '') ? 'p.p.' : /ing/i.test(p.role ?? '') ? 'V-ing' : undefined;
  return id === '7' ? p.role ?? undefined : undefined;
}
export function sameGrammarSelection(a: FlatGrammarProgress, b: FlatGrammarProgress): boolean {
  if (a.pos !== b.pos || inferGrammarId(a) !== inferGrammarId(b)) return false;
  // Non-skeleton objects remain distinct from the new main O.
  if ([a, b].some(p => /전치사의o|to V의o|V-ing의o|의미상주어/.test(p.role ?? ''))) return a.role === b.role && a.element === b.element;
  if ((a.element ?? '') !== (b.element ?? '')) return false;
  const id = inferGrammarId(a);
  if (id === '9' || id === '7') return inferGrammarVariant(a) === inferGrammarVariant(b);
  if (id === '10') {
    const av = inferGrammarVariant(a), bv = inferGrammarVariant(b);
    return !av || !bv || av === bv;
  }
  return id !== undefined;
}
/** Keep span range at segment 2 so existing hydration and workbook readers retain it. */
export function nextExtraOwnerId(sentenceId: string, indices: number[], existing: Iterable<string>): string | null {
  const sorted = [...new Set(indices)].sort((a,b) => a-b);
  if (!sorted.length) return null;
  const root = `span::${sentenceId}::${sorted[0]}-${sorted[sorted.length - 1]}`;
  const taken = new Set(existing);
  let n = 1;
  while (taken.has(`${root}::extra-${n}`)) n++;
  return `${root}::extra-${n}`;
}

interface GrammarComparable extends FlatGrammarProgress {
  noun?: Omit<FlatGrammarProgress, 'pos'>;
  adj?: Omit<FlatGrammarProgress, 'pos'>;
  adv?: Omit<FlatGrammarProgress, 'pos'>;
}
/** Only opt new-format answers into table-level grading; legacy-only grading stays unchanged. */
export function compareGrammarAnswers(a: GrammarComparable, b: GrammarComparable): boolean | undefined {
  if (!a.grammarId && !b.grammarId) return undefined;
  const flatten = (p: GrammarComparable): FlatGrammarProgress => {
    const pos = ({ noun: '명사', adj: '형용사', adv: '부사' } as Record<string, string>)[p.pos ?? ''] ?? p.pos;
    const nested = pos === '명사' ? p.noun : pos === '형용사' ? p.adj : p.adv;
    const role = p.role ?? nested?.role;
    const element = p.element ?? nested?.element ?? (pos === '형용사' ? /보어/.test(role ?? '') ? 'C' : 'M' :
      /\(주어\)/.test(role ?? '') ? 'S' : /\(목적어\)/.test(role ?? '') ? 'O' : /\(보어\)/.test(role ?? '') ? 'C' : undefined);
    return { ...nested, ...p, pos, role, element, form: p.form ?? nested?.form };
  };
  return sameGrammarSelection(flatten(a), flatten(b));
}

/** One-line readout of a finished selection, shown after the chart is confirmed and collapsed. */
export function grammarSummary(p: FlatGrammarProgress): string | undefined {
  if (p.pos === '동사') return 'V 동사';
  const id = inferGrammarId(p);
  const entry = id ? grammarEntry(id) : undefined;
  if (!entry || !(p.grammarId === id || p.role)) return undefined;
  const variant = inferGrammarVariant(p);
  const el = p.element && p.element in ELEMENT_LABEL ? `${p.element} ${ELEMENT_LABEL[p.element as 'S' | 'O' | 'C']}` : '수식어';
  return [`${entry.id} ${entry.label}`, variant, el].filter(Boolean).join(' · ');
}
