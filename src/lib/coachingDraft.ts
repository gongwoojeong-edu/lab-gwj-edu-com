import { MEMO_FIELD_KEYS, type StructuredMemo } from "@/lib/approvalMemo";
import { hasCoachingDraft, type CoachingDraft } from "../../supabase/functions/_shared/translationReviewPolicy";

export { hasCoachingDraft };
export type { CoachingDraft };

/**
 * 코칭 초안을 코칭 입력란 4칸에 합친다.
 * 선생님이 이미 적은 내용은 지우지 않고, 같은 문구가 없을 때만 줄을 바꿔 덧붙인다.
 */
export function mergeCoachingDraft(memo: StructuredMemo, draft: Partial<CoachingDraft> | null | undefined): StructuredMemo {
  const next = { ...memo };
  if (!draft) return next;
  for (const key of MEMO_FIELD_KEYS) {
    const text = (draft[key] ?? "").trim();
    if (!text) continue;
    const current = next[key].trim();
    if (!current) next[key] = text;
    else if (!current.includes(text)) next[key] = `${current}\n${text}`;
  }
  return next;
}
