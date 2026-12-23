import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GrammarTablePanel } from '@/components/analyzer/GrammarTablePanel';
import { AnalysisPanel } from '@/components/analyzer/AnalysisPanel';
afterEach(cleanup);
describe('단계별 어법 선택 저장', () => {
  it('11-2를 고르기만 하면 저장하지 않고 O 선택 시 한 번 저장한다', () => {
    const commit = vi.fn();
    render(<GrammarTablePanel pos="명사" progress={{ pos: '명사' }} onCommit={commit} />);
    fireEvent.click(screen.getByRole('button', { name: '11-2 whether/if' }));
    expect(commit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'O 목적어' }));
    expect(commit).toHaveBeenCalledExactlyOnceWith({ grammarId: '11-2', pos: '명사', form: '접SV', element: 'O', role: 'whether/if(목적어)' });
  });
  it('부사 시간절은 주요 성분 선택 없이 저장한다', () => {
    const commit = vi.fn();
    render(<GrammarTablePanel pos="부사" progress={{ pos: '부사' }} onCommit={commit} />);
    fireEvent.click(screen.getByRole('button', { name: '13-1 접SV 시간' }));
    expect(commit).toHaveBeenCalledExactlyOnceWith({ grammarId: '13-1', pos: '부사', form: '접SV', role: '시간', element: undefined });
  });
  it('이전 that 목적어를 불러온 뒤 C로 수정해도 위치를 유지한다', () => {
    const commit = vi.fn();
    render(<GrammarTablePanel pos="명사" progress={{ pos: '명사', form: '접SV', role: 'that(목적어)', element: 'O' }} onCommit={commit} />);
    expect(commit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'C 보어' }));
    expect(commit).toHaveBeenCalledExactlyOnceWith({ grammarId: '11-1', pos: '명사', form: '접SV', role: 'that(보어)', element: 'C' });
  });
  it('9번은 분사 형태로 완료하고 보어는 선택적으로 추가한다', () => {
    const commit = vi.fn();
    render(<GrammarTablePanel pos="형용사" progress={{ pos: '형용사' }} onCommit={commit} />);
    fireEvent.click(screen.getByRole('button', { name: '9 V-ing / p.p.' }));
    fireEvent.click(screen.getByRole('button', { name: 'p.p.' }));
    expect(commit).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ grammarId: '9', element: 'M' }));
    fireEvent.click(screen.getByText('문장성분 추가 (선택)'));
    fireEvent.click(screen.getByRole('button', { name: 'C 보어' }));
    expect(commit).toHaveBeenLastCalledWith({ grammarId: '9', pos: '형용사', form: 'V-ing/PP', role: 'p.p.', element: 'C' });
  });
});
describe('선택표 기타 버튼', () => {
  it('기타 분석 추가는 기존 품사를 바꾸지 않고 별도 층을 추가한다', () => {
    const onPosChange = vi.fn();
    const onExtraAdd = vi.fn();
    const noop = () => {};
    render(
      <AnalysisPanel
        selectedWord="and"
        selectionId="w1"
        onExtraAdd={onExtraAdd}
        onGrammarCommit={vi.fn()}
        answer={null}
        pos="명사"
        posStatus="correct"
        onPosChange={onPosChange}
        noun={{ form: '명사', element: 'S', role: '주어', formStatus: 'correct', elementStatus: 'correct', roleStatus: 'correct' }}
        onNounFormChange={noop}
        onNounElementChange={noop}
        onNounRoleChange={noop}
        onNounElementRole={noop}
        adj={{ form: null, element: null, role: null, formStatus: 'idle', elementStatus: 'idle', roleStatus: 'idle' }}
        onAdjFormChange={noop}
        onAdjElementChange={noop}
        onAdjRoleChange={noop}
        onAdjElementRole={noop}
        adv={{ form: null, subtype: null, role: null, formStatus: 'idle', subtypeStatus: 'idle', roleStatus: 'idle' }}
        onAdvFormChange={noop}
        onAdvSubtypeChange={noop}
        onAdvRoleChange={noop}
        etc={{ kind: null, role: null, kindStatus: 'idle', roleStatus: 'idle' }}
        onEtcKindChange={noop}
        onEtcRoleChange={noop}
        verb={{ number: null, tense: null, aspect: [], voice: false, proVerb: false, confirmStatus: 'idle' }}
        onVerbToggleNumber={noop}
        onVerbToggleTense={noop}
        onVerbToggleAspect={noop}
        onVerbToggleVoice={noop}
        onVerbToggleProVerb={noop}
        onVerbConfirm={noop}
      />,
    );
    // 단어를 고르면 선택표가 팝업 없이 패널 안에 바로 펼쳐진다 (원문을 가리지 않음).
    expect(screen.getByRole('group', { name: '1) 어법테이블 선택' })).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '3) 기타 분석' }));
    expect(onExtraAdd).toHaveBeenCalledTimes(1);
    expect(onPosChange).not.toHaveBeenCalled();
  });
  it('기타 패널에 비교·의문문·감탄문·명령문·접속·가정법·도치/생략/동격·삽입·부연 항목이 모두 표시된다', () => {
    const onEtcCommit = vi.fn();
    const noop = () => {};
    render(
      <AnalysisPanel
        selectedWord="than"
        selectionId="span::s1::0-0::extra-1"
        answer={null}
        pos="기타"
        posStatus="correct"
        onPosChange={noop}
        noun={{ form: null, element: null, role: null, formStatus: 'idle', elementStatus: 'idle', roleStatus: 'idle' }}
        onNounFormChange={noop}
        onNounElementChange={noop}
        onNounRoleChange={noop}
        onNounElementRole={noop}
        adj={{ form: null, element: null, role: null, formStatus: 'idle', elementStatus: 'idle', roleStatus: 'idle' }}
        onAdjFormChange={noop}
        onAdjElementChange={noop}
        onAdjRoleChange={noop}
        onAdjElementRole={noop}
        adv={{ form: null, subtype: null, role: null, formStatus: 'idle', subtypeStatus: 'idle', roleStatus: 'idle' }}
        onAdvFormChange={noop}
        onAdvSubtypeChange={noop}
        onAdvRoleChange={noop}
        etc={{ kind: null, role: null, kindStatus: 'idle', roleStatus: 'idle' }}
        onEtcKindChange={noop}
        onEtcRoleChange={noop}
        onEtcCommit={onEtcCommit}
        verb={{ number: null, tense: null, aspect: [], voice: false, proVerb: false, confirmStatus: 'idle' }}
        onVerbToggleNumber={noop}
        onVerbToggleTense={noop}
        onVerbToggleAspect={noop}
        onVerbToggleVoice={noop}
        onVerbToggleProVerb={noop}
        onVerbConfirm={noop}
      />,
    );
    for (const label of ['비교급', '의문대명사', 'What 감탄', '긍정명령', '병렬', '혼합가정법', '도치', '어구 삽입', '부연 설명']) {
      expect(screen.getByRole('button', { name: label })).toBeTruthy();
    }
    fireEvent.click(screen.getByRole('button', { name: '비교급' }));
    expect(onEtcCommit).toHaveBeenCalledExactlyOnceWith('비교', '비교급');
  });
});

