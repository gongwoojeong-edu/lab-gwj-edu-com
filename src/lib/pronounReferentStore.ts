import { supabase } from "@/integrations/supabase/client";
import { describeAnswer, splitWords, wrongByMaster, type ReferentAnswer, type ReferentKind } from "@/lib/pronounReferents";
import { MAX_REFERENT_RETRIES, type ReferentPrecheck } from "../../supabase/functions/_shared/referentReviewPolicy";

type Row = { user_id: string; word_index: number; word: string; kind: string; target_index: number | null; outside_text: string | null; non_pronoun_type: string | null };
const toAnswer = (r: Row): ReferentAnswer => ({
  wordIndex: r.word_index, word: r.word, kind: r.kind as ReferentKind,
  targetIndex: r.target_index, outsideText: r.outside_text, nonPronounType: r.non_pronoun_type,
});
const COLS = "user_id, word_index, word, kind, target_index, outside_text, non_pronoun_type";

export async function fetchReferents(userId: string, sentenceId: string): Promise<ReferentAnswer[]> {
  const { data, error } = await supabase.from("pronoun_referents").select(COLS)
    .eq("user_id", userId).eq("sentence_id", sentenceId).order("word_index");
  if (error) throw error;
  return ((data ?? []) as Row[]).map(toAnswer);
}

/** 문장 하나의 지시어 답을 통째로 교체 저장 */
export async function saveReferents(userId: string, sentenceId: string, answers: ReferentAnswer[]): Promise<void> {
  const keep = answers.map((a) => a.wordIndex);
  let del = supabase.from("pronoun_referents").delete().eq("user_id", userId).eq("sentence_id", sentenceId);
  if (keep.length) del = del.not("word_index", "in", `(${keep.join(",")})`);
  const { error: dErr } = await del;
  if (dErr) throw dErr;
  if (!answers.length) return;
  const now = new Date().toISOString();
  const { error } = await supabase.from("pronoun_referents").upsert(answers.map((a) => ({
    user_id: userId, sentence_id: sentenceId, word_index: a.wordIndex, word: a.word, kind: a.kind,
    target_index: a.kind === "in_sentence" ? a.targetIndex ?? null : null,
    outside_text: a.kind === "outside" ? a.outsideText?.trim() ?? null : null,
    non_pronoun_type: a.kind === "non_pronoun" ? a.nonPronounType ?? null : null,
    updated_at: now,
  })), { onConflict: "user_id,sentence_id,word_index" });
  if (error) throw error;
}

/** 단어 하나의 지시어만 저장 (다른 단어의 답은 건드리지 않는다) */
export async function saveReferentAnswer(userId: string, sentenceId: string, a: ReferentAnswer): Promise<void> {
  const { error } = await supabase.from("pronoun_referents").upsert({
    user_id: userId, sentence_id: sentenceId, word_index: a.wordIndex, word: a.word, kind: a.kind,
    target_index: a.kind === "in_sentence" ? a.targetIndex ?? null : null,
    outside_text: a.kind === "outside" ? a.outsideText?.trim() ?? null : null,
    non_pronoun_type: a.kind === "non_pronoun" ? a.nonPronounType ?? null : null,
    updated_at: new Date().toISOString(),
  }, { onConflict: "user_id,sentence_id,word_index" });
  if (error) throw error;
}

export async function deleteReferentAnswer(userId: string, sentenceId: string, wordIndex: number): Promise<void> {
  const { error } = await supabase.from("pronoun_referents").delete()
    .eq("user_id", userId).eq("sentence_id", sentenceId).eq("word_index", wordIndex);
  if (error) throw error;
}

/** 원장 정답에 지시어가 등록된 단어 위치만 (정답 내용은 받지 않는다). 실패하면 대명사만 필수로 둔다. */
export async function fetchRequiredReferentIndices(sentenceId: string): Promise<number[]> {
  const { data, error } = await supabase.rpc("pronoun_referent_required_indices", { _sentence_id: sentenceId });
  if (error) return [];
  return ((data ?? []) as unknown[]).map(Number).filter(Number.isInteger);
}

