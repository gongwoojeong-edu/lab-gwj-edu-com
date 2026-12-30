/**
 * 문장부호 성격 (분석 단계 필수 선택).
 * 위치·허용 선택지·AI 응답 규칙은 서버와 같은 punctuationReviewPolicy를 쓴다.
 * 종류를 늘릴 때는 PUNCTUATION_KINDS에만 추가한다.
 */
import { PUNCTUATION_KINDS, punctuationKindMatchesKey, scanPunctuation, type PunctMark, type PunctuationAnswer, type PunctuationTarget } from "../../supabase/functions/_shared/punctuationReviewPolicy";

export { PUNCTUATION_KINDS, punctuationKindMatchesKey, scanPunctuation };
export type { PunctMark, PunctuationAnswer, PunctuationTarget };

export const PUNCTUATION_NAMES: Record<PunctMark, string> = { ",": "콤마", ";": "세미콜론", '"': "큰따옴표", "—": "대시", "-": "하이픈", ":": "콜론" };

/**
 * 분석 화면의 조각(단어·문장부호 단위) → 그 조각에 걸린 대상 문장부호.
 * 조각이 원문과 순서대로 맞지 않으면 빈 결과 — 엉뚱한 부호에 답이 붙지 않게 기능을 끈다.
 * 누를 수 있는 조각(`clickable`)에 걸린 부호만 필수로 삼는다.
 */
export function mapPunctuationToUnits(text: string, units: { text: string; clickable: boolean }[]): { byUnit: Map<number, PunctuationTarget[]>; targets: PunctuationTarget[] } {
  const all = scanPunctuation(text);
  const byUnit = new Map<number, PunctuationTarget[]>();
  const required = new Set<number>();
  let pos = 0;
  for (let u = 0; u < units.length; u++) {
    const start = text.indexOf(units[u].text, pos);
    if (start < 0) return { byUnit: new Map(), targets: [] };
    const end = start + units[u].text.length;
    pos = end;
    if (!units[u].clickable) continue;
    const here = all.filter((t) => (t.charIndex >= start && t.charIndex < end) || (t.closeCharIndex != null && t.closeCharIndex >= start && t.closeCharIndex < end));
    if (here.length) byUnit.set(u, here);
    here.forEach((t) => { if (t.charIndex >= start && t.charIndex < end) required.add(t.markIndex); });
  }
  for (const [u, list] of byUnit) {
    const kept = list.filter((t) => required.has(t.markIndex));
    if (kept.length) byUnit.set(u, kept); else byUnit.delete(u);
  }
  return { byUnit, targets: all.filter((t) => required.has(t.markIndex)) };
}

export function isPunctuationAnswered(target: PunctuationTarget, answers: PunctuationAnswer[]): boolean {
  const a = answers.find((x) => x.markIndex === target.markIndex);
  return !!a && a.mark === target.mark && (target.mark === "-" ? a.kind.trim().length > 0 : PUNCTUATION_KINDS[target.mark].includes(a.kind));
}

/** 아직 성격을 고르지 않은 문장부호 (비어 있어야 다음 단계로 갈 수 있다) */
export function missingPunctuation(targets: PunctuationTarget[], answers: PunctuationAnswer[]): PunctuationTarget[] {
  return targets.filter((t) => !isPunctuationAnswered(t, answers));
}

/** 선생님 화면 한 줄: `, (however 뒤) → 부사 콤마` */
export function describePunctuation(target: PunctuationTarget, answers: PunctuationAnswer[]): string {
  const a = answers.find((x) => x.markIndex === target.markIndex && x.mark === target.mark);
  const where = target.after ? ` (${target.after} 뒤)` : " (문장 처음)";
  return `${PUNCTUATION_NAMES[target.mark]}${where} → ${a?.kind ?? "미선택"}`;
}