describe('세부 성분 선택 전달', () => {
  it.each([
    ['I.O 간접목적어', '간접목적어'], ['D.O 직접목적어', '직접목적어'],
    ['S.C 주격보어', '주격보어'], ['O.C 목적격보어', '목적격보어'],
    ['전치사의 o', '전치사의o'], ['to V의 o', 'to V의o'], ['V-ing의 o', 'V-ing의o'],
  ])('%s 선택은 구체적인 역할로 저장한다', (button, role) => {
    const onCommit = vi.fn();
    render(<GrammarTablePanel chart initialId="1" pos="명사" progress={{}} onCommit={onCommit} />);
    fireEvent.click(screen.getByRole('button', { name: button }));
    expect(onCommit).toHaveBeenCalledWith(expect.objectContaining({ grammarId: '1', role }));
  });
});

describe('12-1 격 선택 화면', () => {
  it.each([false, true])('관계사절 성분 대신 주격·목적격을 선택한다 (인라인: %s)', chart => {
    const onCommit = vi.fn();
    render(<GrammarTablePanel chart={chart} initialId="12-1" pos="형용사" progress={{}} onCommit={onCommit} />);
    expect(screen.queryByRole('button', { name: 'C 보어' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '수식으로 완료' })).not.toBeInTheDocument();
    expect(onCommit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'O.R.P (목적격)' }));
    expect(onCommit).toHaveBeenCalledExactlyOnceWith({ grammarId: '12-1', pos: '형용사', form: '접SV', element: 'M', role: '관계대명사(O.R.P)' });
  });
});
