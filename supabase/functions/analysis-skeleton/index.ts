import type {} from "../_shared/ai-gateway/models.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { streamResponse } from "npm:@lovable.dev/ai-gateway";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import {
  checkSkeleton, isRequiredSkeletonItem, parseSkeletonItems, WRONG_ATTEMPTS_BEFORE_REVEAL,
  type SkeletonItem,
} from "../_shared/skeletonPolicy.ts";

const MODEL = "openai/gpt-6-astra";
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const words = (s: string) => s.trim().split(/\s+/).filter(Boolean);

const Body = z.object({
  mode: z.enum(["ensure", "check", "regenerate", "override"]),
  sentenceId: z.string().trim().min(1).max(200),
  ranges: z.array(z.object({
    ownerId: z.string().max(200),
    element: z.string().max(20),
    start: z.number().int().min(0).max(2000),
    end: z.number().int().min(0).max(2000),
  })).max(300).optional(),
});

const SYSTEM = `You mark the grammatical skeleton (S, V, O, C) of one English sentence for a Korean grammar class.
Words are numbered from 0. Return one item per skeleton element:
- element: S (subject), V (finite verb phrase incl. auxiliaries/negation), O (object, incl. indirect and direct objects as separate items), C (subject or object complement).
- clause: "main" for every independent clause (including coordinated ones and imperatives/questions), "sub" for elements inside a finite subordinate clause (noun, adjective/relative, adverb clauses), "verbal" for objects/complements of non-finite verbals (to-infinitive, gerund, participle).
- A title, heading, or phrase with no finite clause is a fragment. Set isFragment=true, use clause "fragment" for any S/V/O/C roles the class teaches through an omitted-subject/verb pattern, and return no other clause types. It may have an empty items array. For example, in the title "[Different but Together]", Different and Together are C items with clause "fragment". Do not invent an omitted S or V item.
- For every text containing a finite clause, set isFragment=false and never use clause "fragment".
- start/end: inclusive word numbers of the whole phrase (include its modifiers). A whole subordinate clause acting as S/O/C of a higher clause is one item spanning the clause, with the higher clause's type.
- head: the core word of the phrase (head noun/pronoun/adjective; main verb for V; the first word for a clause used as S/O/C). In a relative clause, the relative pronoun is the S or O of that clause when it plays that role.
Do not mark modifiers, prepositional objects, adverbials, or the verbals themselves. Dummy 'it'/'there' subjects count as S. In imperatives there is no S.`;

