import { describe, it, expect } from 'vitest';
import { allowsNoElement, isGrammarChoiceAllowed, grammarEntries, makeGrammarChoice, inferGrammarId, compareGrammarAnswers, nextExtraOwnerId, grammarSelectedElement, grammarSummary } from '@/lib/grammarTable';

describe('성분 없음 지정 제한', () => {
  it('원장 정답 편집에서는 지정할 수 있다', () => {
    expect(allowsNoElement(null, true)).toBe(true);
    const choice = makeGrammarChoice('1', '성분 없음');
    expect(choice).not.toBeNull();
    if (choice) expect(isGrammarChoiceAllowed(choice, null, true)).toBe(true);
  });
  it('학생은 지정이 없거나 일반 성분 정답이면 선택할 수 없다', () => {
    const choice = makeGrammarChoice('1', '성분 없음');
    expect(allowsNoElement(null, false)).toBe(false);
    expect(allowsNoElement(makeGrammarChoice('1', 'S'), false)).toBe(false);
    expect(choice).not.toBeNull();
    if (choice) {
      expect(isGrammarChoiceAllowed(choice, null, false)).toBe(false);
      expect(isGrammarChoiceAllowed(choice, makeGrammarChoice('1', 'S'), false)).toBe(false);
    }
  });
  it('지정된 부분도 어법과 형태가 원장 정답에 일치해야 허용된다', () => {
    const master = makeGrammarChoice('9', '성분 없음', 'p.p.');
    expect(allowsNoElement(master, false)).toBe(true);
    expect(master).not.toBeNull();
    if (master) expect(isGrammarChoiceAllowed(master, master, false)).toBe(true);
    const wrongForm = makeGrammarChoice('9', '성분 없음', 'V-ing');
    const wrongGrammar = makeGrammarChoice('1', '성분 없음');
    expect(wrongForm).not.toBeNull();
    expect(wrongGrammar).not.toBeNull();
    if (wrongForm) expect(isGrammarChoiceAllowed(wrongForm, master, false)).toBe(false);
    if (wrongGrammar) expect(isGrammarChoiceAllowed(wrongGrammar, master, false)).toBe(false);
  });
});
describe('어법테이블 위치와 주요 문장성분', () => {
  it('제목의 성분 없음은 저장·복원되며 주어나 목적어와 구분된다', () => {
    const choice = makeGrammarChoice('1', '성분 없음');
    expect(choice).toEqual({ grammarId: '1', pos: '명사', form: '명사', element: undefined, role: '명사 · 성분 없음' });
    expect(grammarSelectedElement(JSON.parse(JSON.stringify(choice)))).toBe('성분 없음');
    expect(compareGrammarAnswers(choice ?? {}, choice ?? {})).toBe(true);
    expect(compareGrammarAnswers(choice ?? {}, makeGrammarChoice('1', 'S') ?? {})).toBe(false);
  });
  it('성분 없음도 어법 형태를 보존하고 수식어와 구분한다', () => {
    const choice = makeGrammarChoice('9', '성분 없음', 'p.p.');
    expect(choice?.role).toBe('p.p. · 성분 없음');
    expect(makeGrammarChoice('9', '성분 없음')).toBeNull();
    expect(compareGrammarAnswers({ pos: '형용사', grammarId: '9', adj: { form: 'V-ing/PP', element: 'M', role: choice?.role } }, choice ?? {})).toBe(true);
    expect(compareGrammarAnswers(choice ?? {}, makeGrammarChoice('9', undefined, 'p.p.') ?? {})).toBe(false);
    expect(compareGrammarAnswers(choice ?? {}, makeGrammarChoice('9', '성분 없음', 'V-ing') ?? {})).toBe(false);
  });
  it('명사는 1·5·8·11-1~11-5 순서만 사용한다', () => {
    expect(grammarEntries('명사').map(e => e.id)).toEqual(['1','5','8','11-1','11-2','11-3','11-4','11-5']);
    expect(grammarEntries('명사').map(e => e.label)).toEqual(['명사','to V','V-ing','that','whether/if','의문사','관대 what','복합관대 ~ever']);
  });
  it('형용사는 2 명사수식·3 보어를 나누고 14 전N구를 포함한다', () => {
    expect(grammarEntries('형용사').map(e => e.id)).toEqual(['2','3','6','9','12-1','12-2','14']);
    expect(makeGrammarChoice('2')).toMatchObject({ element: 'M', role: 'a명사수식' });
    expect(makeGrammarChoice('3')).toMatchObject({ element: 'C' });
  });
  it('부사는 4·7·10·13-1~13-6·15 순서이다', () => {
    expect(grammarEntries('부사').map(e => e.id)).toEqual(['4','7','10','13-1','13-2','13-3','13-4','13-5','13-6','15']);
    expect(grammarEntries('부사').filter(e => e.id.startsWith('13-')).map(e => e.role)).toEqual(['시간','이유','결과','양보','조건','목적']);
  });
  it('명사절은 위치 선택 뒤 주요 S/O/C를 고른다', () => {
    expect(makeGrammarChoice('11-2')).toBeNull();
    expect(makeGrammarChoice('11-2','O')).toEqual({ grammarId: '11-2', pos: '명사', form: '접SV', element: 'O', role: 'whether/if(목적어)' });
  });
  it('부사에는 주요 성분을 요구하거나 억지로 지정하지 않는다', () => {
    expect(makeGrammarChoice('13-1')).toMatchObject({ role: '시간', element: undefined });
    expect(makeGrammarChoice('13-1','O')).toBeNull();
    expect(makeGrammarChoice('15')).toMatchObject({ pos: '부사', form: '전N' });
  });
  it('형용사 수식과 보어를 구분하되 S/O를 허용하지 않는다', () => {
    expect(makeGrammarChoice('14')).toMatchObject({ element: 'M' });
    expect(makeGrammarChoice('14','C')).toMatchObject({ element: 'C' });
    expect(makeGrammarChoice('14','S')).toBeNull();
    expect(makeGrammarChoice('2','C')).toBeNull();
  });
  it('9번 분사 형태와 7번 to V 의미 선택을 저장한다', () => {
    expect(makeGrammarChoice('9')).toBeNull();
    expect(makeGrammarChoice('9','C','p.p.')).toMatchObject({ role: 'p.p.', element: 'C' });
    expect(makeGrammarChoice('7',undefined,'목적')).toMatchObject({ role: '목적' });
  });
  it('과거 세부 역할은 원본 변경 없이 위치로 읽는다', () => {
    const old = { pos: '형용사', form: '접SV', role: '관대 주격' };
    expect(inferGrammarId(old)).toBe('12-1');
    expect(old.role).toBe('관대 주격');
    expect(inferGrammarId({ pos: '명사', form: '접SV', role: '관대what(주어)' })).toBe('11-4');
  });
  it('기존 세부 보어와 새 C는 같은 주요 뼈대로 비교한다', () => {
    expect(compareGrammarAnswers({ pos: '명사', form: '명사', element: 'C', role: '주격보어' }, makeGrammarChoice('1','C') ?? {})).toBe(true);
    expect(compareGrammarAnswers({ pos: '명사', form: '명사', element: 'S', role: '주어' }, makeGrammarChoice('1','O') ?? {})).toBe(false);
  });
  it('관계사·분사 과거 정답과 새 답을 같은 위치로 비교한다', () => {
    expect(compareGrammarAnswers({ pos: '형용사', form: '접SV', role: '관대 주격' }, makeGrammarChoice('12-1', 'S.R.P') ?? {})).toBe(true);
    expect(compareGrammarAnswers({ pos: '형용사', form: 'V-ing/PP', element: 'M', role: 'pp 명사뒤수식' }, makeGrammarChoice('9',undefined,'p.p.') ?? {})).toBe(true);
    expect(compareGrammarAnswers({ pos: '형용사', form: 'V-ing/PP', role: 'ing 명사뒤수식' }, makeGrammarChoice('9',undefined,'p.p.') ?? {})).toBe(false);
  });
  it('전치사 목적어를 주요 O로 바꾸어 정답 처리하지 않는다', () => {
    expect(compareGrammarAnswers({ pos: '명사', form: '명사', element: 'O', role: '전치사의o' }, makeGrammarChoice('1','O') ?? {})).toBe(false);
  });
});
describe('기타 독립 층', () => {
  it('기본 분석과 기존 층을 덮어쓰지 않고 다음 층을 만든다', () => {
    const ids = ['span::S1::0-3', 'span::S1::0-3::extra-1', 'span::S1::0-3::extra-2'];
    expect(nextExtraOwnerId('S1',[3,0,1,2],ids)).toBe('span::S1::0-3::extra-3');
    expect(ids).toHaveLength(3);
  });
  it('선택 범위가 없으면 기타 층을 만들지 않는다', () => {
    expect(nextExtraOwnerId('S1',[],[])).toBeNull();
  });
});

