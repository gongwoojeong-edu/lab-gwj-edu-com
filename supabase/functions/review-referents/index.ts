import type {} from "../_shared/ai-gateway/models.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { streamChatCompletion } from "npm:@lovable.dev/ai-gateway";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { studentReferentPrecheck } from "../_shared/referentReviewPolicy.ts";

const MODEL = "google/gemini-3-flash-preview";
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const words = (s: string) => s.split(/\s+/).filter(Boolean);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const URL_ = Deno.env.get("SUPABASE_URL")!, ANON = Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ?? Deno.env.get("SUPABASE_ANON_KEY")!, SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const auth = req.headers.get("Authorization") ?? "";
  if (!auth.startsWith("Bearer ")) return json({ error: "Unauthorized" }, 401);
  const { data: u } = await createClient(URL_, ANON, { global: { headers: { Authorization: auth } } }).auth.getUser();
  if (!u?.user) return json({ error: "Unauthorized" }, 401);
  const admin = createClient(URL_, SERVICE);
  const { data: roles } = await admin.from("user_roles").select("role").eq("user_id", u.user.id);
  const rn = (roles ?? []).map((r) => r.role);
  const isStaff = rn.includes("admin") || rn.includes("teacher");

  const body = await req.json().catch(() => ({}));
  const loadPassage = async (code: string) => {
    const { data: passage } = await admin.from("textbook_passages").select("english,unit_id,passage_no").eq("code", code).maybeSingle();
    let context = "";
    if (passage?.unit_id && passage.passage_no != null) {
      const { data: prev } = await admin.from("textbook_passages").select("english").eq("unit_id", passage.unit_id).lt("passage_no", passage.passage_no).order("passage_no", { ascending: false }).limit(3);
      context = (prev ?? []).reverse().map((p) => p.english).join(" ");
    }
    return { english: String(passage?.english ?? "").trim(), context };
  };

  // 학생 자가 점검: 처음에는 오답 번호만, 두 번 재선택 뒤에는 틀린 항목의 정답도 돌려준다.
  if (body?.mode === "precheck") {
    const sentenceId = String(body?.sentenceId ?? "").trim();
    const answers = Array.isArray(body?.answers) ? body.answers : null;
    const retries = body?.retries ?? 0;
    if (!Number.isInteger(retries) || retries < 0 || retries > 100) return json({ error: "invalid retries" }, 400);
    if (!sentenceId || sentenceId.length > 200 || !answers || answers.length > 60) return json({ error: "sentenceId, answers required" }, 400);
    if (isStaff) return json({ ok: true, wrong: [] });
    const refs = answers.map((a: Record<string, unknown>) => ({
      word_index: Number(a.wordIndex), word: String(a.word ?? "").slice(0, 40), kind: String(a.kind ?? ""),
      target_index: a.targetIndex == null ? null : Number(a.targetIndex), outside_text: a.outsideText == null ? null : String(a.outsideText).slice(0, 200),
      non_pronoun_type: a.nonPronounType == null ? null : String(a.nonPronounType).slice(0, 40),
    })).filter((r: { word_index: number; kind: string }) => Number.isInteger(r.word_index) && ["in_sentence", "outside", "non_pronoun"].includes(r.kind));
    const { english, context } = await loadPassage(sentenceId);
    if (!english || !refs.length) return json({ ok: true, wrong: [] });
    const items = await judge(refs, english, context);
    if (!items) return json({ ok: true, wrong: [] });
    return json({ ok: true, ...studentReferentPrecheck(items, retries) });
  }

  const approvalId = String(body?.approvalId ?? "").trim();
  if (!/^[0-9a-f-]{36}$/i.test(approvalId)) return json({ error: "approvalId required" }, 400);
  const { data: ap } = await admin.from("sentence_approvals").select("id,user_id,sentence_id").eq("id", approvalId).maybeSingle();
  if (!ap) return json({ error: "not found" }, 404);
  if (!isStaff && ap.user_id !== u.user.id) return json({ error: "Forbidden" }, 403);
  const { data: refs, error: rErr } = await admin.from("pronoun_referents").select("word_index,word,kind,target_index,outside_text,non_pronoun_type").eq("user_id", ap.user_id).eq("sentence_id", ap.sentence_id).order("word_index");
  if (rErr) return json({ error: "read failed" }, 500);
  const { english, context } = await loadPassage(ap.sentence_id);
  if (!english || !refs?.length) return json({ ok: true, items: [] });
  const sourceKey = JSON.stringify({ refs, english, context });
  const { data: existing } = await admin.from("pronoun_referent_ai_reviews").select("*").eq("approval_id", approvalId).maybeSingle();
  if (existing && existing.source_key === sourceKey) return json({ ok: true, cached: true, review: existing });
  const items = await judge(refs, english, context);
  if (!items) return json({ ok: false, error: "AI 응답을 읽지 못했어요" }, 502);
  const { data: saved, error } = await admin.from("pronoun_referent_ai_reviews").upsert({
    approval_id: approvalId, user_id: ap.user_id, sentence_id: ap.sentence_id, source_key: sourceKey, items, model: MODEL, reviewed_at: new Date().toISOString(),
  }, { onConflict: "approval_id" }).select("*").single();
  if (error) return json({ error: "save failed" }, 500);
  return json({ ok: true, review: saved });
});

