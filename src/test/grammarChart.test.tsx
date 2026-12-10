import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GrammarChart } from '@/components/analyzer/GrammarChart';
afterEach(cleanup);
describe('전체 어법표 직접 선택', () => {
  it('기존 명사 분석에서 11-2와 O를 선택하면 완성된 선택만 저장한다', () => {
    const onCommit = vi.fn();
    render(<GrammarChart progress={{ pos: '명사', grammarId: '1', element: 'S', role: '주어' }} onCommit={onCommit} onVerbSelect={vi.fn()} verbPanel={null} />);
    fireEvent.click(screen.getByRole('button', { name: '11-2 whether/if' }));
    expect(onCommit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'O 목적어' }));
    expect(onCommit).toHaveBeenCalledExactlyOnceWith({ grammarId: '11-2', pos: '명사', form: '접SV', element: 'O', role: 'whether/if(목적어)' });
  });
  it('명사에서 부사 13-5로 직접 바꾸면 품사와 어법을 함께 저장한다', () => {
    const onCommit = vi.fn();
    render(<GrammarChart progress={{ pos: '명사', grammarId: '1', element: 'S', role: '주어' }} onCommit={onCommit} onVerbSelect={vi.fn()} verbPanel={null} />);
    fireEvent.click(screen.getByRole('button', { name: '13-5 접SV 조건' }));
    expect(onCommit).toHaveBeenCalledExactlyOnceWith({ grammarId: '13-5', pos: '부사', form: '접SV', element: undefined, role: '조건' });
  });
  it('9번 형태를 고른 뒤 C를 선택해야 저장한다', () => {
    const onCommit = vi.fn();
    render(<GrammarChart progress={{}} onCommit={onCommit} onVerbSelect={vi.fn()} verbPanel={null} />);
    fireEvent.click(screen.getByRole('button', { name: '9 V-ing / p.p.' }));
    fireEvent.click(screen.getByRole('button', { name: 'p.p.' }));
    expect(onCommit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'C 보어' }));
    expect(onCommit).toHaveBeenCalledExactlyOnceWith({ grammarId: '9', pos: '형용사', form: 'V-ing/PP', element: 'C', role: 'p.p.' });
  });
});