describe('기타 층의 문장 범위 호환', () => {
  it('복수 기타 층의 번호와 무관하게 원래 범위가 세 번째 항목에 유지된다', () => {
    const first = nextExtraOwnerId('S1',[2,3,4],[]);
    const second = nextExtraOwnerId('S1',[2,3,4],first ? [first] : []);
    expect(first?.split('::')[2]).toBe('2-4');
    expect(second).toBe('span::S1::2-4::extra-2');
  });
});

 describe('세부 문장성분 저장·복원·채점', () => {
  it.each([
    ['I.O', 'O', '간접목적어'], ['D.O', 'O', '직접목적어'],
    ['S.C', 'C', '주격보어'], ['O.C', 'C', '목적격보어'],
    ['전치사의 o', 'O', '전치사의o'], ['to V의 o', 'O', 'to V의o'], ['V-ing의 o', 'O', 'V-ing의o'],
  ] as const)('%s는 정확한 역할을 보존해 복원한다', (selected, base, role) => {
    const choice = makeGrammarChoice('1', selected);
    expect(choice).toMatchObject({ element: base, role });
    expect(grammarSelectedElement(choice ?? {})).toBe(selected);
    const display = selected === 'to V의 o' ? 'toV o' : selected === 'V-ing의 o' ? 'V-ing o' : selected === '전치사의 o' ? '전 o' : selected;
    expect(grammarSummary(choice ?? {})).toContain(display);
    expect(compareGrammarAnswers(choice ?? {}, choice ?? {})).toBe(true);
    expect(compareGrammarAnswers(choice ?? {}, makeGrammarChoice('1', base) ?? {})).toBe(false);
  });
  it('간접·직접목적어와 주격·목적격보어를 구분한다', () => {
    expect(compareGrammarAnswers(makeGrammarChoice('1', 'I.O') ?? {}, makeGrammarChoice('1', 'D.O') ?? {})).toBe(false);
    expect(compareGrammarAnswers(makeGrammarChoice('3', 'S.C') ?? {}, makeGrammarChoice('3', 'O.C') ?? {})).toBe(false);
    expect(makeGrammarChoice('3', 'S.C')).toMatchObject({ element: 'C', role: '형용사(주격보어)' });
  });
});

 describe('12-1 관계대명사의 격', () => {
  it.each(['S.R.P', 'O.R.P'] as const)('%s를 고른 뒤에도 관계사절의 수식 역할은 유지한다', el => {
    const choice = makeGrammarChoice('12-1', el);
    expect(choice).toMatchObject({ element: 'M', role: `관계대명사(${el})` });
    expect(grammarSelectedElement(JSON.parse(JSON.stringify(choice)))).toBe(el);
    expect(grammarSummary(choice ?? {})).toContain(el);
    expect(compareGrammarAnswers(choice ?? {}, choice ?? {})).toBe(true);
  });
  it('격 정보가 없는 예전 정답은 새 주격·목적격 선택을 모두 인정한다', () => {
    const legacy = { pos: '형용사', grammarId: '12-1', form: '접SV', element: 'M', role: '관계대명사' };
    expect(compareGrammarAnswers(legacy, makeGrammarChoice('12-1', 'S.R.P')!)).toBe(true);
    expect(compareGrammarAnswers(legacy, makeGrammarChoice('12-1', 'O.R.P')!)).toBe(true);
    expect(compareGrammarAnswers(legacy, legacy)).toBe(true);
  });
  it('격 선택 없이 완료하거나 일반 목적어·보어로 저장할 수 없다', () => {
    expect(makeGrammarChoice('12-1')).toBeNull();
    expect(makeGrammarChoice('12-1', 'O')).toBeNull();
    expect(makeGrammarChoice('12-1', 'C')).toBeNull();
    expect(compareGrammarAnswers(makeGrammarChoice('12-1', 'S.R.P')!, makeGrammarChoice('12-1', 'O.R.P')!)).toBe(false);
  });
 });

describe('준동사 번호로 완료', () => {
  it.each(['5', '6', '8'])('%s번은 보어·목적어 선택을 강제하지 않는다', id => {
    const choice = makeGrammarChoice(id);
    expect(choice).not.toBeNull();
    expect(grammarSummary(choice!)).not.toContain('보어');
    expect(compareGrammarAnswers(choice!, makeGrammarChoice(id, 'C')!)).toBe(true);
  });
  it('준동사 번호·형태를 다르게 고르면 오답이다', () => {
    expect(compareGrammarAnswers(makeGrammarChoice('5')!, makeGrammarChoice('6')!)).toBe(false);
    expect(compareGrammarAnswers(makeGrammarChoice('9', undefined, 'V-ing')!, makeGrammarChoice('9', undefined, 'p.p.')!)).toBe(false);
  });
});
