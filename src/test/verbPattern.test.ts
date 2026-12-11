import { describe, expect, it } from 'vitest';
import { isVerbPattern, selectVerbPattern } from '@/lib/verbPattern';

describe('동사 문장 형식 선택', () => {
  it.each(['1V', '2V', '3V', '4V', '5V'] as const)('%s는 유효한 단일 문장 형식으로 선택된다', pattern => {
    expect(isVerbPattern(pattern)).toBe(true);
    expect(selectVerbPattern(null, pattern)).toBe(pattern);
    expect(selectVerbPattern(pattern, pattern)).toBeNull();
  });
  it('다른 형식을 고르면 이전 형식을 대체한다', () => {
    expect(selectVerbPattern('1V', '5V')).toBe('5V');
  });
  it('범위 밖 값이나 기존 미입력 기록은 형식으로 오인하지 않는다', () => {
    expect(isVerbPattern('6V')).toBe(false);
    expect(isVerbPattern(undefined)).toBe(false);
    expect(isVerbPattern(null)).toBe(false);
  });
});