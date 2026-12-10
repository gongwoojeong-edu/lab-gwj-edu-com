import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GrammarTablePanel } from '@/components/analyzer/GrammarTablePanel';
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
  it('9번은 분사 형태 선택 후 보어로 저장한다', () => {
    const commit = vi.fn();
    render(<GrammarTablePanel pos="형용사" progress={{ pos: '형용사' }} onCommit={commit} />);
    fireEvent.click(screen.getByRole('button', { name: '9 V-ing / p.p.' }));
    fireEvent.click(screen.getByRole('button', { name: 'p.p.' }));
    expect(commit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'C 보어' }));
    expect(commit).toHaveBeenCalledExactlyOnceWith({ grammarId: '9', pos: '형용사', form: 'V-ing/PP', role: 'p.p.', element: 'C' });
  });
});
