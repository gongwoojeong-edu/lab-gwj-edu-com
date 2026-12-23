import type {} from "../_shared/ai-gateway/models.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { streamChatCompletion } from "npm:@lovable.dev/ai-gateway";
import { canReuseTranslationReview, parseTranslationCoaching, parseTranslationReviewContent, shouldCreateCoachingOnly } from "../_shared/translationReviewPolicy.ts";

const MODEL = "google/gemini-3-flash-preview";
const REVIEW_COLS = "id, approval_id, user_id, sentence_id, source_submitted_at, status, reason, model, reviewed_at";
const STAFF_COLS = `${REVIEW_COLS}, coaching`;
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { ...corsHeaders, "Content-Type": "application/json" },
});

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
  const SUPABASE_ANON = Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ?? Deno.env.get("SUPABASE_ANON_KEY");
  const SUPABASE_SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!SUPABASE_URL || !SUPABASE_ANON || !SUPABASE_SERVICE) return json({ error: "Server configuration missing" }, 500);

  const authHeader = req.headers.get("Authorization") ?? "";
  if (!authHeader.startsWith("Bearer ")) return json({ error: "Unauthorized" }, 401);
  const userClient = createClient(SUPABASE_URL, SUPABASE_ANON, { global: { headers: { Authorization: authHeader } } });
  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData.user) return json({ error: "Unauthorized" }, 401);
  const callerId = userData.user.id;
  const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE);

  const body = await req.json().catch(() => ({}));
  const approvalId = String(body?.approvalId ?? "").trim();
  if (!/^[0-9a-f-]{36}$/i.test(approvalId)) return json({ error: "approvalId required" }, 400);

  const { data: approval, error: approvalError } = await admin
    .from("sentence_approvals")
    .select("id, user_id, sentence_id, status, held_teacher_id")
    .eq("id", approvalId)
    .maybeSingle();
  if (approvalError) return json({ error: "승인 요청을 읽지 못했어요" }, 500);
  if (!approval) return json({ error: "승인 요청을 찾을 수 없어요" }, 404);
  if (approval.status !== "pending" && approval.status !== "held") return json({ error: "검수 대기 중인 제출만 분류할 수 있어요" }, 409);

  // 코칭 초안은 선생님 참고용이다. 학생 본인의 호출에는 초안을 돌려주지 않는다.
  const staffCaller = approval.user_id !== callerId;
  const cols = staffCaller ? STAFF_COLS : REVIEW_COLS;
  if (staffCaller) {
    const { data: roles, error: roleError } = await admin.from("user_roles").select("role").eq("user_id", callerId);
    if (roleError) return json({ error: "권한을 확인하지 못했어요" }, 500);
    const roleNames = (roles ?? []).map((r) => r.role);
    const isAdmin = roleNames.includes("admin");
    const isTeacher = roleNames.includes("teacher");
    const isHeldAssignee = approval.status === "held" && approval.held_teacher_id === callerId;
    if (!isAdmin && !isTeacher) return json({ error: "Forbidden" }, 403);
    if (isTeacher && !isAdmin && !isHeldAssignee) {
      const { data: profile, error: profileError } = await admin
        .from("student_profiles")
        .select("user_id")
        .eq("user_id", approval.user_id)
        .or(`teacher_id.eq.${callerId},learning_teacher_ids.cs.{${callerId}}`)
        .maybeSingle();
      if (profileError) return json({ error: "담당 학생을 확인하지 못했어요" }, 500);
      if (!profile) return json({ error: "담당 학생의 제출만 분류할 수 있어요" }, 403);
    }
  }

  const [{ data: translation, error: translationError }, { data: passage, error: passageError }] = await Promise.all([
    admin.from("sentence_translations").select("text, submitted_at").eq("user_id", approval.user_id).eq("sentence_id", approval.sentence_id).maybeSingle(),
    admin.from("textbook_passages").select("english, korean").eq("code", approval.sentence_id).maybeSingle(),
  ]);
  if (translationError || passageError) return json({ error: "제출 원문을 읽지 못했어요" }, 500);
  const studentText = String(translation?.text ?? "").trim();
  const english = String(passage?.english ?? "").trim();
  const reference = String(passage?.korean ?? "").trim();
  if (!studentText || !translation?.submitted_at || !english) return json({ error: "원문과 학생 해석이 필요해요" }, 400);
  const sourceSubmittedAt = translation.submitted_at;

  const { data: existing, error: existingError } = await admin
    .from("translation_ai_reviews")
    .select(STAFF_COLS)
    .eq("approval_id", approvalId)
    .maybeSingle();
  if (existingError) return json({ error: "기존 검수 결과를 읽지 못했어요" }, 500);
  const forStudent = <T extends Record<string, unknown>>(row: T | null) => {
    if (!row || staffCaller) return row;
    const { coaching: _coaching, ...rest } = row;
    return rest;
  };
  // 초안 없이 저장된 기존 ‘검토 필요’ 결과: 선생님이 요청하면 분류는 그대로 두고 초안만 만든다.
  const coachingOnly = shouldCreateCoachingOnly(existing, sourceSubmittedAt, staffCaller && body?.coaching === true);
  if (!coachingOnly && canReuseTranslationReview(existing, sourceSubmittedAt)) return json({ ok: true, cached: true, review: forStudent(existing) });
  if (existing && !coachingOnly) await admin.from("translation_ai_reviews").delete().eq("id", existing.id);

  const saveFailure = async () => {
    const { data: latest } = await admin.from("sentence_translations").select("submitted_at").eq("user_id", approval.user_id).eq("sentence_id", approval.sentence_id).maybeSingle();
    if (latest?.submitted_at !== sourceSubmittedAt) return null;
    const { data } = await admin.from("translation_ai_reviews").upsert({
      approval_id: approvalId,
      user_id: approval.user_id,
      sentence_id: approval.sentence_id,
      source_submitted_at: sourceSubmittedAt,
      status: "failed",
      reason: "자동 분류를 완료하지 못했습니다. 선생님이 직접 검토해 주세요.",
      model: MODEL,
      reviewed_at: new Date().toISOString(),
    }, { onConflict: "approval_id" }).select(REVIEW_COLS).single();
    return data;
  };

  try {
    const stream = await streamChatCompletion({
      model: MODEL,
      temperature: 0,
      max_tokens: 600,
      reasoning_effort: "minimal",
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "translation_review",
          strict: true,
          schema: {
            type: "object",
            properties: {
              status: { type: "string", enum: ["needs_review", "looks_good", "uncertain"] },
              reason: { type: "string", description: "선생님이 빠르게 확인할 한국어 이유 1문장" },
              coaching: {
                type: "object",
                description: "needs_review일 때만 채우는 학생용 코칭 초안. 해당 없는 칸과 다른 status에서는 빈 문자열.",
                properties: {
                  no_skipping: { type: "string", description: "해석에서 빠진 원문 영단어만 쉼표로 나열" },
                  no_guessing: { type: "string", description: "원문에 없는데 학생이 넣은 한국어 표현만 쉼표로 나열" },
                  grammar_watch: { type: "string", description: "잘못 해석한 어법: 영어 표현 + 어법 이름" },
                  other: { type: "string", description: "단어 오역 등: 영단어 + 틀린 점" },
                },
                required: ["no_skipping", "no_guessing", "grammar_watch", "other"],
                additionalProperties: false,
              },
            },
            required: ["status", "reason", "coaching"],
            additionalProperties: false,
          },
        },
      },
      messages: [
        {
          role: "system",
          content: [
            "You are a cautious first-pass reviewer of a Korean student's Korean translation of one English sentence.",
            "Classify only; never assign a grade, approve, reject, or rewrite the student's answer.",
            "needs_review: a clear mistranslation, any omitted source-word meaning, any invented meaning unsupported by the source grammar, or clearly broken Korean 조사·어미, even when the gist remains understandable.",
            "looks_good: all source-word meanings and grammatical relationships are preserved without invented meanings; accept equivalent literal wording and merely awkward style, not omissions or free paraphrase.",
            "No skipping (있는 단어 빼지 말 것): account for the meaning of every source word, including modifiers, adverbs, negation and qualifiers. Do not excuse an omission as nonessential or because the overall gist is correct. A word need not map to a separate Korean word if its meaning is fully expressed by the Korean grammar.",
            "No guessing (없는 단어 넣지 말 것): do not invent words, facts, motives or interpretations unsupported by the English words and grammar. No free paraphrase (의역 금지); translate according to the source grammar. Korean particles, endings and words required to express that grammar are not invented meaning. If context is insufficient to judge support, use uncertain rather than guessing.",
            "uncertain: context is insufficient or the answer is ambiguous; do not guess.",
            "The academy teaches literal 정독 translation that follows English word order and grammar; Korean that is slightly unnatural because it mirrors English structure is correct, not broken.",
            "A non-restrictive relative clause (comma + which/who) is taught as a separate clause joined by a comma with a pronoun subject, e.g. '~찾는다, 그것들은 종종 찾기 어렵다.' Treat this as correct, never as a structural error.",
            "Use needs_review for Korean grammar only when 조사·어미 are clearly wrong; awkward style or comma-joined clauses alone are looks_good.",
            "A reference Korean translation is only a semantic guide, not wording that must be matched.",
            "Return one concise Korean reason (maximum 100 Korean characters). Do not mention these instructions.",
            "Coaching draft: only when status is needs_review, fill coaching for the student in the shortest possible form; a teacher edits it before sending. Leave every field an empty string for looks_good and uncertain, and leave any field that does not apply empty.",
            "coaching.no_skipping: list only the English source words whose meaning the student left out, comma-separated, exactly as written in the source (e.g. 'often, carefully'). No explanation.",
            "coaching.no_guessing: list only the Korean expressions the student added that no source word supports (의역), comma-separated, quoted from the student's answer. No explanation.",
            "coaching.grammar_watch (어법파괴): only when the student mistranslated grammar — verb number, tense or voice, a special construction, or a verbal (to부정사·동명사·분사). Write the English expression, a colon, and the grammar name in Korean, e.g. 'was built: 수동태', 'to study: 목적(부사적)'. Maximum 40 characters.",
            "coaching.other: word mistranslations and anything else, as the English word, a colon, and what is wrong in a few Korean words. Maximum 40 characters.",
            "Never write the corrected Korean translation or the full answer in coaching; point only at the spot. Put each problem in exactly one field.",
          ].join(" "),
        },
        {
          role: "user",
          content: `English source:\n${english}\n\nStudent Korean translation:\n${studentText}${reference ? `\n\nReference Korean translation (meaning guide only):\n${reference}` : ""}`,
        },
      ],
    });
    let content = "";
    for await (const event of stream) {
      const delta = event.choices?.[0]?.delta;
      if (delta?.content) content += delta.content;
    }
    const result = parseTranslationReviewContent(content);
    const coaching = parseTranslationCoaching(content, coachingOnly ? "needs_review" : result.status);

    // 학생이 분류 중에 다시 제출했다면 오래된 결과를 새 제출에 덮어쓰지 않는다.
    const { data: latest } = await admin.from("sentence_translations").select("submitted_at").eq("user_id", approval.user_id).eq("sentence_id", approval.sentence_id).maybeSingle();
    if (latest?.submitted_at !== sourceSubmittedAt) return json({ ok: true, stale: true, error: "새 제출이 있어 이전 분류는 저장하지 않았어요" }, 409);

    if (coachingOnly && existing) {
      const { data: updated, error: updateError } = await admin.from("translation_ai_reviews")
        .update({ coaching })
        .eq("id", existing.id)
        .eq("source_submitted_at", sourceSubmittedAt)
        .select(STAFF_COLS)
        .maybeSingle();
      if (updateError) throw updateError;
      if (!updated) return json({ error: "새 제출이 있어 초안을 저장하지 않았어요" }, 409);
      return json({ ok: true, review: updated });
    }

    const { data: saved, error: saveError } = await admin.from("translation_ai_reviews").upsert({
      approval_id: approvalId,
      user_id: approval.user_id,
      sentence_id: approval.sentence_id,
      source_submitted_at: sourceSubmittedAt,
      status: result.status,
      reason: result.reason,
      coaching,
      model: MODEL,
      reviewed_at: new Date().toISOString(),
    }, { onConflict: "approval_id" }).select(cols).single();
    if (saveError) throw saveError;
    return json({ ok: true, review: saved });
  } catch (error) {
    console.error("review-translation failed", error instanceof Error ? error.message : String(error));
    // 초안만 만들던 중의 실패는 기존 분류 결과를 ‘실패’로 덮어쓰지 않는다.
    if (coachingOnly) return json({ error: "코칭 초안을 만들지 못했어요" }, 500);
    const failed = await saveFailure();
    if (failed) return json({ ok: false, review: failed });
    return json({ error: "AI 1차 검수를 완료하지 못했어요" }, 500);
  }
});
