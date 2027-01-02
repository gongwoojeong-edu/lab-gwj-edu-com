import type {} from "../_shared/ai-gateway/models.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { streamResponse } from "npm:@lovable.dev/ai-gateway";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { approvedSkipOutcome } from "./skipApprovalPolicy.ts";
import { addMissingTeacherPatterns, canEditSkeleton, excludeNeverFromVerbs, hasExpletiveSubject, MANUAL_SKELETON_MODEL, reusableSkeleton, validateSkeletonEdit } from "./editPolicy.ts";
import {
  CONJUNCTION_CHOICES, checkSkeleton, isRequiredSkeletonItem, studentPickFor, parseSkeletonItems, requiresVerbalSkeleton, requiresMainSubjectPattern, skeletonItemsForRules, normalizeExtraposedSubjectPatterns, SKELETON_RULES_VERSION, WRONG_ATTEMPTS_BEFORE_REVEAL,
  type SkeletonItem,
} from "../_shared/skeletonPolicy.ts";

const MODEL = "openai/gpt-6-astra";
/** 저장할 때 규칙판을 함께 남겨, 규칙이 늘어난 뒤에는 옛 정답을 다시 만든다. */
const STORED_MODEL = `${MODEL}#${SKELETON_RULES_VERSION}`;
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const words = (s: string) => s.trim().split(/\s+/).filter(Boolean);

const Body = z.object({
  mode: z.enum(["ensure", "check", "regenerate", "save"]),
  sentenceId: z.string().trim().min(1).max(200),
  english: z.string().trim().min(1).max(30000).optional(),
  items: z.array(z.object({
    element: z.enum(["S", "V", "O", "C", "toV", "gerund", "participle", "PP", "conjunction"]),
    clause: z.enum(["main", "sub", "verbal", "fragment"]),
    start: z.number().int().min(0).max(2000), end: z.number().int().min(0).max(2000), head: z.number().int().min(0).max(2000),
    grammarId: z.enum(CONJUNCTION_CHOICES).optional(),
    pattern: z.enum(["1V", "2V", "3V", "4V", "5V"]).optional(),
    usage: z.enum(["명사", "형용사", "부사"]).optional(), form: z.enum(["V-ing", "p.p."]).optional(),
  })).max(300).optional(),
  /** 화면이 아는 규칙판 — 저장된 준동사 정답의 표시·선택 기록 호환을 위해 유지한다. */
  rules: z.string().max(20).optional(),
  ranges: z.array(z.object({
    pattern: z.enum(["1V", "2V", "3V", "4V", "5V"]).optional(),
    grammarId: z.string().max(20).optional(),
    ownerId: z.string().max(200),
    element: z.string().max(20),
    start: z.number().int().min(0).max(2000),
    end: z.number().int().min(0).max(2000),
    usage: z.string().max(10).optional(),
    form: z.enum(["V-ing", "p.p."]).optional(),
  })).max(300).optional(),
});

