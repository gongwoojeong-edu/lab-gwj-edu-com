// 워크북 인쇄용: 학생의 틀린 지시어·문장부호를 한 번에 읽어 문장별 굵게 표시 정보로 만든다.
import { supabase } from "@/integrations/supabase/client";
import type { ReferentAnswer, ReferentKind } from "./pronounReferents";
import type { PunctuationAnswer } from "./punctuationMarks";
import { wrongPunctuationCharIndices, wrongReferentWordIndices, type ReferentVerdict, type WorkbookEmphasis } from "./workbookEmphasisMeta";

const CHUNK = 50;

export async function fetchWorkbookEmphasis(studentId: string, passages: { code: string; english?: string | null }[]): Promise<Map<string, WorkbookEmphasis>> {
  const out = new Map<string, WorkbookEmphasis>();
  const english = new Map(passages.filter((p) => (p.english ?? "").trim()).map((p) => [p.code, p.english as string]));
  const codes = [...english.keys()];
  if (!codes.length) return out;
  const { data: roles, error: rolesError } = await supabase.from("user_roles").select("user_id").eq("role", "admin");
  if (rolesError) throw rolesError;
  const admins = new Set(((roles ?? []) as { user_id: string }[]).map((r) => r.user_id));
  const users = [...new Set([studentId, ...admins])];

  const refs = new Map<string, ReferentAnswer[]>();
  const master = new Map<string, Map<number, ReferentAnswer>>();
  const verdicts = new Map<string, Map<number, ReferentVerdict>>();
  const marks = new Map<string, PunctuationAnswer[]>();
  const key = new Map<string, PunctuationAnswer[]>();
  const punctuationAi = new Map<string, { mark_index: number; verdict: "correct" | "wrong" | "uncertain" }[]>();
  const list = <T,>(map: Map<string, T[]>, id: string) => { if (!map.has(id)) map.set(id, []); return map.get(id)!; };

  for (let i = 0; i < codes.length; i += CHUNK) {
    const part = codes.slice(i, i + CHUNK);
    const [r, a, p, pa] = await Promise.all([
      supabase.from("pronoun_referents").select("user_id, sentence_id, word_index, word, kind, target_index, outside_text, non_pronoun_type")
        .in("sentence_id", part).in("user_id", users).order("word_index").order("user_id"),
      supabase.from("pronoun_referent_ai_reviews").select("sentence_id, items, reviewed_at")
        .eq("user_id", studentId).in("sentence_id", part).order("reviewed_at", { ascending: true }),
      supabase.from("punctuation_marks").select("user_id, sentence_id, mark_index, mark, kind")
        .in("sentence_id", part).in("user_id", users).order("mark_index").order("user_id"),
      supabase.from("punctuation_ai_reviews").select("sentence_id, items, reviewed_at")
        .eq("user_id", studentId).in("sentence_id", part).order("reviewed_at", { ascending: true }),
    ]);
    if (r.error) throw r.error;
    if (a.error) throw a.error;
    if (p.error) throw p.error;
    if (pa.error) throw pa.error;
    for (const row of r.data ?? []) {
      const answer: ReferentAnswer = { wordIndex: row.word_index, word: row.word, kind: row.kind as ReferentKind, targetIndex: row.target_index, outsideText: row.outside_text, nonPronounType: row.non_pronoun_type };
      if (row.user_id === studentId) list(refs, row.sentence_id).push(answer);
      if (admins.has(row.user_id)) {
        if (!master.has(row.sentence_id)) master.set(row.sentence_id, new Map());
        const m = master.get(row.sentence_id)!;
        if (!m.has(answer.wordIndex)) m.set(answer.wordIndex, answer);
      }
    }
    // 가장 최근 판정이 남도록 오래된 것부터 덮어쓴다.
    for (const row of a.data ?? []) {
      const items = Array.isArray(row.items) ? row.items as { word_index?: unknown; verdict?: unknown }[] : [];
      verdicts.set(row.sentence_id, new Map(items.filter((x) => Number.isInteger(x?.word_index)).map((x) => [x.word_index as number, x.verdict as ReferentVerdict])));
    }
    for (const row of p.data ?? []) {
      const answer: PunctuationAnswer = { markIndex: row.mark_index, mark: row.mark, kind: row.kind };
      if (row.user_id === studentId) list(marks, row.sentence_id).push(answer);
      if (admins.has(row.user_id) && !list(key, row.sentence_id).some((x) => x.markIndex === answer.markIndex && x.mark === answer.mark)) list(key, row.sentence_id).push(answer);
    }
    // 같은 문장의 여러 제출 중 가장 최근 판정이 남도록 오래된 것부터 덮어쓴다.
    for (const row of pa.data ?? []) {
      const items = Array.isArray(row.items) ? row.items as { mark_index?: unknown; verdict?: unknown }[] : [];
      punctuationAi.set(row.sentence_id, items.filter(x => Number.isInteger(x?.mark_index)).map(x => ({ mark_index: x.mark_index as number, verdict: x.verdict as "correct" | "wrong" | "uncertain" })));
    }
  }
  for (const code of codes) {
    const text = english.get(code)!;
    const wordIndices = wrongReferentWordIndices(text, refs.get(code) ?? [], master.get(code) ?? new Map(), verdicts.get(code) ?? new Map());
    const charIndices = wrongPunctuationCharIndices(text, marks.get(code) ?? [], key.get(code) ?? [], punctuationAi.get(code) ?? []);
    if (wordIndices.length || charIndices.length) out.set(code, { wordIndices, charIndices });
  }
  return out;
}
