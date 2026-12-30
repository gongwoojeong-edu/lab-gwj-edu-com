import type { POS, NounForm, AdjForm, AdvForm } from '@/data/sentences';

export type GrammarPos = Exclude<POS, '동사' | '기타'>;
export const ELEMENT_LABEL = { 'S.R.P': '주격 관계대명사', 'O.R.P': '목적격 관계대명사', S: '주어', V: '동사', O: '목적어', 'I.O': '간접목적어', 'D.O': '직접목적어', '전치사의 o': '전치사의 목적어', 'to V의 o': 'to V의 목적어', 'V-ing의 o': 'V-ing의 목적어', C: '보어', 'S.C': '주격보어', 'O.C': '목적격보어', '성분 없음': '성분 없음' } as const;
export type MainElement = keyof typeof ELEMENT_LABEL;
/** Compact readout only; stored element and role values remain unchanged. */
export function analysisElementLabel(element: string): string {
  return ({ 'to V의 o': 'toV o', 'V-ing의 o': 'V-ing o', '전치사의 o': '전 o' } as Record<string, string>)[element] ?? element;
}
/** The four skeleton elements; the rest are detailed variants shown less prominently. */
export const BASE_ELEMENTS: readonly MainElement[] = ['S', 'V', 'O', 'C'];
export type SelectableElement = Exclude<MainElement, 'V'>;
const OBJECT_ELEMENTS: SelectableElement[] = ['I.O', 'D.O', '전치사의 o', 'to V의 o', 'V-ing의 o'];
const COMPLEMENT_ELEMENTS: SelectableElement[] = ['C', 'S.C', 'O.C'];
export function grammarSelectedElement(p: FlatGrammarProgress): MainElement | undefined {
  const role = p.role ?? '';
  if (inferGrammarId(p) === '12-1') {
    if (/S\.R\.P|주격/.test(role)) return 'S.R.P';
    if (/O\.R\.P|목적격/.test(role)) return 'O.R.P';
  }
  if (role.includes('성분 없음')) return '성분 없음';
  for (const el of [...OBJECT_ELEMENTS, 'S.C', 'O.C'] as SelectableElement[]) {
    if (role.includes(ELEMENT_LABEL[el]) || role.replace(/\s/g, '').includes(el.replace(/\s/g, ''))) return el;
  }
  return p.element && p.element in ELEMENT_LABEL ? p.element as MainElement : undefined;
}
/** Offer the exception only in the key editor or on a designated master owner. */
export function allowsNoElement(master: FlatGrammarProgress | null | undefined, editingMaster: boolean): boolean {
  return editingMaster || !!master && grammarSelectedElement(master) === '성분 없음';
}
export function isGrammarChoiceAllowed(choice: GrammarChoice, master: FlatGrammarProgress | null | undefined, editingMaster: boolean): boolean {
  if (grammarSelectedElement(choice) !== '성분 없음') return true;
  return editingMaster || !!master && allowsNoElement(master, false) && sameGrammarSelection(choice, master);
}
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
  entry.id === '12-1' ? ['S.R.P', 'O.R.P'] :
  [...(entry.pos === '명사' ? ['S', 'O', ...OBJECT_ELEMENTS, ...COMPLEMENT_ELEMENTS] as MainElement[] : entry.pos === '형용사' && entry.id !== '2' ? [...COMPLEMENT_ELEMENTS] : []), '성분 없음'];
export const isVerbalGrammarId = (id: string | undefined): boolean => ['5', '6', '7', '8', '9', '10'].includes(id ?? '');
export const grammarVariants = (id: string): string[] =>
  id === '9' ? ['V-ing', 'p.p.'] : id === '10' ? ['V-ing', 'p.p.'] :
  id === '7' ? ['목적', '감정의원인', '판단의근거', '결과'] : [];
