/**
 * 문장부호 성격 (분석 단계 필수 선택).
 * 대상: 콤마 · 세미콜론 · 큰따옴표(여는 따옴표 하나로 한 쌍을 대표). 숫자 사이 콤마(1,000)는 제외.
 * 종류를 늘릴 때는 PUNCTUATION_KINDS 에만 추가한다.
 */
export type PunctMark = "," | ";" | '"' | "—" | "-" | ":";

export const PUNCTUATION_KINDS: Record<PunctMark, readonly string[]> = {
  ",": ["부사 콤마", "부연(삽입)", "동격", "병렬(나열)", "계속적용법"],
  ";": ["순접", "역접"],
  '"': ["인용", "강조", "비유"],
  "—": ["부연(삽입)", "계속적용법"],
  "-": [],
  ":": ["부연(삽입)", "계속적용법"],
};
export const PUNCTUATION_NAMES: Record<PunctMark, string> = { ",": "콤마", ";": "세미콜론", '"': "큰따옴표", "—": "대시", "-": "하이픈", ":": "콜론" };

export interface PunctuationTarget {
  /** 문장 안에서 대상 문장부호의 순번 (0부터) */
  markIndex: number;
  mark: PunctMark;
  charIndex: number;
  /** 큰따옴표의 닫는 따옴표 위치 */
  closeCharIndex?: number;
  /** 바로 앞 단어 (선생님 화면 표시용) */
  after: string;
}
export interface PunctuationAnswer { markIndex: number; mark: string; kind: string }

const isDigit = (c?: string) => !!c && c >= "0" && c <= "9";

export function scanPunctuation(text: string): PunctuationTarget[] {
  const out: PunctuationTarget[] = [];
  const added: PunctuationTarget[] = [];
  let open: PunctuationTarget | null = null;
  const push = (mark: PunctMark, i: number) => {
    const t: PunctuationTarget = { markIndex: out.length, mark, charIndex: i, after: text.slice(0, i).match(/([A-Za-z0-9'’-]+)[^A-Za-z0-9]*$/)?.[1] ?? "" };
    out.push(t);
    return t;
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === ",") {
      if (!(isDigit(text[i - 1]) && isDigit(text[i + 1]))) push(",", i);
    } else if (ch === ";") {
      push(";", i);
    } else if (ch === "“" || (ch === '"' && !open)) {
      open = push('"', i);
    } else if (ch === "”" || ch === '"') {
      if (open) { open.closeCharIndex = i; open = null; }
    } else if (ch === ":" || /[—–\-‐‑]/.test(ch)) {
      const mark: PunctMark = ch === ":" ? ":" : /[—–]/.test(ch) ? "—" : "-";
      added.push({ markIndex: 0, mark, charIndex: i, after: text.slice(0, i).match(/([A-Za-z0-9'’]+)[^A-Za-z0-9]*$/)?.[1] ?? "" });
    }
  }
  // Keep existing comma/semicolon/quote keys stable when adding new mark types.
  added.forEach((t, i) => { t.markIndex = out.length + i; });
  return [...out, ...added].sort((a, b) => a.charIndex - b.charIndex);
}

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
