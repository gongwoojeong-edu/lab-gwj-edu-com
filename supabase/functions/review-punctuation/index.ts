import type {} from "../_shared/ai-gateway/models.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { streamResponse } from "npm:@lovable.dev/ai-gateway";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import {
  normalizePunctuationJudgments, PUNCTUATION_KINDS, scanPunctuation,
  type PunctuationAnswer, type PunctuationJudgment, type PunctuationTarget,
} from "../_shared/punctuationReviewPolicy.ts";

const MODEL = "openai/gpt-6-astra";
const REVIEW_VERSION = "punctuation-v1";
const Body = z.object({ approvalId: z.string().uuid() });
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const sameMark = (a: PunctuationAnswer, t: Pick<PunctuationTarget, "markIndex" | "mark">) => a.markIndex === t.markIndex && a.mark === t.mark;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
  const URL_ = Deno.env.get("SUPABASE_URL")!, ANON = Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ?? Deno.env.get("SUPABASE_ANON_KEY")!, SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const auth = req.headers.get("Authorization") ?? "";
  if (!auth.startsWith("Bearer ")) return json({ error: "Unauthorized" }, 401);
  const caller = createClient(URL_, ANON, { global: { headers: { Authorization: auth } } });
  const { data: authUser, error: authError } = await caller.auth.getUser();
  if (authError || !authUser.user) return json({ error: "Unauthorized" }, 401);
  const callerId = authUser.user.id;
  const admin = createClient(URL_, SERVICE);
  const { data: callerRoles, error: callerRoleError } = await admin.from("user_roles").select("role").eq("user_id", callerId);
  if (callerRoleError) return json({ error: "role read failed" }, 500);
  const roleNames = (callerRoles ?? []).map(r => r.role);
  const isStaff = roleNames.includes("admin") || roleNames.includes("teacher");

  const approvalId = parsed.data.approvalId;
  const { data: approval, error: approvalError } = await admin.from("sentence_approvals").select("id,user_id,sentence_id").eq("id", approvalId).maybeSingle();
  if (approvalError) return json({ error: "read failed" }, 500);
  if (!approval) return json({ error: "not found" }, 404);
  if (!isStaff && approval.user_id !== callerId) return json({ error: "Forbidden" }, 403);
  const { data: adminRoles, error: adminRoleError } = await admin.from("user_roles").select("user_id").eq("role", "admin");
  if (adminRoleError) return json({ error: "role read failed" }, 500);
  const adminIds = (adminRoles ?? []).map(r => r.user_id);
  const [{ data: passage, error: passageError }, { data: markRows, error: markError }] = await Promise.all([
    admin.from("textbook_passages").select("english").eq("code", approval.sentence_id).maybeSingle(),
    admin.from("punctuation_marks").select("user_id,mark_index,mark,kind").eq("sentence_id", approval.sentence_id).in("user_id", [approval.user_id, ...adminIds]).order("mark_index").order("user_id"),
  ]);
  if (passageError || markError) return json({ error: "read failed" }, 500);
  const english = String(passage?.english ?? "").trim();
  if (!english) return json(isStaff ? { ok: true, items: [], review: { items: [] } } : { ok: true });
  const answers: PunctuationAnswer[] = (markRows ?? []).filter(r => r.user_id === approval.user_id).map(r => ({ markIndex: r.mark_index, mark: r.mark, kind: r.kind }));
  const key: PunctuationAnswer[] = [];
  for (const r of markRows ?? []) {
    if (!adminIds.includes(r.user_id)) continue;
    const answer = { markIndex: r.mark_index, mark: r.mark, kind: r.kind };
    if (!key.some(k => sameMark(k, answer))) key.push(answer);
  }
  const targets = scanPunctuation(english).filter(t => t.mark !== "-");
  const sourceKey = JSON.stringify({ version: REVIEW_VERSION, model: MODEL, english, answers, key });
  const { data: existing, error: existingError } = await admin.from("punctuation_ai_reviews").select("*").eq("approval_id", approvalId).maybeSingle();
  if (existingError) return json({ error: "read failed" }, 500);
  if (existing?.source_key === sourceKey) return json(isStaff ? { ok: true, cached: true, review: existing, items: existing.items } : { ok: true, cached: true });

  const masterItems: PunctuationJudgment[] = [];
  const pending: PunctuationTarget[] = [];
  for (const target of targets) {
    const answer = answers.find(a => sameMark(a, target));
    if (!answer || !PUNCTUATION_KINDS[target.mark].includes(answer.kind)) continue;
    const master = key.find(k => sameMark(k, target));
    if (master && PUNCTUATION_KINDS[target.mark].includes(master.kind)) {
      masterItems.push({ mark_index: target.markIndex, verdict: master.kind === answer.kind ? "correct" : "wrong", correct_kind: master.kind, reason: "원장 정답과 비교했어요." });
    } else pending.push(target);
  }
  let aiItems: PunctuationJudgment[] = [];
  if (pending.length) {
    try { aiItems = await judge(english, pending, answers); }
    catch (e) { console.error("punctuation review failed", e); return json({ ok: false, error: "AI 문장부호 판정을 완료하지 못했어요" }, 502); }
    if (!aiItems.length) return json({ ok: false, error: "AI 응답을 읽지 못했어요" }, 502);
  }
  const items = [...masterItems, ...aiItems].sort((a, b) => a.mark_index - b.mark_index);
  const { data: saved, error: saveError } = await admin.from("punctuation_ai_reviews").upsert({
    approval_id: approvalId, user_id: approval.user_id, sentence_id: approval.sentence_id,
    source_key: sourceKey, items, model: MODEL, reviewed_at: new Date().toISOString(),
  }, { onConflict: "approval_id" }).select("*").single();
  if (saveError) return json({ error: "save failed" }, 500);
  return json(isStaff ? { ok: true, review: saved, items } : { ok: true });
});