/** 원장(admin) 계정이 등록한 정답. 여러 명이면 먼저 나온 것 */
export async function fetchMasterReferents(sentenceId: string): Promise<Map<number, ReferentAnswer>> {
  const { data: roles, error: rolesError } = await supabase.from("user_roles").select("user_id").eq("role", "admin");
  if (rolesError) throw rolesError;
  const ids = ((roles ?? []) as { user_id: string }[]).map((r) => r.user_id);
  const out = new Map<number, ReferentAnswer>();
  if (!ids.length) return out;
  const { data, error } = await supabase.from("pronoun_referents").select(COLS)
    .eq("sentence_id", sentenceId).in("user_id", ids);
  if (error) throw error;
  for (const r of (data ?? []) as Row[]) if (!out.has(r.word_index)) out.set(r.word_index, toAnswer(r));
  return out;
}

/** 제출 전 점검. 정답 공개 단계의 실패는 화면에 알리고 다시 시도하게 한다. */
export async function precheckReferents(sentenceId: string, answers: ReferentAnswer[], retries = 0): Promise<ReferentPrecheck> {
  const empty: ReferentPrecheck = { wrong: [], corrections: [] };
  if (!answers.length) return empty;
  try {
    const master = await fetchMasterReferents(sentenceId);
    const byMaster = wrongByMaster(answers, master);
    if (byMaster) {
      let corrections: ReferentPrecheck["corrections"] = [];
      if (byMaster.length && retries >= MAX_REFERENT_RETRIES) {
        const { data, error } = await supabase.from("textbook_passages").select("english").eq("code", sentenceId).maybeSingle();
        if (error) throw error;
        const words = splitWords(String(data?.english ?? ""));
        corrections = byMaster.map((wordIndex) => {
          const answer = master.get(wordIndex)!;
          return { wordIndex, answer: describeAnswer(answer, words).split(" → ").slice(1).join(" → ") };
        });
      }
      return { wrong: byMaster, corrections };
    }
    const { data, error } = await supabase.functions.invoke("review-referents", { body: { mode: "precheck", sentenceId, answers, retries } });
    if (error || !Array.isArray(data?.wrong)) {
      if (retries >= MAX_REFERENT_RETRIES) throw new Error("지시어 정답을 불러오지 못했어요. 다시 제출을 눌러 주세요.");
      return empty;
    }
    return {
      wrong: data.wrong.filter((n: unknown) => Number.isInteger(n)),
      corrections: retries >= MAX_REFERENT_RETRIES && Array.isArray(data?.corrections)
        ? data.corrections.filter((c: { wordIndex?: unknown; answer?: unknown }) => Number.isInteger(c?.wordIndex) && typeof c?.answer === "string") : [],
    };
  } catch (error) {
    if (retries >= MAX_REFERENT_RETRIES) throw error;
    return empty;
  }
}

/** 제출 직후 승인 건 AI 판정을 미리 저장해 둔다(승인창에서 바로 보이도록). */
export async function requestReferentAiReview(approvalId: string): Promise<void> {
  const { error } = await supabase.functions.invoke("review-referents", { body: { approvalId } });
  if (error) throw error;
}

/** 같은 유닛의 바로 앞 문장 원문 (문장 밖 지시어를 찾을 때 보여 준다). 없으면 null */
export async function fetchPreviousSentence(sentenceId: string): Promise<string | null> {
  const { data: cur, error } = await supabase.from("textbook_passages").select("unit_id, passage_no").eq("code", sentenceId).maybeSingle();
  if (error) throw error;
  if (!cur?.unit_id || cur.passage_no == null) return null;
  const { data: prev, error: pErr } = await supabase.from("textbook_passages").select("english")
    .eq("unit_id", cur.unit_id).lt("passage_no", cur.passage_no).order("passage_no", { ascending: false }).limit(1);
  if (pErr) throw pErr;
  return prev?.[0]?.english?.trim() || null;
}
