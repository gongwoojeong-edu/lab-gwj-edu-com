import { supabase } from '@/integrations/supabase/client';
import { fetchAllPages, fetchInChunks } from './paginatedQuery';
import { classifyApprovalAnswers, type AnswerClassification } from './approvalAnswerClassification';
import type { ReferentAnswer, ReferentKind } from './pronounReferents';
import type { PunctuationAnswer } from './punctuationMarks';

type Target = { id: string; user_id: string; sentence_id: string; english?: string | null };
export async function fetchApprovalAnswerClassifications(targets: Target[]): Promise<Record<string, AnswerClassification>> {
  if (!targets.length) return {};
  const codes = targets.map(t => t.sentence_id), users = targets.map(t => t.user_id), ids = targets.map(t => t.id);
  const roles = await fetchAllPages((from, to) => supabase.from('user_roles').select('user_id').eq('role', 'admin').order('user_id').range(from, to));
  const admins = new Set(roles.map(r => r.user_id));
  const allUsers = [...users, ...admins];
  const [refs, marks, refReviews, markReviews, passages] = await Promise.all([
    fetchInChunks(codes, part => fetchInChunks(allUsers, userPart => fetchAllPages((from, to) => supabase.from('pronoun_referents').select('user_id,sentence_id,word_index,word,kind,target_index,outside_text,non_pronoun_type').in('sentence_id', part).in('user_id', userPart).order('sentence_id').order('word_index').order('user_id').range(from, to)))),
    fetchInChunks(codes, part => fetchInChunks(allUsers, userPart => fetchAllPages((from, to) => supabase.from('punctuation_marks').select('user_id,sentence_id,mark_index,mark,kind').in('sentence_id', part).in('user_id', userPart).order('sentence_id').order('mark_index').order('user_id').range(from, to)))),
    fetchInChunks(ids, part => fetchAllPages((from, to) => supabase.from('pronoun_referent_ai_reviews').select('approval_id,source_key,items').in('approval_id', part).order('approval_id').range(from, to))),
    fetchInChunks(ids, part => fetchAllPages((from, to) => supabase.from('punctuation_ai_reviews').select('approval_id,source_key,items').in('approval_id', part).order('approval_id').range(from, to))),
    fetchInChunks(codes, part => fetchAllPages((from, to) => supabase.from('textbook_passages').select('code,unit_id,passage_no').in('code', part).order('id').range(from, to))),
  ]);
  const unitIds = passages.map(p => p.unit_id).filter(Boolean);
  const contextPassages = await fetchInChunks(unitIds, part => fetchAllPages((from, to) => supabase.from('textbook_passages').select('code,unit_id,passage_no,english').in('unit_id', part).order('passage_no').order('id').range(from, to)));
  const refAnswer = (r: typeof refs[number]): ReferentAnswer => ({ wordIndex: r.word_index, word: r.word, kind: r.kind as ReferentKind, targetIndex: r.target_index, outsideText: r.outside_text, nonPronounType: r.non_pronoun_type });
  const markAnswer = (r: typeof marks[number]): PunctuationAnswer => ({ markIndex: r.mark_index, mark: r.mark, kind: r.kind });
  const out: Record<string, AnswerClassification> = {};
  for (const t of targets) {
    const passage = passages.find(p => p.code === t.sentence_id);
    const context = passage?.passage_no == null ? '' : contextPassages.filter(p => p.unit_id === passage.unit_id && p.passage_no < passage.passage_no).sort((a, b) => b.passage_no - a.passage_no).slice(0, 3).reverse().map(p => p.english).join(' ');
    const master: ReferentAnswer[] = [];
    for (const r of refs.filter(r => r.sentence_id === t.sentence_id && admins.has(r.user_id))) if (!master.some(a => a.wordIndex === r.word_index)) master.push(refAnswer(r));
    const key: PunctuationAnswer[] = [];
    for (const r of marks.filter(r => r.sentence_id === t.sentence_id && admins.has(r.user_id))) if (!key.some(k => k.markIndex === r.mark_index && k.mark === r.mark)) key.push(markAnswer(r));
    out[t.id] = classifyApprovalAnswers({ english: t.english ?? '', context,
      refs: refs.filter(r => r.sentence_id === t.sentence_id && r.user_id === t.user_id).map(refAnswer), master,
      marks: marks.filter(r => r.sentence_id === t.sentence_id && r.user_id === t.user_id).map(markAnswer), key,
      referentReview: refReviews.find(r => r.approval_id === t.id), punctuationReview: markReviews.find(r => r.approval_id === t.id),
    });
  }
  return out;
}
