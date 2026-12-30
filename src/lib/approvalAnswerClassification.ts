import { referentCandidates, referentReviewStatus, splitWords, isAnswerComplete, type ReferentAnswer } from './pronounReferents';
import { PUNCTUATION_KINDS, punctuationKindMatchesKey, scanPunctuation, type PunctuationAnswer } from './punctuationMarks';

export type AnswerGroup = 'correct' | 'wrong' | 'check' | 'none';
export type AnswerFilter = 'all' | 'ready' | 'review';
export type AnswerClassification = { referents: AnswerGroup; punctuation: AnswerGroup };
export const ANSWER_FILTER_LABELS: Record<AnswerGroup | AnswerFilter, string> = { all: '전체', ready: '승인가능', review: '검토필요', wrong: '오답', correct: '정답', check: '확인 필요', none: '대상 없음' };
export const ANSWER_FILTERS: AnswerFilter[] = ['all', 'ready', 'review'];
export function normalizeAnswerFilter(value: string | null): AnswerFilter {
  if (value === 'ready' || value === 'correct' || value === 'none') return 'ready';
  if (value === 'review' || value === 'wrong' || value === 'check') return 'review';
  return 'all';
}
export type StoredAnswerReview = { source_key: string; items: unknown };

function summarize(statuses: Exclude<AnswerGroup, 'none'>[]): AnswerGroup {
  if (!statuses.length) return 'none';
  if (statuses.includes('wrong')) return 'wrong';
  return statuses.every(s => s === 'correct') ? 'correct' : 'check';
}
const refShape = (a: ReferentAnswer) => [a.wordIndex, a.word, a.kind, a.targetIndex ?? null, a.outsideText ?? null, a.nonPronounType ?? null];
const markShape = (a: PunctuationAnswer) => [a.markIndex, a.mark, a.kind];
const same = (a: unknown[][], b: unknown[][]) => JSON.stringify(a.sort((x, y) => Number(x[0]) - Number(y[0]))) === JSON.stringify(b.sort((x, y) => Number(x[0]) - Number(y[0])));

/** Only reuse a saved judgment for this exact sentence, answers and context/key. No paid model calls. */
export function currentReviewItems(review: StoredAnswerReview | undefined, type: 'referents' | 'punctuation', english: string, answers: ReferentAnswer[] | PunctuationAnswer[], key: PunctuationAnswer[] = [], context = ''): Record<string, unknown>[] {
  if (!review) return [];
  try {
    const source = JSON.parse(review.source_key);
    if (source.english !== english.trim()) return [];
    if (type === 'referents') {
      if (source.context !== context || !Array.isArray(source.refs)) return [];
      const saved = source.refs.map((r: any) => [r.word_index, r.word, r.kind, r.target_index ?? null, r.outside_text ?? null, r.non_pronoun_type ?? null]);
      if (!same(saved, (answers as ReferentAnswer[]).map(refShape))) return [];
    } else {
      if (!Array.isArray(source.answers) || !Array.isArray(source.key)) return [];
      if (!same(source.answers.map(markShape), (answers as PunctuationAnswer[]).map(markShape)) || !same(source.key.map(markShape), key.map(markShape))) return [];
    }
    return Array.isArray(review.items) ? review.items.filter(x => x && typeof x === 'object') as Record<string, unknown>[] : [];
  } catch { return []; }
}

export function classifyApprovalAnswers(input: {
  english: string; refs: ReferentAnswer[]; master: ReferentAnswer[];
  marks: PunctuationAnswer[]; key: PunctuationAnswer[];
  referentReview?: StoredAnswerReview; punctuationReview?: StoredAnswerReview; context?: string;
}): AnswerClassification {
  const { english, refs, master, marks, key } = input;
  if (!english.trim()) return { referents: 'check', punctuation: 'check' };
  const words = splitWords(english);
  const valid = (a: ReferentAnswer) => words[a.wordIndex]?.toLowerCase() === a.word.toLowerCase();
  const validRefs = refs.filter(valid), validMaster = master.filter(valid);
  const refAi = currentReviewItems(input.referentReview, 'referents', english, refs, [], input.context ?? '');
  const referents = summarize(referentCandidates(english, [...validMaster, ...validRefs].map(a => a.wordIndex)).map(c => {
    const answer = validRefs.find(a => a.wordIndex === c.index);
    if (!isAnswerComplete(answer)) return 'check';
    const verdict = refAi.find(a => a.word_index === c.index)?.verdict;
    return referentReviewStatus(answer, validMaster.find(a => a.wordIndex === c.index), verdict === 'wrong' || verdict === 'correct' ? verdict : 'uncertain');
  }));
  const markAi = currentReviewItems(input.punctuationReview, 'punctuation', english, marks, key);
  const punctuation = summarize(scanPunctuation(english).filter(t => t.mark !== '-').map(t => {
    const matches = (a: PunctuationAnswer) => a.markIndex === t.markIndex && a.mark === t.mark;
    const answer = marks.find(matches), masterAnswer = key.find(matches);
    if (!answer || !PUNCTUATION_KINDS[t.mark].includes(answer.kind)) return 'check';
    if (masterAnswer && PUNCTUATION_KINDS[t.mark].includes(masterAnswer.kind)) return punctuationKindMatchesKey(answer.kind, masterAnswer.kind) ? 'correct' : 'wrong';
    const verdict = markAi.find(a => a.mark_index === t.markIndex)?.verdict;
    return verdict === 'correct' || verdict === 'wrong' ? verdict : 'check';
  }));
  return { referents, punctuation };
}

/** One combined group per submission, so a "no targets" sentence never hides a wrong answer of the other kind. */
export function overallAnswerGroup(value: AnswerClassification): AnswerGroup {
  const groups = [value.referents, value.punctuation];
  if (groups.includes('wrong')) return 'wrong';
  if (groups.includes('check')) return 'check';
  return groups.includes('correct') ? 'correct' : 'none';
}

export function answerKindLabel(kind: '지시어' | '문장부호', group: AnswerGroup): string {
  return group === 'none' ? `${kind} 없음` : `${kind} ${ANSWER_FILTER_LABELS[group]}`;
}

/** openCopySuspect: 학생이 해석 과정 질문에 답하기 전의 복붙 의심 제출은 승인가능에 넣지 않는다. */
export function matchesAnswerFilter(value: AnswerClassification | undefined, filter: AnswerFilter, openCopySuspect = false): boolean {
  if (filter === 'all') return true;
  if (!value) return false;
  if (openCopySuspect) return filter === 'review';
  const group = overallAnswerGroup(value);
  return filter === 'ready' ? group === 'correct' || group === 'none' : group === 'wrong' || group === 'check';
}