async function generate(english: string): Promise<SkeletonItem[] | null> {
  const w = words(english);
  const stream = await streamResponse({
    model: MODEL,
    instructions: SYSTEM,
    input: `Sentence: ${english}\n\nWords (number:word): ${w.map((x, i) => `${i}:${x}`).join(" ")}`,
    reasoning: { effort: "low" },
    text: { format: { type: "json_schema", name: "skeleton", strict: true, schema: {
      type: "object", additionalProperties: false, required: ["items", "isFragment"],
      properties: {
        isFragment: { type: "boolean" },
        items: { type: "array", items: {
          type: "object", additionalProperties: false, required: ["element", "clause", "start", "end", "head"],
          properties: {
            element: { type: "string", enum: ["S", "V", "O", "C"] },
            clause: { type: "string", enum: ["main", "sub", "verbal", "fragment"] },
            start: { type: "integer" }, end: { type: "integer" }, head: { type: "integer" },
          } } },
      },
    } } },
  });
  let content = "";
  for await (const ev of stream) if (ev.type === "response.output_text.delta") content += ev.delta;
  try {
    const parsed = JSON.parse(content);
    return parseSkeletonItems(parsed.items, w.length, { allowFragment: parsed.isFragment === true });
  } catch { return null; }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const URL_ = Deno.env.get("SUPABASE_URL")!, ANON = Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ?? Deno.env.get("SUPABASE_ANON_KEY")!, SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const auth = req.headers.get("Authorization") ?? "";
  if (!auth.startsWith("Bearer ")) return json({ error: "Unauthorized" }, 401);
  const { data: u } = await createClient(URL_, ANON, { global: { headers: { Authorization: auth } } }).auth.getUser();
  if (!u?.user) return json({ error: "Unauthorized" }, 401);
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
  const { mode, sentenceId, ranges } = parsed.data;

  const admin = createClient(URL_, SERVICE);
  const { data: roleRows } = await admin.from("user_roles").select("role").eq("user_id", u.user.id);
  const rn = (roleRows ?? []).map((r) => r.role);
  const isStaff = rn.includes("admin") || rn.includes("teacher");
  if (mode === "regenerate" && !isStaff) return json({ error: "Forbidden" }, 403);

  const { data: passage, error: pErr } = await admin.from("textbook_passages").select("english").eq("code", sentenceId).maybeSingle();
  if (pErr) return json({ error: "read failed" }, 500);
  const english = String(passage?.english ?? "").trim();
  if (!english) return json({ ok: true, gate: false, reason: "no_passage" });

  // 원장이 뼈대까지 직접 등록한 문장은 기존 정답(★필수 규칙)을 그대로 쓴다.
  const { data: adminIds } = await admin.from("user_roles").select("user_id").eq("role", "admin");
  const { data: masterRows, error: mErr } = await admin.from("owner_progress").select("progress")
    .eq("sentence_id", sentenceId).in("user_id", (adminIds ?? []).map((r) => r.user_id));
  if (mErr) return json({ error: "read failed" }, 500);
  const teacherSkeleton = (masterRows ?? []).some((r) => {
    const pos = (r.progress as { pos?: string } | null)?.pos;
    return !!pos && pos !== "기타";
  });
  if (teacherSkeleton) return json({ ok: true, gate: false, reason: "teacher_key" });

  const { data: existing, error: sErr } = await admin.from("sentence_skeletons").select("english,items").eq("sentence_id", sentenceId).maybeSingle();
  if (sErr) return json({ error: "read failed" }, 500);
  const storedIsFragment = Array.isArray(existing?.items) && existing.items.every((r) => (r as { clause?: unknown })?.clause === "fragment");
  let items = existing && existing.english === english && mode !== "regenerate"
    ? parseSkeletonItems(existing.items, words(english).length, { allowFragment: storedIsFragment }) : null;
  if (!items) {
    try { items = await generate(english); } catch (e) {
      console.error("skeleton generation failed", e);
      return json({ ok: false, error: "AI 뼈대를 만들지 못했어요" }, 502);
    }
    if (!items) return json({ ok: false, error: "AI 응답을 읽지 못했어요" }, 502);
    const { error } = await admin.from("sentence_skeletons").upsert(
      { sentence_id: sentenceId, english, items, model: MODEL, updated_at: new Date().toISOString() }, { onConflict: "sentence_id" });
    if (error) return json({ error: "save failed" }, 500);
  }

  const required = items.filter(isRequiredSkeletonItem);
  const { data: att, error: aErr } = await admin.from("skeleton_check_attempts").select("wrong_count,passed_at").eq("user_id", u.user.id).eq("sentence_id", sentenceId).maybeSingle();
  if (aErr) return json({ error: "read failed" }, 500);
  let wrongCount = att?.wrong_count ?? 0;
  const answersFor = (n: number) => (isStaff || n >= WRONG_ATTEMPTS_BEFORE_REVEAL ? required : null);
  const base = { ok: true, gate: true, requiredTotal: required.length, revealAfter: WRONG_ATTEMPTS_BEFORE_REVEAL };

  const saveAttempt = async (passed: boolean) => {
    const now = new Date().toISOString();
    const { error } = await admin.from("skeleton_check_attempts").upsert(
      { user_id: u.user.id, sentence_id: sentenceId, wrong_count: wrongCount, passed_at: passed ? now : null, updated_at: now },
      { onConflict: "user_id,sentence_id" });
    return { ok: !error, passedAt: passed ? now : null };
  };

  // 선생님 PIN 확인으로 분석을 건너뛴 경우 — 통과 기록만 남긴다(틀린 횟수는 그대로).
  if (mode === "override") {
    const saved = await saveAttempt(true);
    if (!saved.ok) return json({ error: "save failed" }, 500);
    return json({ ...base, wrongCount, passedAt: saved.passedAt, answers: answersFor(wrongCount) });
  }
  if (mode !== "check") {
    return json({ ...base, wrongCount, passedAt: att?.passed_at ?? null, answers: answersFor(wrongCount), items: isStaff ? items : undefined });
  }

  const result = checkSkeleton(items, ranges ?? []);
  // 틀리면 횟수를 올리고 통과 기록을 지운다. 맞히면 횟수를 0으로 되돌려 다음 재학습은 처음부터 센다.
  wrongCount = result.passed ? 0 : isStaff ? wrongCount : wrongCount + 1;
  const saved = await saveAttempt(result.passed);
  if (!saved.ok) return json({ error: "save failed" }, 500);
  const passedAt = saved.passedAt;
  return json({
    ...base, passed: result.passed, passedAt, unmetCount: result.unmet.length, wrongOwnerIds: result.wrongOwnerIds,
    wrongCount, answers: result.passed ? null : answersFor(wrongCount),
  });
});