async function judge(english: string, targets: PunctuationTarget[], answers: PunctuationAnswer[]): Promise<PunctuationJudgment[]> {
  const lines = targets.map(t => {
    const a = answers.find(x => sameMark(x, t))!;
    return `#${t.mark_index} ${t.mark} after "${t.after || "(start)"}": student="${a.kind}"; allowed=${PUNCTUATION_KINDS[t.mark].join(" | ")}`;
  }).join("\n");
  const stream = await streamResponse({
    model: MODEL,
    instructions: `You review a Korean student's punctuation-nature choices for one English sentence. Judge only the listed marks. Return exactly one item for every listed # and never omit an item. Choose the single best classification from each item's exact allowed Korean labels. "부사구 콤마" is for an adverbial phrase without a subject-finite-verb clause (e.g. "After lunch, we left."); "부사절 콤마" is for an adverbial clause with a subject and finite verb (e.g. "When lunch ended, we left."). Classify by grammatical structure, not phrase length. Preserve legacy "부사 콤마" answers as a broad adverbial classification; do not mark them wrong solely because they do not distinguish phrase from clause; "부연(삽입)" for parenthetical/additional information; "동격" for apposition; "병렬(나열)" for coordinated lists; "계속적용법" for a comma continuing the preceding clause with a supplementary participial/absolute construction. Semicolons: "순접" for addition/cause/result and "역접" for contrast. Quotes: "인용" for direct quotation, "강조" for emphasis, "비유" for figurative/special use. Dashes and colons: "부연(삽입)" for explanation or "계속적용법" for a continuing supplementary construction. verdict="correct" when the student's label is defensible, "wrong" only when clearly another allowed label is correct, and "uncertain" when context or grammar allows reasonable doubt. Never mark wrong without a different valid correct_kind. reason must be one short Korean sentence.`,
    input: `Sentence: ${english}\n\nItems:\n${lines}`,
    reasoning: { effort: "low" },
    text: { format: { type: "json_schema", name: "punctuation_review", strict: true, schema: {
      type: "object", additionalProperties: false, required: ["items"],
      properties: { items: { type: "array", items: { type: "object", additionalProperties: false, required: ["mark_index", "verdict", "correct_kind", "reason"], properties: {
        mark_index: { type: "integer" }, verdict: { type: "string", enum: ["correct", "wrong", "uncertain"] },
        correct_kind: { type: "string" }, reason: { type: "string" },
      } } } },
    } } },
  });
  let content = "";
  for await (const ev of stream) if (ev.type === "response.output_text.delta") content += ev.delta;
  try {
    const judged = normalizePunctuationJudgments(JSON.parse(content).items, targets, answers);
    if (!judged.length) return [];
    // 모델이 항목을 빠뜨려도 틀림으로 추정하지 않고 판단 불가로 남긴다.
    return targets.map(t => judged.find(i => i.mark_index === t.markIndex) ?? {
      mark_index: t.markIndex, verdict: "uncertain", correct_kind: "", reason: "AI가 이 항목을 명확히 판단하지 못했어요.",
    });
  } catch { return []; }
}
