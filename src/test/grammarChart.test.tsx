import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GrammarChart } from '@/components/analyzer/GrammarChart';
afterEach(cleanup);
describe('전체 어법표 직접 선택', () => {
  it('명사 어법 뒤 성분 없음을 고르면 뼈대 성분 없이 저장한다', () => {
    const onCommit = vi.fn();
    render(<GrammarChart allowNoElement progress={{}} onCommit={onCommit} onVerbSelect={vi.fn()} verbPanel={null} />);
    fireEvent.click(screen.getByRole('button', { name: '1 명사' }));
    fireEvent.click(screen.getByRole('button', { name: '성분 없음' }));
    expect(onCommit).toHaveBeenCalledExactlyOnceWith({ grammarId: '1', pos: '명사', form: '명사', element: undefined, role: '명사 · 성분 없음' });
  });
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
  it('9번은 형태 선택만으로 번호 분석을 완료하고 보어는 선택 추가다', () => {
    const onCommit = vi.fn();
    render(<GrammarChart progress={{}} onCommit={onCommit} onVerbSelect={vi.fn()} verbPanel={null} />);
    fireEvent.click(screen.getByRole('button', { name: '9 V-ing / p.p.' }));
    fireEvent.click(screen.getByRole('button', { name: 'p.p.' }));
    expect(onCommit).toHaveBeenCalledExactlyOnceWith({ grammarId: '9', pos: '형용사', form: 'V-ing/PP', element: 'M', role: 'p.p.' });
    fireEvent.click(screen.getByText('문장성분 추가 (선택)'));
    fireEvent.click(screen.getByRole('button', { name: 'C 보어' }));
    expect(onCommit).toHaveBeenLastCalledWith({ grammarId: '9', pos: '형용사', form: 'V-ing/PP', element: 'C', role: 'p.p.' });
  });
  it('문장성분 단계는 항상 보이고, 수식어·동사에서는 고를 수 없다', () => {
    const onCommit = vi.fn();
    render(<GrammarChart progress={{}} onCommit={onCommit} onVerbSelect={vi.fn()} verbPanel={null} />);
    expect(screen.getByText(/2\) 문장성분 선택/)).toBeTruthy();
    for (const name of ['S 주어', 'V 동사', 'O 목적어', 'C 보어']) expect(screen.getByRole('button', { name })).toHaveProperty('disabled', true);
    fireEvent.click(screen.getByRole('button', { name: '1 명사' }));
    expect(screen.getByRole('button', { name: 'S 주어' })).toHaveProperty('disabled', false);
    expect(screen.getByRole('button', { name: 'V 동사' })).toHaveProperty('disabled', true);
    fireEvent.click(screen.getByRole('button', { name: '4 부사' }));
    expect(screen.getByRole('button', { name: 'S 주어' })).toHaveProperty('disabled', true);
    fireEvent.click(screen.getByRole('button', { name: '동사 선택' }));
    expect(screen.getByRole('button', { name: 'V 동사' }).getAttribute('aria-pressed')).toBe('true');
  });
  it('확인 버튼은 선택이 끝나야 눌리고, 누르면 표를 접는다', () => {
    const onConfirm = vi.fn();
    const { rerender } = render(<GrammarChart progress={{}} onCommit={vi.fn()} onVerbSelect={vi.fn()} verbPanel={null} onConfirm={onConfirm} />);
    expect(screen.getByRole('button', { name: '확인' })).toHaveProperty('disabled', true);
    rerender(<GrammarChart progress={{ pos: '명사', grammarId: '11-2', form: '접SV', element: 'O', role: 'whether/if(목적어)' }} onCommit={vi.fn()} onVerbSelect={vi.fn()} verbPanel={null} onConfirm={onConfirm} />);
    fireEvent.click(screen.getByRole('button', { name: '11-2 whether/if' }));
    expect(screen.getByRole('status').textContent).toBe('✓ 선택됨: 11-2 whether/if · O 목적어');
    fireEvent.click(screen.getByRole('button', { name: '확인' }));
    expect(onConfirm).toHaveBeenCalledOnce();
  });
});

it.each(['5','6','8'])('%s번은 성분 선택 없이 저장한다', id => {
  const onCommit = vi.fn();
  render(<GrammarChart progress={{}} onCommit={onCommit} onVerbSelect={vi.fn()} verbPanel={null} />);
  const name = id === '8' ? '8 V-ing' : `${id} to V`;
  fireEvent.click(screen.getByRole('button', { name }));
  expect(onCommit).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ grammarId: id }));
});
