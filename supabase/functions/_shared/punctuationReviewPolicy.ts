/** 문장부호 성격 판정 — 학생 화면·승인 화면·워크북·서버 판정이 같은 위치 규칙을 쓴다. */
export type PunctMark = "," | ";" | '"' | "—" | "-" | ":";
export const PUNCTUATION_KINDS: Record<PunctMark, readonly string[]> = {
  ",": ["부사구 콤마", "부사절 콤마", "부연(삽입)", "동격", "병렬(나열)", "계속적용법", "부사 콤마"],
  ";": ["순접", "역접"],
  '"': ["인용", "강조", "비유"],
  "—": ["부연(삽입)", "계속적용법"],
  "-": [],
  ":": ["부연(삽입)", "계속적용법"],
};
export interface PunctuationTarget {
  markIndex: number;
  mark: PunctMark;
  charIndex: number;
  closeCharIndex?: number;
  after: string;
}
export interface PunctuationAnswer { markIndex: number; mark: string; kind: string }
export type PunctuationVerdict = "correct" | "wrong" | "uncertain";
export interface PunctuationJudgment {
  mark_index: number;
  verdict: PunctuationVerdict;
  correct_kind: string;
  reason: string;
}

/** 예전 원장 정답의 넓은 '부사 콤마'는 새 부사구·부사절 선택과도 호환된다. */
export function punctuationKindMatchesKey(answerKind: string, keyKind: string): boolean {
  return answerKind === keyKind || (keyKind === "부사 콤마" && ["부사 콤마", "부사구 콤마", "부사절 콤마"].includes(answerKind));
}

/** AI에 보내는 항목 번호는 저장·응답 검증과 같은 markIndex를 쓴다. */
export function punctuationReviewPromptLine(target: PunctuationTarget, answer: PunctuationAnswer): string {
  return `#${target.markIndex} ${target.mark} after "${target.after || "(start)"}": student="${answer.kind}"; allowed=${PUNCTUATION_KINDS[target.mark].join(" | ")}`;
}

const isDigit = (c?: string) => !!c && c >= "0" && c <= "9";

/** 콤마·세미콜론·큰따옴표·대시·하이픈·콜론을 찾는다. 숫자 사이 콤마는 제외한다. */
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
  // 기존 콤마·세미콜론·따옴표의 저장 번호를 유지하면서 새 부호를 뒤에 붙인다.
  added.forEach((t, i) => { t.markIndex = out.length + i; });
  return [...out, ...added].sort((a, b) => a.charIndex - b.charIndex);
}

/** AI 응답을 실제 대상·선택지에 맞춰 정리한다. 학생 답과 같은 정답을 '틀림'으로 주면 판단 불가로 바꾼다. */
export function normalizePunctuationJudgments(value: unknown, targets: PunctuationTarget[], answers: PunctuationAnswer[]): PunctuationJudgment[] {
  if (!Array.isArray(value)) return [];
  const out = new Map<number, PunctuationJudgment>();
  for (const raw of value) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as Record<string, unknown>;
    const markIndex = Number(item.mark_index);
    const target = targets.find(t => t.markIndex === markIndex);
    if (!target || target.mark === "-" || out.has(markIndex)) continue;
    const answer = answers.find(a => a.markIndex === markIndex && a.mark === target.mark);
    if (!answer || !PUNCTUATION_KINDS[target.mark].includes(answer.kind)) continue;
    const rawVerdict = item.verdict;
    if (rawVerdict !== "correct" && rawVerdict !== "wrong" && rawVerdict !== "uncertain") continue;
    let verdict: PunctuationVerdict = rawVerdict;
    const correctKind = typeof item.correct_kind === "string" ? item.correct_kind.trim().slice(0, 60) : "";
    if (verdict === "wrong" && (!PUNCTUATION_KINDS[target.mark].includes(correctKind) || correctKind === answer.kind)) verdict = "uncertain";
    out.set(markIndex, {
      mark_index: markIndex,
      verdict,
      correct_kind: verdict === "correct" ? answer.kind : verdict === "wrong" ? correctKind : "",
      reason: typeof item.reason === "string" ? item.reason.trim().slice(0, 300) : "",
    });
  }
  return [...out.values()].sort((a, b) => a.mark_index - b.mark_index);
}