const SYSTEM = `You mark the grammatical skeleton (S, V, O, C) of one English sentence for a Korean grammar class.
Words are numbered from 0. Return one item per skeleton element:
- element: S (subject), V (finite verb phrase incl. auxiliaries/negation), O (object, incl. indirect and direct objects as separate items), C (subject or object complement).
- Linking verbs take C, never O. This includes 'mean' in the definition sense: in "Literacy means the ability to read and write.", Literacy is S, means is V, and "the ability to read and write" is C.
- clause: "main" for every independent clause (including coordinated ones and imperatives/questions), "sub" for elements inside a finite subordinate clause (noun, adjective/relative, adverb clauses), "verbal" for objects/complements of non-finite verbals (to-infinitive, gerund, participle).
- A title, heading, or phrase with no finite clause is a fragment. Set isFragment=true, use clause "fragment" for any S/V/O/C roles the class teaches through an omitted-subject/verb pattern, and return no other clause types. It may have an empty items array. For example, in the title "[Different but Together]", Different and Together are C items with clause "fragment". Do not invent an omitted S or V item.
- For every text containing a finite clause, set isFragment=false and never use clause "fragment".
- start/end: inclusive word numbers of the whole phrase (include its modifiers). A whole subordinate clause acting as S/O/C of a higher clause is one item spanning the clause, with the higher clause's type.
- head: the core word of the phrase (head noun/pronoun/adjective; main verb for V; the first word for a clause used as S/O/C). In a relative clause, the relative pronoun is the S or O of that clause when it plays that role.
Do not mark ordinary modifiers, prepositional objects or adverbials as S/V/O/C. Mark verbals separately as specified below. Dummy 'it' subjects count as S. In imperatives there is no S.
- Existential/inverted "there" or "here" (There is/are/was/were ..., There remains/exists/seems to be ..., Here comes ...) is an adverb, NEVER S and never any skeleton item. The noun phrase after the verb is the S (with its modifiers), and it is not C. Such a clause is pattern "1V" unless it has a real complement or object. Example: in "There are many ways to deal with stress.", are is V, "many ways to deal with stress" is S (head ways) with pattern "1V", and There gets no item.
- Additionally return one item with element "toV" for every to-infinitive (to + base verb, including "in order to V", "so as to V", "too ... to V", "enough to V", "wh-word + to V", and the real subject/object after dummy 'it'). Set usage to its function: "명사" (noun use: subject, object, complement, wh-word + to V), "형용사" (adjective use: modifies a preceding noun, or the 'be to' predicate), "부사" (adverb use: purpose, cause of emotion, ground of judgment, result, modifying an adjective/adverb). start = the word "to", end = last word of the infinitive phrase, head = the base verb right after "to". For coordinated infinitives sharing one "to" ("to read and write") return one item. Use clause "verbal" (or "fragment" when isFragment=true). A noun-use infinitive that is the S/O/C of a clause gets both its S/O/C item and its toV item.
- Never return toV for the preposition "to" (to + noun/gerund), bare infinitives, or to inside semi-modals that belong to V (have to, ought to, used to, be going to, be able to, be supposed to, be about to).
- Additionally return element "gerund" for EVERY gerund (V-ing acting as a noun, including objects of prepositions). Set usage="명사", start=head=the gerund verb, end=last word of its phrase. Include its S/O/C item separately when it has that clause role.
- Additionally return element "participle" for EVERY present/past participle used as a noun modifier or complement (usage="형용사") or participial adverbial clause, including absolute constructions (usage="부사"). Set form="V-ing" or "p.p." to distinguish present and past participles; start=head=the participle verb, end=last word of its phrase. Include nested verbals too. Do not mark ordinary adjectives with no verbal function.
- For gerund/participle items use clause="verbal", or "fragment" if isFragment=true. Do not emit a separate participle for a word inside a finite progressive, perfect, or passive V phrase (is running, has eaten, was written): these belong to V. Do not mark bare infinitives as these types.
- Additionally return element "PP" for EVERY preposition + noun phrase, including pronoun/gerund objects and phrases inside subordinate clauses or verbals. start = preposition (first word of a multiword preposition), end = last word of its noun phrase, head = preposition. Set usage="형용사" when modifying a noun or serving as a complement, or "부사" when modifying a verb/adjective/adverb or clause. Use the containing clause's type (main/sub/verbal), or fragment for titles. Include nested prepositional phrases as separate items. Do not mark infinitive to, conjunctions introducing finite clauses, or phrasal-verb particles with no object as PP. Do not stop a noun phrase before its modifiers. Existing S/V/O/C spans are separate and must not be replaced by PP.
- For EVERY main-clause S item also return pattern: "1V" = SV, "2V" = SVC, "3V" = SVO, "4V" = S V indirect object direct object, "5V" = S V object object complement. Determine the pattern of THAT independent clause, not a nested clause; ignore ordinary adverbials/PP modifiers. Use the sentence's surface voice (passive sentences use their surface S/V/O/C), and the linking-verb curriculum rules above. Return null pattern on other items, including subordinate-clause S and fragments. Never omit a main-clause subject's pattern.
- Additionally return element "conjunction" for EVERY explicit conjunction, including noun-clause/relative introducers and coordinating or correlative conjunctions inside phrases/verbals, not just between finite clauses. start/end span ONLY the conjunction words (multiword introducers as one span), head=start, clause=containing clause. Set grammarId to the existing grammar-table choice: 11-1 noun-clause that, 11-2 whether/if, 11-3 interrogative wh, 11-4 nominal relative what, 11-5 nominal compound relative -ever; 12-1 adjective relative pronoun, 12-2 adjective relative adverb; 13-1 adverb time, 13-2 reason, 13-3 result, 13-4 concession, 13-5 condition, 13-6 purpose. Use "병렬" for coordinating conjunctions, "상관" for each part of a correlative pair (both/and, either/or, neither/nor, not only/but also), "유사관대" for quasi-relative as/than/but. Do not mark omitted conjunctions, prepositions or conjunctive adverbs (however/therefore) as conjunctions. Preserve other S/V/O/C items even if the same relative word has a clause role. In a fragment use clause="fragment". Set grammarId=null on all other items.
- Set usage on toV/gerund/participle/PP items only; use null for S/V/O/C. Set form only on participle items; null on all others.`;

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
          type: "object", additionalProperties: false, required: ["element", "clause", "start", "end", "head", "usage", "form", "pattern", "grammarId"],
          properties: {
            element: { type: "string", enum: ["S", "V", "O", "C", "toV", "gerund", "participle", "PP", "conjunction"] },
            grammarId: { type: ["string", "null"], enum: [...CONJUNCTION_CHOICES, null] },
            pattern: { type: ["string", "null"], enum: ["1V", "2V", "3V", "4V", "5V", null] },
            form: { type: ["string", "null"], enum: ["V-ing", "p.p.", null] },
            usage: { type: ["string", "null"], enum: ["명사", "형용사", "부사", null] },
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
    const items = parseSkeletonItems(parsed.items, w.length, { allowFragment: parsed.isFragment === true });
    return items?.every(i => i.element !== "S" || i.clause !== "main" || i.pattern) && !hasExpletiveSubject(items, w) ? items : null;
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
  const { mode, sentenceId, ranges, rules } = parsed.data;

  const admin = createClient(URL_, SERVICE);
  const { data: roleRows } = await admin.from("user_roles").select("role").eq("user_id", u.user.id);
  const rn = (roleRows ?? []).map((r) => r.role);
  const isStaff = rn.includes("admin") || rn.includes("teacher");
  if ((mode === "regenerate" || mode === "save") && !canEditSkeleton(rn)) return json({ error: "Forbidden" }, 403);

  // A teacher-approved skip or review is authoritative, even if a later/stale check erased passed_at.
  // Resolve it before AI generation or grading so neither can block the approval.
  const { data: skip, error: skipErr } = await admin.from("analysis_skip_requests")
    .select("reviewed_at,request_kind").eq("user_id", u.user.id).eq("sentence_id", sentenceId)
    .in("request_kind", ["skip", "review"]).eq("status", "approved").order("reviewed_at", { ascending: false }).limit(1).maybeSingle();
  if (skipErr) return json({ error: "read failed" }, 500);
  const skipOutcome = mode === "save" ? null : approvedSkipOutcome(skip?.reviewed_at, mode, skip?.request_kind);
  if (skipOutcome) {
    return json({ ...skipOutcome, revealAfter: WRONG_ATTEMPTS_BEFORE_REVEAL });
  }

  const { data: passage, error: pErr } = await admin.from("textbook_passages").select("english,textbook_id").eq("code", sentenceId).maybeSingle();
  if (pErr) return json({ error: "read failed" }, 500);
  const english = String(passage?.english ?? "").trim();
  if (!english) return json({ ok: true, gate: false, reason: "no_passage" });
  // 학생 실제 학년이 아니라 문장이 속한 교재의 커리큘럼 레벨로 준동사 의무 여부를 정한다.
  const { data: textbook, error: tErr } = await admin.from("textbooks").select("level").eq("id", passage.textbook_id).maybeSingle();
  if (tErr) return json({ error: "read failed" }, 500);
  const curriculumLevel = (textbook?.level as string | undefined) ?? null;
  const verbalRequired = requiresVerbalSkeleton(curriculumLevel);

  if (mode === "save") {
    if (parsed.data.english !== english) return json({ error: "원문이 변경됐어요. 다시 열어 주세요." }, 409);
    const edited = validateSkeletonEdit(parsed.data.items, words(english));
    if (!edited || edited.some(i => requiresMainSubjectPattern(i, edited, words(english)) && !i.pattern)) return json({ error: "정답 범위·중심 단어·성분·주절 주어의 문장 형식을 확인해 주세요. 일반 문장은 주절 동사가 필요합니다." }, 400);
    const items = excludeNeverFromVerbs(edited, words(english));
    const { error } = await admin.from("sentence_skeletons").upsert({ sentence_id: sentenceId, english, items, model: MANUAL_SKELETON_MODEL, updated_at: new Date().toISOString() }, { onConflict: "sentence_id" });
    if (error) return json({ error: "정답을 저장하지 못했어요." }, 500);
    return json({ ok: true, items });
  }

  // 원장 정답이 등록된 문장도 예외 없이 AI 뼈대 검사를 거친다(원장 정답은 ★필수 규칙으로 따로 적용).
  const { data: existing, error: sErr } = await admin.from("sentence_skeletons").select("english,items,model,updated_at").eq("sentence_id", sentenceId).maybeSingle();
  if (sErr) return json({ error: "read failed" }, 500);
  const storedIsFragment = Array.isArray(existing?.items) && existing.items.every((r) => (r as { clause?: unknown })?.clause === "fragment");
  let items = existing && existing.english === english && reusableSkeleton(existing.model, STORED_MODEL) && mode !== "regenerate"
    ? parseSkeletonItems(existing.items, words(english).length, { allowFragment: storedIsFragment }) : null;
  const previousTeacherItems = existing?.english === english && String(existing?.model ?? "").startsWith("teacher#")
    ? parseSkeletonItems(existing.items, words(english).length, { allowFragment: storedIsFragment }) : null;
  // AI를 쓸 수 없을 때(크레딧 소진·장애) 수업이 멈추지 않도록, 형식만 빠진 저장 정답은 임시 채점용으로 남겨 둔다.
  const fallbackItems = items && (previousTeacherItems || !hasExpletiveSubject(items, words(english))) ? items : null;
  if (items?.some(i => requiresMainSubjectPattern(i, items!, words(english)) && !i.pattern)) items = null;
  // 옛 규칙으로 there/here를 주어로 저장한 AI 정답은 다시 만든다(선생님이 직접 고친 정답은 그대로 둔다).
  if (items && !previousTeacherItems && hasExpletiveSubject(items, words(english))) items = null;
  let regenerated = !items;
  if (!items) {
    try { items = await generate(english); } catch (e) {
      console.error("skeleton generation failed", e);
      if (!fallbackItems) return json({ ok: false, error: "AI 뼈대를 만들지 못했어요" }, 502);
    }
    if (!items && !fallbackItems) return json({ ok: false, error: "AI 응답을 읽지 못했어요" }, 502);
  }
  if (!items) {
    // 저장하지 않는다: AI가 돌아오면 다음 요청에서 형식까지 포함해 다시 만든다.
    items = fallbackItems!;
    regenerated = false;
  } else if (regenerated) {
    if (previousTeacherItems && mode !== "regenerate") {
      const merged = addMissingTeacherPatterns(previousTeacherItems, items, words(english));
      if (!merged) return json({ ok: false, error: "수정된 주어의 문장 형식을 확인해 주세요. 승인창에서 뼈대 정답을 수정할 수 있습니다." }, 409);
      items = merged;
    }
    items = excludeNeverFromVerbs(items, words(english));
    const { error } = await admin.from("sentence_skeletons").upsert(
      { sentence_id: sentenceId, english, items, model: previousTeacherItems && mode !== "regenerate" ? MANUAL_SKELETON_MODEL : STORED_MODEL, updated_at: new Date().toISOString() }, { onConflict: "sentence_id" });
    if (error) return json({ error: "save failed" }, 500);
  }

  items = excludeNeverFromVerbs(items, words(english));
  // AI의 가주어·진주어 중복 형식만 읽을 때 정리한다. 선생님 수정 정답과 저장된 답안은 그대로 둔다.
  if (!previousTeacherItems || mode === "regenerate") items = normalizeExtraposedSubjectPatterns(items, words(english));
  const allItems = items;
  items = skeletonItemsForRules(items, rules);
  const required = items.filter((item) => isRequiredSkeletonItem(item, curriculumLevel));
  const { data: att, error: aErr } = await admin.from("skeleton_check_attempts").select("wrong_count,passed_at").eq("user_id", u.user.id).eq("sentence_id", sentenceId).maybeSingle();
  if (aErr) return json({ error: "read failed" }, 500);
  let wrongCount = att?.wrong_count ?? 0;
  const answersFor = (n: number) => (isStaff || n >= WRONG_ATTEMPTS_BEFORE_REVEAL ? required : null);
  const base = { ok: true, gate: true, requiredTotal: required.length, revealAfter: WRONG_ATTEMPTS_BEFORE_REVEAL, curriculumLevel, verbalRequired };

  const saveAttempt = async (passed: boolean) => {
    const now = new Date().toISOString();
    const { error } = await admin.from("skeleton_check_attempts").upsert(
      { user_id: u.user.id, sentence_id: sentenceId, wrong_count: wrongCount, passed_at: passed ? now : null, updated_at: now },
      { onConflict: "user_id,sentence_id" });
    return { ok: !error, passedAt: passed ? now : null };
  };

  if (mode !== "check") {
    const passIsCurrent = !regenerated && !!att?.passed_at && new Date(att.passed_at).getTime() >= new Date(existing?.updated_at ?? 0).getTime();
    return json({ ...base, wrongCount, passedAt: (required.some(i => i.pattern || i.element === "conjunction")) && !passIsCurrent ? null : att?.passed_at ?? null, answers: answersFor(wrongCount), items: isStaff ? items : undefined });
  }

  const result = checkSkeleton(items, ranges ?? [], words(english), curriculumLevel, allItems);
  // 틀리면 횟수를 올리고 통과 기록을 지운다. 맞히면 횟수를 0으로 되돌려 다음 재학습은 처음부터 센다.
  wrongCount = result.passed ? 0 : isStaff ? wrongCount : wrongCount + 1;
  const saved = await saveAttempt(result.passed);
  if (!saved.ok) return json({ error: "save failed" }, 500);
  const passedAt = saved.passedAt;
  return json({
    ...base, passed: result.passed, passedAt, unmetCount: Math.max(result.unmet.length, result.wrongOwnerIds.length), wrongOwnerIds: result.wrongOwnerIds,
    wrongCount, answers: result.passed ? null : answersFor(wrongCount),
    // 정답이 공개된 뒤에는 그중 어느 항목이 아직 다른지도 알려 준다.
    unmet: !result.passed && answersFor(wrongCount) ? result.unmet : null,
    // 틀린 곳마다 학생이 실제로 고른 것(없으면 null)과, 정답에 없는데 덧붙인 S·V·O·C 표시.
    mine: !result.passed && answersFor(wrongCount) ? result.unmet.map((item) => studentPickFor(item, ranges ?? [])) : null,
    extra: !result.passed && answersFor(wrongCount) ? result.unexpected : null,
  });
});
