import { describe, expect, it } from 'vitest';
import { SHAPE_OPTION_GROUPS, elementaryOptionsRequired, readShapeOptions, shapeOptionsComplete } from '@/lib/elementaryShapeOptions';

describe('초등저학년 도형 의무 옵션', () => {
  it('네모는 왼쪽 1·2·3과 오른쪽 s·x를 모두 요구한다', () => {
    expect(SHAPE_OPTION_GROUPS.S.map(g => g.values)).toEqual([['1', '2', '3'], ['s', 'x']]);
    expect(shapeOptionsComplete('S', { person: '1' })).toBe(false);
    expect(shapeOptionsComplete('S', { ending: 'x' })).toBe(false);
    expect(shapeOptionsComplete('S', { person: '3', ending: 'x' })).toBe(true);
    expect(shapeOptionsComplete('S', { person: '4', ending: 's' })).toBe(false);
  });
  it('동그라미는 오른쪽 s·x를 요구한다', () => {
    expect(SHAPE_OPTION_GROUPS.V[0].values).toEqual(['s', 'x']);
    expect(shapeOptionsComplete('V', {})).toBe(false);
    expect(shapeOptionsComplete('V', { ending: 's' })).toBe(true);
  });
  it('세모는 왼쪽 a·an·the·x와 오른쪽 s·x를 모두 요구한다', () => {
    expect(SHAPE_OPTION_GROUPS.O.map(g => g.values)).toEqual([['a', 'an', 'the', 'x'], ['s', 'x']]);
    expect(shapeOptionsComplete('O', { article: 'an' })).toBe(false);
    expect(shapeOptionsComplete('O', { article: 'the', ending: 'x' })).toBe(true);
  });
  it('역삼각형은 = 또는 파란 하트를 요구한다', () => {
    expect(SHAPE_OPTION_GROUPS.C[0].values).toEqual(['=', '💙']);
    expect(shapeOptionsComplete('C', {})).toBe(false);
    expect(shapeOptionsComplete('C', { complement: '=' })).toBe(true);
    expect(shapeOptionsComplete('C', { complement: '💙' })).toBe(true);
  });
  it('괄호에는 새 필수 옵션이 없으며 초저학년 과정에만 적용한다', () => {
    expect(shapeOptionsComplete('M', {})).toBe(true);
    expect(elementaryOptionsRequired('L01')).toBe(true);
    expect(elementaryOptionsRequired('L02')).toBe(false);
    expect(elementaryOptionsRequired('L08')).toBe(false);
  });
  it('저장 후 읽어도 선택 값과 미입력 상태가 보존된다', () => {
    const saved = JSON.stringify({ person: '2', article: 'a', ending: 'x', complement: '💙' });
    expect(readShapeOptions(JSON.parse(saved))).toEqual({ person: '2', article: 'a', ending: 'x', complement: '💙' });
    expect(shapeOptionsComplete('S', readShapeOptions(undefined))).toBe(false);
  });
});