type Ref = { word_index: number; word: string; kind: string; target_index: number | null; outside_text: string | null; non_pronoun_type: string | null };
type Item = { word_index: number; verdict: "correct" | "wrong" | "uncertain"; correct_answer: string; reason: string };

async function judge(refs: Ref[], english: string, context: string): Promise<Item[] | null> {
  const w = words(english);
  const lines = refs.map((r) => {
    const ans = r.kind === "in_sentence" ? `refers to "${r.target_index != null ? w[r.target_index] : "?"}" (word #${r.target_index})`
      : r.kind === "outside" ? `refers to (outside the sentence) "${r.outside_text}"`
      : `not a pronoun: ${r.non_pronoun_type}`;
    return `#${r.word_index} "${r.word}": student says ${ans}`;
  }).join("\n");
  const stream = await streamChatCompletion({
    model: MODEL, temperature: 0, max_tokens: 800, reasoning_effort: "minimal",
    response_format: { type: "json_schema", json_schema: { name: "referent_review", strict: true, schema: {
      type: "object", additionalProperties: false, required: ["items"],
      properties: { items: { type: "array", items: { type: "object", additionalProperties: false, required: ["word_index", "verdict", "correct_answer", "reason"], properties: {
        word_index: { type: "integer" }, verdict: { type: "string", enum: ["correct", "wrong", "uncertain"] },
        correct_answer: { type: "string" }, reason: { type: "string" } } } } },
    } } },
    messages: [
      { role: "system", content: "You check a Korean student's pronoun-referent answers for one English sentence. For each item decide whether the referent is correct. The student may pick a word inside the sentence (picking the head noun of the referent phrase counts as correct), write an English referent from outside the sentence (accept reasonable paraphrases; use uncertain only when the answer is a plausible referent that the missing context could confirm; meaningless, empty, or clearly unrelated text such as 'gg' is wrong), or mark the word as not a pronoun (가주어, 비인칭 주어, 강조구문, 접속사, 관계대명사, 지시형용사 etc.). correct_answer: the correct referent in short English (e.g. 'the scientists') or the Korean non-pronoun type; reason: one short Korean sentence." },
      { role: "user", content: `${context ? `Previous sentences (context for outside referents): ${context}\n\n` : ""}Sentence words (index:word): ${w.map((x, i) => `${i}:${x}`).join(" ")}\n\nAnswers:\n${lines}` },
    ],
  });
  let content = "";
  for await (const ev of stream) { const d = ev.choices?.[0]?.delta; if (d?.content) content += d.content; }
  try { return (JSON.parse(content).items ?? []) as Item[]; } catch { return null; }
}
