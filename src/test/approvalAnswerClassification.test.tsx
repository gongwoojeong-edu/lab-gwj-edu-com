import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { classifyApprovalAnswers, answerKindLabel, currentReviewItems, matchesAnswerFilter, normalizeAnswerFilter, overallAnswerGroup } from '@/lib/approvalAnswerClassification';
import { ApprovalAnswerTabs } from '@/components/teacher/ApprovalAnswerTabs';
import type { ReferentAnswer } from '@/lib/pronounReferents';
const ref: ReferentAnswer = { wordIndex: 0, word: 'He', kind: 'outside', outsideText: 'Tom' };
const base = { english: 'He works, daily.', refs: [ref], master: [ref], marks: [{ markIndex: 0, mark: ',', kind: '부사 콤마' }], key: [{ markIndex: 0, mark: ',', kind: '부사 콤마' }] };

describe('양호함 지시어·문장부호 분류', () => {
  it('원장 정답과 모든 항목이 일치하면 정답이다', () => {
    expect(classifyApprovalAnswers(base)).toEqual({ referents: 'correct', punctuation: 'correct' });
  });
  it('예전 부사 콤마 원장 정답은 새 부사구·부사절 답안을 정답으로 분류한다', () => {
    for (const kind of ['부사구 콤마', '부사절 콤마']) {
      expect(classifyApprovalAnswers({ ...base, marks: [{ ...base.marks[0], kind }] }).punctuation).toBe('correct');
    }
    expect(classifyApprovalAnswers({ ...base, marks: [{ ...base.marks[0], kind: '동격' }] }).punctuation).toBe('wrong');
  });
  it('원장 정답이 AI 정답 판정보다 우선한다', () => {
    expect(classifyApprovalAnswers({ ...base, master: [{ ...ref, outsideText: 'Mary' }], key: [{ ...base.key[0], kind: '동격' }] })).toEqual({ referents: 'wrong', punctuation: 'wrong' });
  });
  it('미제출과 판정 없음은 정답으로 분류하지 않는다', () => {
    expect(classifyApprovalAnswers({ ...base, refs: [], marks: [] })).toEqual({ referents: 'check', punctuation: 'check' });
    expect(classifyApprovalAnswers({ ...base, master: [], key: [] })).toEqual({ referents: 'check', punctuation: 'check' });
  });
  it('대상 없는 문장은 정답과 별도로 분류하고 하이픈은 채점하지 않는다', () => {
    expect(classifyApprovalAnswers({ ...base, english: 'Cats work - daily.', refs: [], master: [], marks: [], key: [] })).toEqual({ referents: 'none', punctuation: 'none' });
  });
  it('원장이 지정한 일반 단어도 지시어 대상에 포함한다', () => {
    const the = { ...ref, word: 'The' };
    expect(classifyApprovalAnswers({ ...base, english: 'The cat works.', refs: [], master: [the] }).referents).toBe('check');
  });
  it('맞는 항목과 틀린 항목이 섞여 있으면 오답이다', () => {
    expect(classifyApprovalAnswers({ ...base, english: 'He works, and she rests.', refs: [ref, { ...ref, wordIndex: 3, word: 'she' }], master: [ref, { ...ref, wordIndex: 3, word: 'she', outsideText: 'Jane' }] }).referents).toBe('wrong');
  });
  it('현재 답안과 원문·앞문장에 해당하는 저장 판정만 사용한다', () => {
    const review = { source_key: JSON.stringify({ english: base.english, context: 'Tom sleeps.', refs: [{ word_index: 0, word: 'He', kind: 'outside', target_index: null, outside_text: 'Tom', non_pronoun_type: null }] }), items: [{ word_index: 0, verdict: 'correct' }] };
    expect(classifyApprovalAnswers({ ...base, master: [], referentReview: review, context: 'Tom sleeps.' }).referents).toBe('correct');
    expect(classifyApprovalAnswers({ ...base, master: [], referentReview: review, context: 'Jane sleeps.' }).referents).toBe('check');
    expect(classifyApprovalAnswers({ ...base, master: [], refs: [{ ...ref, outsideText: 'Jane' }], referentReview: review, context: 'Tom sleeps.' }).referents).toBe('check');
    expect(currentReviewItems(review, 'referents', 'He rests.', [ref], [], 'Tom sleeps.')).toEqual([]);
  });
  it('문장부호 저장 판정도 원장 정답·학생 선택 변경 시 사용하지 않는다', () => {
    const review = { source_key: JSON.stringify({ english: base.english, answers: base.marks, key: [] }), items: [{ mark_index: 0, verdict: 'wrong' }] };
    expect(classifyApprovalAnswers({ ...base, key: [], punctuationReview: review }).punctuation).toBe('wrong');
    expect(classifyApprovalAnswers({ ...base, key: [], marks: [{ ...base.marks[0], kind: '동격' }], punctuationReview: review }).punctuation).toBe('check');
  });
  it('판단 불가는 확인 필요, 원문 없을 때도 자동 정답 처리를 하지 않는다', () => {
    const review = { source_key: JSON.stringify({ english: base.english, answers: base.marks, key: [] }), items: [{ mark_index: 0, verdict: 'uncertain' }] };
    expect(classifyApprovalAnswers({ ...base, key: [], punctuationReview: review }).punctuation).toBe('check');
    expect(classifyApprovalAnswers({ ...base, english: '' })).toEqual({ referents: 'check', punctuation: 'check' });
  });
  it('한쪽에 대상이 없어도 다른 쪽이 틀리면 오답함에 들어간다', () => {
    const value = { referents: 'wrong' as const, punctuation: 'none' as const };
    expect(overallAnswerGroup(value)).toBe('wrong');
    expect(matchesAnswerFilter(value, 'ready')).toBe(false);
    expect(matchesAnswerFilter(value, 'review')).toBe(true);
  });
  it('대상 없음은 둘 다 없을 때만, 정답은 틀림·확인 필요가 없을 때만이다', () => {
    expect(overallAnswerGroup({ referents: 'none', punctuation: 'none' })).toBe('none');
    expect(overallAnswerGroup({ referents: 'correct', punctuation: 'none' })).toBe('correct');
    expect(overallAnswerGroup({ referents: 'correct', punctuation: 'check' })).toBe('check');
    expect(overallAnswerGroup({ referents: 'check', punctuation: 'wrong' })).toBe('wrong');
    expect(matchesAnswerFilter(undefined, 'ready')).toBe(false);
    expect(matchesAnswerFilter(undefined, 'all')).toBe(true);
    expect(answerKindLabel('문장부호', 'none')).toBe('문장부호 없음');
  });
  it('분류 탭은 종합 건수를 표시하고 선택 값을 전달한다', () => {
    const onChange = vi.fn();
    render(<ApprovalAnswerTabs label="지시어·문장부호" values={[{ referents: 'correct', punctuation: 'none' }, { referents: 'wrong', punctuation: 'none' }]} value="all" onChange={onChange} />);
    fireEvent.mouseDown(screen.getByRole('tab', { name: '검토필요 1' }), { button: 0, ctrlKey: false });
    expect(onChange).toHaveBeenCalledWith('review');
    expect(screen.getByRole('tab', { name: '승인가능 1' })).toBeVisible();
    expect(screen.getAllByRole('tab')).toHaveLength(3);
  });
  it('정답과 대상 없음의 모든 조합은 승인가능이다', () => {
    for (const referents of ['correct', 'none'] as const) {
      for (const punctuation of ['correct', 'none'] as const) {
        expect(matchesAnswerFilter({ referents, punctuation }, 'ready')).toBe(true);
        expect(matchesAnswerFilter({ referents, punctuation }, 'review')).toBe(false);
      }
    }
  });
  it('오답과 미판정은 어느 쪽에 있어도 검토필요이다', () => {
    for (const status of ['wrong', 'check'] as const) {
      for (const value of [{ referents: status, punctuation: 'none' as const }, { referents: 'correct' as const, punctuation: status }]) {
        expect(matchesAnswerFilter(value, 'review')).toBe(true);
        expect(matchesAnswerFilter(value, 'ready')).toBe(false);
      }
    }
  });
  it('기존 분류 주소도 새 분류로 해석한다', () => {
    expect(normalizeAnswerFilter('none')).toBe('ready');
    expect(normalizeAnswerFilter('correct')).toBe('ready');
    expect(normalizeAnswerFilter('wrong')).toBe('review');
    expect(normalizeAnswerFilter('check')).toBe('review');
    expect(normalizeAnswerFilter(null)).toBe('all');
  });
});