export function makeGrammarChoice(id: string, element?: SelectableElement, variant?: string): GrammarChoice | null {
  const entry = grammarEntry(id);
  if (!entry) return null;
  if (id === '12-1') {
    if (element !== 'S.R.P' && element !== 'O.R.P') return null;
    return { grammarId: id, pos: entry.pos, form: entry.form, element: 'M', role: `관계대명사(${element})` };
  }
  const variants = grammarVariants(id);
  if (variants.length && (!variant || !variants.includes(variant))) return null;
  if (element === '성분 없음') {
    return { grammarId: id, pos: entry.pos, form: entry.form, element: undefined, role: `${variant ?? entry.role ?? entry.label} · 성분 없음` };
  }
  if (entry.pos === '명사' && !['5', '8'].includes(id) && (!element || !grammarElementOptions(entry).includes(element))) return null;
  if (element && !grammarElementOptions(entry).includes(element)) return null;
  if ((entry.pos === '부사' || id === '2') && element) return null;
  const baseElement = element === 'S' ? 'S' : element && COMPLEMENT_ELEMENTS.includes(element) ? 'C' : element ? 'O' : undefined;
  const el = entry.pos === '명사' ? baseElement : id === '3' ? 'C' : entry.pos === '형용사' ? baseElement ?? 'M' : undefined;
  let role = entry.role ?? variant ?? entry.label;
  if (entry.pos === '명사' && element) {
    const stem = id === '1' ? '' : id === '5' ? 'toV' : id === '8' ? '동명사' : entry.role;
    role = stem ? `${stem}(${ELEMENT_LABEL[element]})` : ELEMENT_LABEL[element];
  }
  if (id === '3') role = '형용사';
  if (element === 'S.C' || element === 'O.C') role = entry.pos === '명사' ? role : `${role}(${ELEMENT_LABEL[element]})`;
  if (element && ['전치사의 o', 'to V의 o', 'V-ing의 o'].includes(element)) role = element.replace('의 o', '의o');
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
  return id === '7' ? p.role?.replace(' · 성분 없음', '') : undefined;
}
export function sameGrammarSelection(a: FlatGrammarProgress, b: FlatGrammarProgress): boolean {
  if (a.pos !== b.pos || inferGrammarId(a) !== inferGrammarId(b)) return false;
  if (grammarSelectedElement(a) === '성분 없음' || grammarSelectedElement(b) === '성분 없음') {
    return grammarSelectedElement(a) === grammarSelectedElement(b) && inferGrammarId(a) !== undefined && inferGrammarVariant(a) === inferGrammarVariant(b);
  }
  if (inferGrammarId(a) === '12-1') {
    const aCase = grammarSelectedElement(a), bCase = grammarSelectedElement(b);
    // 격 정보가 없는 예전 정답은 새 주격·목적격 선택을 모두 인정한다.
    // 새 정답끼리는 여전히 주격과 목적격을 구분한다.
    return !aCase || !bCase || aCase === bCase;
  }
  // 준동사는 어법번호·형태·용법으로 비교한다. 안쪽 목적어의 별도 분석은 합치지 않는다.
  if (isVerbalGrammarId(inferGrammarId(a)) && ![a, b].some(p => /전치사의o|to V의o|V-ing의o|의미상주어/.test(p.role ?? ''))) {
    const id = inferGrammarId(a);
    if (id === '7' || id === '9') return inferGrammarVariant(a) === inferGrammarVariant(b);
    if (id === '10') return !inferGrammarVariant(a) || !inferGrammarVariant(b) || inferGrammarVariant(a) === inferGrammarVariant(b);
    return true;
  }
  const detailed = (p: FlatGrammarProgress) => !!p.grammarId && !['S', 'O', 'C', 'V', undefined].includes(grammarSelectedElement(p));
  if ((detailed(a) || detailed(b)) && grammarSelectedElement(a) !== grammarSelectedElement(b)) return false;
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
  if (isVerbalGrammarId(id)) return [`${entry.id} ${entry.label}`, variant, entry.pos].filter(Boolean).join(' · ');
  const selected = grammarSelectedElement(p);
  const el = selected ? (selected === '성분 없음' || selected.includes('의 o') ? analysisElementLabel(selected) : `${selected} ${ELEMENT_LABEL[selected]}`) : '수식어';
  return [`${entry.id} ${entry.label}`, variant, el].filter(Boolean).join(' · ');
}
