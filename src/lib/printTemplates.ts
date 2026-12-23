// ============================================================
// printTemplates — 순수 HTML 인쇄 템플릿
// React 컴포넌트/Router/Auth 부팅을 거치지 않고
// hidden iframe 에 직접 주입하기 위한 문자열 빌더 모음.
//
// 원칙:
//   - 인라인 CSS + @media print
//   - 외부 폰트/이미지 로드 없음 (시스템 폰트 사용)
//   - lucide/Button/QR 등 React 의존성 없음
//   - 데이터는 호출자가 미리 fetch 해서 payload 로 넘긴다
// ============================================================
import { emphasizeEnglishHtml, type WorkbookEmphasis } from "./workbookEmphasisMeta";
import type { ClozeSegment } from "./handoutCloze";
import type { CompareDetailRow, FlatWordUnit } from "./analysisCompare";
import { gradeBadgeHtml, redoRoundBadgeHtml } from "./gradeMeta";
import { classSessionBadgeHtml, type ClassSessionSummary } from "./classSessionMeta";
// 인쇄 iframe(about:blank)에서도 무조건 잡히도록 base64 data URI로 인라인
import gwjLogoUrl from "@/assets/gwj-edu-logo.png";

// 로고를 base64 data URI로 캐시 — about:blank 인쇄 iframe에서도 무조건 표시
let __logoDataUri = "";
const assetToDataUri = async (url: string): Promise<string> => {
  const res = await fetch(url);
  const blob = await res.blob();
  return new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(typeof r.result === "string" ? r.result : "");
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
};
const ensureLogoDataUri = async (): Promise<string> => {
  if (__logoDataUri) return __logoDataUri;
  try {
    __logoDataUri = await assetToDataUri(gwjLogoUrl);
  } catch {
    __logoDataUri = "";
  }
  return __logoDataUri;
};
if (typeof window !== "undefined") void ensureLogoDataUri();
export { ensureLogoDataUri };
const absLogoUrl = (): string => __logoDataUri || gwjLogoUrl;


// ============================================================
// 학생 owner_progress 라벨 포맷터 (인쇄용)
//   pos / noun / adj / adv / verb / etc 를 한 줄 라벨로 변환
// ============================================================
interface AnyProgressLite {
  pos?: string | null;
  noun?: { form?: string | null; element?: string | null; role?: string | null; subrole?: string | null } | null;
  adj?: { form?: string | null; element?: string | null; role?: string | null } | null;
  adv?: { form?: string | null; subtype?: string | null; role?: string | null } | null;
  etc?: { kind?: string | null; role?: string | null } | null;
  verb?: {
    pattern?: string | null;
    number?: string | null;
    tense?: string | null;
    aspect?: string | null;
    voice?: string | null;
    proverb?: string | null;
  } | null;
}
const POS_KO: Record<string, string> = {
  noun: "명사",
  verb: "동사",
  adj: "형용사",
  adv: "부사",
  etc: "기타",
};
const formatProgressLabel = (p: AnyProgressLite | undefined | null): string => {
  if (!p || !p.pos) return "";
  const head = POS_KO[p.pos] ?? p.pos;
  const parts: string[] = [];
  switch (p.pos) {
    case "noun": {
      if (p.noun?.form) parts.push(p.noun.form);
      if (p.noun?.element) parts.push(p.noun.element);
      if (p.noun?.role) parts.push(p.noun.role);
      if (p.noun?.subrole) parts.push(p.noun.subrole);
      break;
    }
    case "adj": {
      if (p.adj?.form) parts.push(p.adj.form);
      if (p.adj?.element) parts.push(p.adj.element);
      if (p.adj?.role) parts.push(p.adj.role);
      break;
    }
    case "adv": {
      if (p.adv?.form) parts.push(p.adv.form);
      if (p.adv?.subtype) parts.push(p.adv.subtype);
      if (p.adv?.role) parts.push(p.adv.role);
      break;
    }
    case "etc": {
      if (p.etc?.kind) parts.push(p.etc.kind);
      if (p.etc?.role) parts.push(p.etc.role);
      break;
    }
    case "verb": {
      if (p.verb?.pattern) parts.push(p.verb.pattern);
      if (p.verb?.tense) parts.push(p.verb.tense);
      if (p.verb?.aspect) parts.push(p.verb.aspect);
      if (p.verb?.voice) parts.push(p.verb.voice);
      if (p.verb?.number) parts.push(p.verb.number);
      if (p.verb?.proverb) parts.push(p.verb.proverb);
      break;
    }
  }
  const tail = parts.filter(Boolean).join("·");
  return tail ? `${head}·${tail}` : head;
};

const escapeHtml = (s: string): string =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

/** 구문 워크북의 각 활동 제목 아래에 공통 학습방법을 표시한다. */
export const workbookStudyGuideHtml = (activity: "analysis" | "translation" | "structure" | "keywords" | "gist" | "writing" | "grammar" | "vocabulary" | "rewriting"): string => {
  const guides = {
    analysis: "주어(□)·동사(○)·목적어(△)·보어(▽)·수식어(괄호)로 표시하여 문장을 분석하세요.",
    translation: "문장성분 및 영어 어법에 맞춰 한글순으로 정확히 해석하세요.",
    structure: "글의 핵심 내용과 흐름을 구조도로 연결하여 정리하세요.",
    keywords: "글의 핵심 내용을 나타내는 영어 키워드를 적으세요.",
    gist: "글의 중심 내용을 한글 주제문 한 문장으로 정리하세요.",
    writing: "한글해석을 보고 문장성분과 어법에 맞춰 영어로 써보세요.",
    grammar: "본문의 주요 어법을 찾아 예문과 함께 정리하세요.",
    vocabulary: "주요 어휘의 뜻과 유의어·반의어를 정리하세요.",
    rewriting: "틀린 어법을 고친 뒤 원문을 가리고 다시 영작하세요.",
  };
  return `<div class="meta" style="font-size:8pt;line-height:1.5;margin:0 0 1.5mm;break-inside:avoid;break-after:avoid;">${escapeHtml(guides[activity])}</div>`;
};

const nowStamp = (): string => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const COMMON_HEAD = `
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<style>
  @page { size: A4 portrait; margin: 7mm 8mm; }
  html, body { background: #fff; margin: 0; padding: 0; }
  body {
    font-family: 'Noto Sans KR', 'Apple SD Gothic Neo', 'Malgun Gothic', system-ui, sans-serif;
    color: #000;
    font-size: 10pt;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  * { box-sizing: border-box; }
  .page { width: 194mm; min-height: 283mm; margin: 0 auto; padding: 0; page-break-after: always; }
  .page:last-child { page-break-after: auto; }
  .header {
    display: flex; justify-content: space-between; align-items: flex-end;
    padding: 2mm 2mm; border-bottom: 2pt solid #000;
  }
  .eyebrow { font-size: 7pt; font-weight: 700; letter-spacing: 0.18em; text-transform: uppercase; }
  .title { font-size: 12pt; font-weight: 800; }
  .meta { font-size: 8pt; color: #333; line-height: 1.4; }
  .section { padding: 2mm 2mm; }
  .section-title {
    font-size: 9.5pt; font-weight: 700; margin-bottom: 1.5mm;
    border-left: 2pt solid #000; padding-left: 2mm;
  }

  @media print {
    body { background: #fff !important; }
  }
</style>
`;

const wrapDoc = (title: string, body: string): string =>
  `<!DOCTYPE html><html lang="ko"><head><title>${escapeHtml(title)}</title>${COMMON_HEAD}</head><body>${body}<script>try{window.__LOVABLE_PRINT_READY=true;}catch(e){}</script></body></html>`;

// ============================================================
// 구문 HO
// ============================================================
export interface HandoutPayload {
  passageCode: string;
  important?: boolean;
  topicSentence?: boolean;
  /** 선생님 평가 등급 (sentence_progress.last_grade) — 헤더 배지 */
  grade?: string | null;
  /** 재학습 회차 (sentence_approvals.attempt_no) — 2 이상만 "재학습 N회" 배지 */
  redoRound?: number | null;
  /** 수업에서 다룬 기록 (횟수·최근 날짜) */
  classSession?: ClassSessionSummary | null;
  english: string;
  /** 틀린 지시어·문장부호 — 원문에 굵게 */
  emphasis?: WorkbookEmphasis | null;
  segments: ClozeSegment[] | null;
  structureHint: string | null;
  studentName: string | null;
  studentNo: string | null;
  studentTranslation: string;
}

export const buildHandoutPrintHtml = (p: HandoutPayload): string => {
  const stamp = nowStamp();
  const passageHtml = p.segments
    ? p.segments
        .map((s) =>
          s.kind === "cloze" && s.choices
            ? `<span class="cloze">[ ${escapeHtml(s.choices[0])} / ${escapeHtml(s.choices[1])} ]</span> `
            : `${escapeHtml(s.text)} `,
        )
        .join("")
    : emphasizeEnglishHtml(p.english, p.emphasis);

  const sName = p.studentName ? escapeHtml(p.studentName) : "_______";
  const sNo = p.studentNo ? `(${escapeHtml(p.studentNo)})` : "";
  const trans = p.studentTranslation ? escapeHtml(p.studentTranslation) : "&nbsp;";

  const hintLine = p.structureHint
    ? ` · 핵심 흐름: ${escapeHtml(p.structureHint)}`
    : "";

  const body = `
<style>
  .passage { line-height: 2.5; font-size: 11pt; letter-spacing: 0.01em; }
  .cloze {
    display: inline-block; border: 1pt solid #000;
    padding: 0.5mm 1.5mm; margin: 0 0.5mm; font-weight: 600; white-space: nowrap;
  }
  .trans-box {
    min-height: 28mm; border: 0.5pt dashed #555; padding: 2mm;
    font-size: 10pt; line-height: 1.6; white-space: pre-wrap;
  }
  .grid-box {
    min-height: 90mm;
    background-image:
      linear-gradient(#bbb 0.3pt, transparent 0.3pt),
      linear-gradient(90deg, #bbb 0.3pt, transparent 0.3pt);
    background-size: 4mm 4mm;
    border: 0.5pt solid #000;
  }
  .write-lines { display: flex; flex-direction: column; gap: 6mm; padding-top: 4mm; }
  .write-line { border-bottom: 0.5pt solid #000; height: 0; }
  .gist-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 4mm; padding: 0 2mm 2mm; }
</style>

<div class="page">
  <div class="header">
    <div>
      <div class="eyebrow">Gongwoojeong · Hand-out</div>
      <div class="title">공우정바른학원 · 영어 학습지</div>
      <div class="meta">${escapeHtml(p.passageCode)}${p.important ? " · ★ 중요문장" : ""}${p.topicSentence ? " · ⚑ 주제문" : ""}${redoRoundBadgeHtml(p.redoRound)}${classSessionBadgeHtml(p.classSession)}${gradeBadgeHtml(p.grade)}${hintLine}</div>
      <div class="meta">학생: ${sName} ${sNo}</div>
    </div>
    <div class="meta" style="text-align:right">
      <div>출력: ${stamp}</div>
      <div>1 / 2</div>
    </div>
  </div>
  <div class="section">
    <div class="section-title">① 지문 — 어법을 고르고 구문 기호로 분석</div>
    ${workbookStudyGuideHtml("analysis")}
    <div class="passage">${passageHtml}</div>
  </div>
  <div class="section">
    <div class="section-title">② 한글 해석</div>
    ${workbookStudyGuideHtml("translation")}
    <div class="trans-box">${trans}</div>
  </div>
</div>

<div class="page">
  <div class="header">
    <div>
      <div class="eyebrow">Gongwoojeong · Hand-out</div>
      <div class="title">공우정바른학원 · 구조도 · 지스트 · 영작</div>
      <div class="meta">${escapeHtml(p.passageCode)}${p.important ? " · ★ 중요문장" : ""}${p.topicSentence ? " · ⚑ 주제문" : ""}${redoRoundBadgeHtml(p.redoRound)}${classSessionBadgeHtml(p.classSession)}${gradeBadgeHtml(p.grade)} · ${sName} ${sNo}</div>
    </div>
    <div class="meta" style="text-align:right">
      <div>출력: ${stamp}</div>
      <div>2 / 2</div>
    </div>
  </div>
  <div class="section">
    <div class="section-title">③ 구조도</div>
    ${workbookStudyGuideHtml("structure")}
    <div class="grid-box"></div>
  </div>
  <div class="section">
    <div class="section-title">핵심 키워드</div>
    ${workbookStudyGuideHtml("keywords")}
    <div style="display:flex;align-items:flex-end;gap:3mm;padding:1mm 0;">
      <span style="font-size:7.5pt;color:#666;font-family:monospace;">${escapeHtml(p.passageCode)}</span>
      <span style="flex:1;border-bottom:0.5pt solid #000;height:4.5mm;"></span>
      <span style="flex:1;border-bottom:0.5pt solid #000;height:4.5mm;"></span>
      <span style="flex:1;border-bottom:0.5pt solid #000;height:4.5mm;"></span>
    </div>
  </div>
  <div class="gist-grid">
    <div>
      <div class="section-title">④ 지스트 (주제문장)</div>
    ${workbookStudyGuideHtml("gist")}
      <div class="write-lines">
        <div class="write-line"></div><div class="write-line"></div>
        <div class="write-line"></div><div class="write-line"></div>
      </div>
    </div>
    <div>
      <div class="section-title">⑤ 영작</div>
    ${workbookStudyGuideHtml("writing")}
      <div class="write-lines">
        <div class="write-line"></div><div class="write-line"></div>
        <div class="write-line"></div><div class="write-line"></div>
      </div>
    </div>
  </div>
  <div class="section">
    <div class="section-title">⑥ 주요 어법 정리</div>
    ${workbookStudyGuideHtml("grammar")}
    <div class="write-lines">
      <div class="write-line"></div><div class="write-line"></div>
      <div class="write-line"></div><div class="write-line"></div>
      <div class="write-line"></div><div class="write-line"></div>
    </div>
  </div>
</div>

`;
  return wrapDoc(`HO ${p.passageCode}`, body);
};

// ============================================================
// 유닛 통합 HO (unit_only 모드 전용)
//   · 통합 한글해석본: 영문 한 줄 + 학생 한글해석 한 줄, 자연 페이지 분할
//   · 유닛 끝: 구조도 1장 + 지스트/영작 (한 번만)
// ============================================================
export interface UnitOnlyHandoutItem {
  passageCode: string;
  english: string;
  /** 학생 제출 한글해석 — 비어 있으면 "(미제출)" */
  studentTranslation: string;
}
export interface UnitOnlyHandoutPayload {
  unitTitle: string;
  unitCode: string;
  studentName: string | null;
  studentNo: string | null;
  items: UnitOnlyHandoutItem[];
}

export const buildUnitOnlyHandoutHtml = (p: UnitOnlyHandoutPayload): string => {
  const stamp = nowStamp();
  const sName = p.studentName ? escapeHtml(p.studentName) : "_______";
  const sNo = p.studentNo ? `(${escapeHtml(p.studentNo)})` : "";
  const headerMeta = `${escapeHtml(p.unitCode)} · 학생: ${sName} ${sNo}`;

  const rows = p.items
    .map((it, i) => {
      const en = escapeHtml(it.english);
      const ko = it.studentTranslation && it.studentTranslation.trim()
        ? escapeHtml(it.studentTranslation)
        : '<span class="muted">(미제출)</span>';
      return `
        <div class="srow">
          <div class="srow-head">
            <span class="num">${i + 1}.</span>
            <span class="code">${escapeHtml(it.passageCode)}</span>
          </div>
          <div class="en">${en}</div>
          <div class="ko"><b>해석:</b> ${ko}</div>
        </div>`;
    })
    .join("");

  // 스타일 — passage 내 자동 페이지 분할 허용 (.srow 단위 break-inside:avoid)
  const body = `
<style>
  .uo-passage-page { padding: 1.5mm 2mm; }
  .srow {
    padding: 2mm 0 2.5mm; border-bottom: 0.3pt dashed #aaa;
    break-inside: avoid; page-break-inside: avoid;
  }
  .srow:last-child { border-bottom: none; }
  .srow-head { font-size: 8.5pt; color: #444; margin-bottom: 1mm; }
  .srow-head .num { font-weight: 700; margin-right: 1.5mm; }
  .srow-head .code { font-family: ui-monospace, "SF Mono", Menlo, monospace; }
  .srow .en { font-size: 11pt; line-height: 1.7; padding: 0.5mm 0; }
  .srow .ko {
    font-size: 10pt; line-height: 1.6; color: #c2c2c2; padding: 1mm 0 0;
    min-height: 6mm; border-left: 1.5pt solid #999; padding-left: 2mm; margin-top: 1mm;
    -webkit-print-color-adjust: exact; print-color-adjust: exact;
  }
  .srow .ko b { color: #444; }
  .srow .ko .muted { color: #d8d8d8; }
  .uo-end-page { padding: 1.5mm 2mm; }
  .uo-end-grid {
    min-height: 90mm;
    background-image:
      linear-gradient(#bbb 0.3pt, transparent 0.3pt),
      linear-gradient(90deg, #bbb 0.3pt, transparent 0.3pt);
    background-size: 4mm 4mm;
    border: 0.5pt solid #000;
  }
  .uo-end-write { display: flex; flex-direction: column; gap: 6mm; padding-top: 4mm; }
  .uo-end-write-line { border-bottom: 0.5pt solid #000; height: 0; }
  .uo-end-grid-cols { display: grid; grid-template-columns: 1fr 1fr; gap: 4mm; padding: 0 0 4mm; }
</style>

<!-- 통합 한글해석본 (1~N 페이지, 자동 분할) -->
<div class="page uo-passage-page">
  <div class="header">
    <div>
      <div class="eyebrow">Gongwoojeong · Unit Hand-out</div>
      <div class="title">유닛 통합 한글해석본 · ${escapeHtml(p.unitTitle)}</div>
      <div class="meta">${headerMeta}</div>
    </div>
    <div class="meta" style="text-align:right">
      <div>출력: ${stamp}</div>
      <div>지문 ${p.items.length}건</div>
    </div>
  </div>
  <div class="section">
    <div class="section-title">유닛 본문 — 영문 + 학생 제출 한글해석 <span style="font-weight:400;font-size:8pt;color:#777">(흐린 글씨 · 따라쓰기·고쳐쓰기)</span></div>
    ${workbookStudyGuideHtml("analysis")}
    ${workbookStudyGuideHtml("translation")}
    ${rows || '<div class="srow"><div class="ko">(완료 지문 없음)</div></div>'}
  </div>
</div>

<!-- 유닛 끝 — 구조도 + 지스트 + 영작 (한 번만) -->
<div class="page uo-end-page">
  <div class="header">
    <div>
      <div class="eyebrow">Gongwoojeong · Unit Hand-out</div>
      <div class="title">유닛 마무리 · 구조도 · 지스트 · 영작</div>
      <div class="meta">${headerMeta}</div>
    </div>
    <div class="meta" style="text-align:right">
      <div>출력: ${stamp}</div>
      <div>유닛 정리</div>
    </div>
  </div>
  <div class="section">
    <div class="section-title">① 구조도</div>
    ${workbookStudyGuideHtml("structure")}
    <div class="uo-end-grid"></div>
  </div>
  <div class="uo-end-grid-cols" style="padding: 0 2mm 2mm;">
    <div>
      <div class="section-title">② 지스트 (한글, 한문장으로 주제쓰기)</div>
      <div class="uo-end-write">
        <div class="uo-end-write-line"></div><div class="uo-end-write-line"></div>
        <div class="uo-end-write-line"></div><div class="uo-end-write-line"></div>
      </div>
    </div>
    <div>
      <div class="section-title">③ 영작</div>
    ${workbookStudyGuideHtml("writing")}
      <div class="uo-end-write">
        <div class="uo-end-write-line"></div><div class="uo-end-write-line"></div>
        <div class="uo-end-write-line"></div><div class="uo-end-write-line"></div>
      </div>
    </div>
  </div>
  <div class="section" style="padding: 0 2mm 2mm;">
    <div class="section-title">④ 주요 어법 정리</div>
    ${workbookStudyGuideHtml("grammar")}
    <div class="uo-end-write">
      <div class="uo-end-write-line"></div><div class="uo-end-write-line"></div>
      <div class="uo-end-write-line"></div><div class="uo-end-write-line"></div>
      <div class="uo-end-write-line"></div><div class="uo-end-write-line"></div>
    </div>
  </div>
</div>

`;
  return wrapDoc(`Unit HO ${p.unitCode}`, body);
};


export type WordMode = "ko" | "en" | "mix";

export interface WordPayload {
  passageCode: string;
  studentName: string | null;
  studentNo: string | null;
  scope: "wrong" | "all";
  mode: WordMode;
  items: Array<{ word: string; expected: string }>;
}

export const buildWordPrintHtml = (p: WordPayload): string => {
  const stamp = nowStamp();
  const sName = p.studentName ? escapeHtml(p.studentName) : "_______";
  const sNo = p.studentNo ? `(${escapeHtml(p.studentNo)})` : "";
  const modeLabel =
    p.mode === "ko" ? "한글 채우기" : p.mode === "en" ? "영어 채우기" : "혼합";
  const scopeLabel = p.scope === "wrong" ? "오답 단어 학습지" : "전체 단어 학습지";

  const blankSideOf = (i: number): "ko" | "en" =>
    p.mode === "ko" ? "ko" : p.mode === "en" ? "en" : i % 2 === 0 ? "ko" : "en";

  const half = Math.ceil(p.items.length / 2);
  const left = p.items.slice(0, half);
  const right = p.items.slice(half);

  const renderRow = (
    it: { word: string; expected: string },
    idx0: number,
  ): string => {
    const side = blankSideOf(idx0);
    const idx = idx0 + 1;
    const en =
      side === "en"
        ? `<div class="cell en blank">______</div>`
        : `<div class="cell en">${escapeHtml(it.word)}</div>`;
    const ko =
      side === "ko"
        ? `<div class="cell ko blank">______</div>`
        : `<div class="cell ko">${escapeHtml(it.expected || "—")}</div>`;
    return `<div class="row"><div class="num">${idx}.</div>${en}${ko}</div>`;
  };

  const body = `
<style>
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 4mm; padding: 4mm 5mm; }
  .col { display: flex; flex-direction: column; }
  .row {
    display: grid; grid-template-columns: 7mm 1fr 1fr; gap: 2mm;
    align-items: end; border-bottom: 0.5pt solid #000;
    padding: 2mm 0; min-height: 9mm;
  }
  .num { font-size: 8pt; color: #444; text-align: right; padding-right: 1mm; }
  .en { font-size: 11pt; font-weight: 600; }
  .ko { font-size: 9.5pt; color: #333; }
  .blank { color: transparent; }
  .empty { padding: 24mm; text-align: center; font-size: 11pt; color: #555; }
</style>
<div class="page">
  <div class="header">
    <div>
      <div class="eyebrow">Gongwoojeong · Word Hand-out</div>
      <div class="title">단어 HO · ${escapeHtml(p.passageCode)}</div>
      <div class="meta">${scopeLabel} · ${modeLabel} · ${p.items.length}문항</div>
    </div>
    <div class="meta" style="text-align:right">
      <div>학생: <b>${sName}</b> ${sNo}</div>
      <div>출력: ${stamp}</div>
      <div>점수: ___ / ${p.items.length}</div>
    </div>
  </div>
  ${
    p.items.length === 0
      ? `<div class="empty">출제할 단어가 없습니다.</div>`
      : `<div class="grid">
          <div class="col">${left.map((it, i) => renderRow(it, i)).join("")}</div>
          <div class="col">${right.map((it, i) => renderRow(it, half + i)).join("")}</div>
        </div>`
  }
</div>
`;
  return wrapDoc(`Word ${p.passageCode}`, body);
};

export type PrintPaperSize = "A4" | "B5";

export const buildWordUnitCompactPrintHtml = (
  p: WordPayload,
  paperSize: PrintPaperSize = "B5",
  showStudentHeader = true,
  answerKey = false,
): string => {
  const stamp = nowStamp();
  const sName = p.studentName ? escapeHtml(p.studentName) : "_______";
  const sNo = p.studentNo ? `(${escapeHtml(p.studentNo)})` : "";
  const modeLabel =
    p.mode === "ko" ? "한글 채우기" : p.mode === "en" ? "영어 채우기" : "혼합";
  // B5는 폭이 좁아서 컬럼 임계치를 더 낮게 잡는다
  const columnCount = paperSize === "B5"
    ? (p.items.length > 72 ? 3 : 2)
    : (p.items.length > 84 ? 4 : p.items.length > 36 ? 3 : 2);
  // B5(176×250) margin 8mm → 내용폭 160mm / A4(210×297) margin 8mm → 194mm
  const pageWidthMm = paperSize === "B5" ? 160 : 194;
  const pageSizeRule = paperSize === "B5" ? "B5 portrait" : "A4 portrait";
  const rowsPerColumn = Math.max(1, Math.ceil(p.items.length / columnCount));
  const columns = Array.from({ length: columnCount }, (_, col) =>
    p.items.slice(col * rowsPerColumn, (col + 1) * rowsPerColumn),
  );
  const blankSideOf = (i: number): "ko" | "en" =>
    p.mode === "ko" ? "ko" : p.mode === "en" ? "en" : i % 2 === 0 ? "ko" : "en";
  const renderRow = (it: { word: string; expected: string }, idx0: number): string => {
    if (answerKey) {
      // 답지 모드: 양쪽 모두 정답으로 채움
      return `<div class="compact-row ans"><span class="compact-num">${idx0 + 1}.</span><span class="compact-en">${escapeHtml(it.word)}</span><span class="compact-ko">${escapeHtml(it.expected || "—")}</span></div>`;
    }
    const side = blankSideOf(idx0);
    const en = side === "en" ? `<span class="answer-blank"></span>` : escapeHtml(it.word);
    const ko = side === "ko" ? `<span class="answer-blank"></span>` : escapeHtml(it.expected || "—");
    return `<div class="compact-row"><span class="compact-num">${idx0 + 1}.</span><span class="compact-en">${en}</span><span class="compact-ko">${ko}</span></div>`;
  };

  const body = `
<style>
  @page { size: ${pageSizeRule}; margin: 6mm 7mm; }
  html, body { background: #fff; margin: 0; padding: 0; }
  body {
    font-family: 'Noto Sans KR', 'Apple SD Gothic Neo', 'Malgun Gothic', system-ui, sans-serif;
    color: #000; font-size: 9pt;
    -webkit-print-color-adjust: exact; print-color-adjust: exact;
  }
  * { box-sizing: border-box; }
  .word-unit-page {
    width: ${pageWidthMm}mm; margin: 0 auto;
    page-break-after: auto; page-break-inside: avoid;
    position: relative; padding-bottom: 3mm;
  }
  .compact-header {
    display: flex; align-items: center; gap: 3mm; flex-wrap: wrap;
    padding-bottom: 0.8mm; border-bottom: 0.5pt solid #999; margin-bottom: 1.5mm;
  }
  .compact-title { font-size: 10pt; font-weight: 800; letter-spacing: -0.01em; }
  .compact-meta { font-size: 7pt; color: #555; }
  .compact-meta b { color: #111; }
  .compact-meta-right { margin-left: auto; }
  .compact-watermark { display: none !important; }
  .compact-logo { height: 6mm; width: auto; display: block; }
  .compact-grid { position: relative; z-index: 1; display: grid; grid-template-columns: repeat(${columnCount}, minmax(0, 1fr)); gap: 1mm 4mm; }
  .compact-col { display: flex; flex-direction: column; }
  .compact-row {
    display: grid; grid-template-columns: 4.5mm minmax(0, 1fr) minmax(0, 1fr);
    gap: 1.2mm; align-items: end; min-height: ${columnCount >= 4 ? "4.6mm" : "5mm"};
    padding: 0.2mm 0;
    break-inside: avoid;
  }
  .compact-col .compact-row:nth-child(even) { background: rgba(246,246,246,0.85); }
  .compact-num { font-size: 6.5pt; color: #888; text-align: right; padding-right: 0.5mm; }
  .compact-en { min-width: 0; font-size: ${columnCount >= 4 ? "7.5pt" : "8.4pt"}; font-weight: 700; overflow-wrap: anywhere; line-height: 1.15; }
  .compact-ko { min-width: 0; font-size: ${columnCount >= 4 ? "7pt" : "7.8pt"}; color: #222; overflow-wrap: anywhere; line-height: 1.15; }
  .answer-blank { display: inline-block; width: 100%; min-width: 12mm; height: 1em; border-bottom: 0.4pt solid #555; }
  .compact-empty { padding: 20mm; text-align: center; font-size: 11pt; color: #555; }
  .word-unit-page + .word-unit-page { margin-top: 2.5mm; page-break-before: always; }
  .ans-banner {
    display: inline-block; background: #c00; color: #fff;
    font-size: 7.5pt; font-weight: 800; padding: 0.3mm 1.6mm;
    border-radius: 1mm; letter-spacing: 0.05em; margin-left: 1.5mm;
  }
  .compact-col .compact-row.ans { background: #fff8e6 !important; }
  .compact-row.ans .compact-en, .compact-row.ans .compact-ko { color: #b80000; }
  @media print { body { background: #fff !important; } }
</style>
<div class="word-unit-page">
  <div class="compact-header">
    ${showStudentHeader ? `<img class="compact-logo" src="${absLogoUrl()}" alt="공우정 영어" onerror="this.style.display='none'" />` : ""}
    <div class="compact-title">${escapeHtml(p.passageCode)}${answerKey ? '<span class="ans-banner">답지</span>' : ""}</div>
    <div class="compact-meta">${modeLabel} · ${p.items.length}문항${answerKey ? " · ANSWER KEY" : ""}</div>
    <div class="compact-meta compact-meta-right">${
      showStudentHeader
        ? `학생 <b>${sName}</b> ${sNo} · ${answerKey ? "정답" : `점수 ___/${p.items.length}`} · ${stamp}`
        : (answerKey ? "정답" : `점수 ___/${p.items.length}`)
    }</div>
  </div>
  ${
    p.items.length === 0
      ? `<div class="compact-empty">출제할 단어가 없습니다.</div>`
      : `<div class="compact-grid">${columns
          .map((col, colIdx) => `<div class="compact-col">${col
            .map((it, i) => renderRow(it, colIdx * rowsPerColumn + i))
            .join("")}</div>`)
          .join("")}</div>`
  }
</div>
`;

  return `<!DOCTYPE html><html lang="ko"><head><title>${escapeHtml(`Unit Words ${p.passageCode}`)}</title><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /></head><body>${body}<script>try{window.__LOVABLE_PRINT_READY=true;}catch(e){}</script></body></html>`;
};

// ============================================================
// 분석 채점본 (정적, Index 임베드 없음)
// ============================================================
export interface AnalysisPayload {
  sentenceId: string;
  studentName: string | null;
  studentNo: string | null;
  english: string;
  studentTranslation: string;
  rate: number;
  hasMaster: boolean;
  details: CompareDetailRow[];
  /** "marked" 는 채점결과 표 포함, "blank" 은 재분석용 빈칸 위주 */
  mode: "marked" | "blank";
  /** 본문 단어 평탄화 — 학생 분석 라벨을 단어 위에 그릴 때 사용 */
  units?: FlatWordUnit[];
  /** 학생 owner_progress: ownerId → progress (품사/역할 라벨 원천) */
  studentProgress?: Record<string, AnyProgressLite>;
}

/** owner_id 에서 단어 인덱스 얻기 (단일 토큰 owner: tid::idx) */
const ownerIdToWordIdxLite = (ownerId: string): number | null => {
  const SEP = "::";
  if (ownerId.startsWith("span" + SEP) || ownerId.startsWith("__span__" + SEP)) return null;
  const parts = ownerId.split(SEP);
  const last = parts[parts.length - 1];
  const idx = parseInt(last, 10);
  return Number.isFinite(idx) ? idx : null;
};
/** span owner → [start, end] */
const ownerIdToSpanRange = (ownerId: string): [number, number] | null => {
  const SEP = "::";
  if (!(ownerId.startsWith("span" + SEP) || ownerId.startsWith("__span__" + SEP))) return null;
  const parts = ownerId.split(SEP);
  const range = parts[2];
  const [s, e] = range.split("-").map((n) => parseInt(n, 10));
  if (!Number.isFinite(s) || !Number.isFinite(e)) return null;
  return [s, e];
};

/**
 * 분석 채점본의 "본문(단어 칩 + 라벨) HTML"만 페이지 래퍼 없이 반환.
 * 통합 워크북에서 여러 문장의 분석본을 한 흐름에 붙일 때 사용.
 */
export const buildAnalysisPassageFragment = (p: AnalysisPayload): string => {
  const units = p.units ?? [];
  const studentProgress = p.studentProgress ?? {};
  const ownerStatus = new Map<string, CompareDetailRow["status"]>();
  p.details.forEach((d) => ownerStatus.set(d.ownerId, d.status));

  type WordCell = { label: string; status: CompareDetailRow["status"] | null; ownerId: string | null };
  const cells: WordCell[] = units.map(() => ({ label: "", status: null, ownerId: null }));
  Object.entries(studentProgress).forEach(([ownerId, prog]) => {
    const idx = ownerIdToWordIdxLite(ownerId);
    if (idx == null) return;
    if (idx < 0 || idx >= cells.length) return;
    const lbl = formatProgressLabel(prog);
    if (!lbl) return;
    if (cells[idx].label.length < lbl.length) {
      cells[idx].label = lbl;
      cells[idx].ownerId = ownerId;
      cells[idx].status = ownerStatus.get(ownerId) ?? null;
    }
  });
  Object.entries(studentProgress).forEach(([ownerId, prog]) => {
    const range = ownerIdToSpanRange(ownerId);
    if (!range) return;
    const [s, e] = range;
    const lbl = formatProgressLabel(prog);
    if (!lbl) return;
    if (s < 0 || s >= cells.length) return;
    if (!cells[s].label) {
      cells[s].label = `[${lbl}]`;
      cells[s].ownerId = ownerId;
      cells[s].status = ownerStatus.get(ownerId) ?? null;
    }
    for (let i = s; i <= e && i < cells.length; i++) {
      if (cells[i].status == null) cells[i].status = ownerStatus.get(ownerId) ?? null;
    }
  });

  const renderChip = (u: FlatWordUnit, c: WordCell): string => {
    const w = escapeHtml(u.word);
    if (!u.tokenId) return `<span class="tok static">${w}</span>`;
    const cls = ["tok", "chip"];
    if (c.status === "miss" || c.status === "partial") cls.push("s-bad");
    else if (c.status === "missing") cls.push("s-empty");
    else if (c.status === "extra") cls.push("s-extra");
    else if (c.status === "exact") cls.push("s-ok");
    if (!c.label) cls.push("s-blank");
    const lbl = c.label ? `<span class="lbl">${escapeHtml(c.label)}</span>` : "";
    return `<span class="${cls.join(" ")}">${w}${lbl}</span>`;
  };

  return units.length > 0
    ? `<div class="passage">${units.map((u, i) => renderChip(u, cells[i])).join(" ")}</div>`
    : `<div class="body-text">${escapeHtml(p.english)}</div>`;
};

/** 분석/단어 칩 공용 스타일 (combined workbook 에서 한 번만 inline) */
export const ANALYSIS_CHIP_STYLE = `
  .body-text { line-height: 1.9; font-size: 11pt; padding: 2mm 0; }
  .passage {
    line-height: 2.2; font-size: 11pt; padding: 3mm 0;
    word-spacing: 1.5pt;
  }
  .tok { display: inline-block; vertical-align: baseline; padding: 0 1pt; }
  .tok.static { color: #333; }
  .tok.chip {
    position: relative; padding: 0.4mm 1.2mm 4.5mm 1.2mm;
    margin: 1mm 0.4mm 4mm 0.4mm; border-radius: 1mm;
    border: 0.4pt solid transparent;
  }
  .tok.chip .lbl {
    position: absolute; left: 0; right: 0; bottom: 0.5mm;
    text-align: center; font-size: 6.5pt; line-height: 1;
    color: #000; font-weight: 600; white-space: nowrap;
    overflow: visible;
  }
  .tok.s-ok    { background: #f0f7ee; border-color: #c6deba; }
  .tok.s-bad   { background: #ffe9e9; border-color: #d28a8a; }
  .tok.s-extra { background: #fff7e6; border-color: #d6b87a; }
  .tok.s-empty { background: transparent; border-color: #999; border-style: dashed; }
  .tok.s-blank { color: #555; }
`;

export const buildAnalysisPrintHtml = (p: AnalysisPayload): string => {
  const stamp = nowStamp();
  const sName = p.studentName ? escapeHtml(p.studentName) : "_______";
  const sNo = p.studentNo ? `(${escapeHtml(p.studentNo)})` : "";
  const trans = p.studentTranslation ? escapeHtml(p.studentTranslation) : "(미제출)";

  // ----- ① 본문: 단어 칩 + 학생 분석 라벨 -----
  // 1) 단어 인덱스별로 (학생 라벨, 채점 status) 수집
  const units = p.units ?? [];
  const studentProgress = p.studentProgress ?? {};
  // owner_id → status (마스터키와 비교한 결과)
  const ownerStatus = new Map<string, CompareDetailRow["status"]>();
  p.details.forEach((d) => ownerStatus.set(d.ownerId, d.status));

  // 단어 인덱스별 라벨 (단일 토큰 우선) + status
  type WordCell = { label: string; status: CompareDetailRow["status"] | null; ownerId: string | null };
  const cells: WordCell[] = units.map(() => ({ label: "", status: null, ownerId: null }));
  // 단일 토큰 progress 매핑
  Object.entries(studentProgress).forEach(([ownerId, prog]) => {
    const idx = ownerIdToWordIdxLite(ownerId);
    if (idx == null) return;
    if (idx < 0 || idx >= cells.length) return;
    const lbl = formatProgressLabel(prog);
    if (!lbl) return;
    // 우선순위: 더 길고 구체적인 라벨이 이미 있다면 유지
    if (cells[idx].label.length < lbl.length) {
      cells[idx].label = lbl;
      cells[idx].ownerId = ownerId;
      cells[idx].status = ownerStatus.get(ownerId) ?? null;
    }
  });
  // span progress — 라벨이 비어있는 단어들에만 보조 표기
  // (인쇄 본문은 단어 단위라 span 라벨 한 줄을 첫 단어에 붙임)
  Object.entries(studentProgress).forEach(([ownerId, prog]) => {
    const range = ownerIdToSpanRange(ownerId);
    if (!range) return;
    const [s, e] = range;
    const lbl = formatProgressLabel(prog);
    if (!lbl) return;
    if (s < 0 || s >= cells.length) return;
    // 첫 단어 라벨이 비어있을 때만 'span:' 접두어로 표기
    if (!cells[s].label) {
      cells[s].label = `[${lbl}]`;
      cells[s].ownerId = ownerId;
      cells[s].status = ownerStatus.get(ownerId) ?? null;
    }
    // span 마킹 — 범위 단어들에 status 만 옅게 적용
    for (let i = s; i <= e && i < cells.length; i++) {
      if (cells[i].status == null) cells[i].status = ownerStatus.get(ownerId) ?? null;
    }
  });

  const renderChip = (u: FlatWordUnit, c: WordCell): string => {
    const w = escapeHtml(u.word);
    if (!u.tokenId) {
      // 분석 불가 토큰 (구두점/괄호 등) — 그냥 텍스트
      return `<span class="tok static">${w}</span>`;
    }
    const cls = ["tok", "chip"];
    // status 음영
    if (c.status === "miss" || c.status === "partial") cls.push("s-bad");
    else if (c.status === "missing") cls.push("s-empty");
    else if (c.status === "extra") cls.push("s-extra");
    else if (c.status === "exact") cls.push("s-ok");
    if (!c.label) cls.push("s-blank");
    const lbl = c.label ? `<span class="lbl">${escapeHtml(c.label)}</span>` : "";
    return `<span class="${cls.join(" ")}">${w}${lbl}</span>`;
  };

  const passageHtml = units.length > 0
    ? `<div class="passage">${units.map((u, i) => renderChip(u, cells[i])).join(" ")}</div>`
    : `<div class="body-text">${escapeHtml(p.english)}</div>`;

  // ----- 채점 결과 표 (요약) -----
  const errors = p.details.filter((d) => d.status !== "exact");
  const errorsHtml =
    errors.length === 0
      ? `<div class="empty">차이 없음 (완전 일치)</div>`
      : `<table class="diff">
          <thead><tr><th>상태</th><th>구절</th><th>정답 POS</th><th>학생 POS</th></tr></thead>
          <tbody>
            ${errors
              .map(
                (d) => `<tr class="s-${d.status}">
                  <td>${escapeHtml(d.status)}</td>
                  <td>${escapeHtml(d.surface ?? d.ownerId)}</td>
                  <td>${escapeHtml(d.masterPos ?? "—")}</td>
                  <td>${escapeHtml(d.studentPos ?? "—")}</td>
                </tr>`,
              )
              .join("")}
          </tbody>
         </table>`;

  const blankBody = `
    <div class="section">
      <div class="section-title">② 재분석 영역</div>
      <div class="grid-box"></div>
    </div>`;

  const markedBody = `
    <div class="section">
      <div class="section-title">② 채점 결과 — 일치율 ${Math.round(p.rate * 100)}% · 차이 ${errors.length}건</div>
      ${p.hasMaster ? errorsHtml : `<div class="empty">마스터키가 등록되지 않은 문장입니다.</div>`}
    </div>`;

  const body = `
<style>
  .body-text { line-height: 1.9; font-size: 11pt; padding: 2mm 0; }
  .passage {
    line-height: 2.2; font-size: 11pt; padding: 3mm 0;
    word-spacing: 1.5pt;
  }
  .tok { display: inline-block; vertical-align: baseline; padding: 0 1pt; }
  .tok.static { color: #333; }
  .tok.chip {
    position: relative; padding: 0.4mm 1.2mm 4.5mm 1.2mm;
    margin: 1mm 0.4mm 4mm 0.4mm; border-radius: 1mm;
    border: 0.4pt solid transparent;
  }
  .tok.chip .lbl {
    position: absolute; left: 0; right: 0; bottom: 0.5mm;
    text-align: center; font-size: 6.5pt; line-height: 1;
    color: #000; font-weight: 600; white-space: nowrap;
    overflow: visible;
  }
  .tok.s-ok    { background: #f0f7ee; border-color: #c6deba; }
  .tok.s-bad   { background: #ffe9e9; border-color: #d28a8a; }
  .tok.s-extra { background: #fff7e6; border-color: #d6b87a; }
  .tok.s-empty { background: transparent; border-color: #999; border-style: dashed; }
  .tok.s-blank { color: #555; }
  .trans { font-size: 10pt; color: #333; padding: 2mm 0; white-space: pre-wrap; }
  .grid-box {
    min-height: 90mm;
    background-image:
      linear-gradient(#bbb 0.3pt, transparent 0.3pt),
      linear-gradient(90deg, #bbb 0.3pt, transparent 0.3pt);
    background-size: 4mm 4mm;
    border: 0.5pt solid #000;
  }
  .grid-box.small { min-height: 50mm; }
  .empty { padding: 6mm; text-align: center; font-size: 10pt; color: #555; border: 0.5pt dashed #aaa; }
  .diff { width: 100%; border-collapse: collapse; font-size: 9pt; }
  .diff th, .diff td { border: 0.5pt solid #000; padding: 1.2mm 2mm; text-align: left; vertical-align: top; }
  .diff th { background: #eee; font-weight: 700; }
  tr.s-missing td { background: #f6f6f6; }
  tr.s-extra td { background: #fff7e6; }
  tr.s-miss td, tr.s-partial td { background: #ffe9e9; }
  .legend { font-size: 8pt; color: #555; padding: 1mm 0 2mm; }
  .legend .sw { display: inline-block; width: 4mm; height: 2.5mm; border: 0.4pt solid #888; margin: 0 1mm 0 3mm; vertical-align: middle; border-radius: 0.5mm; }
</style>
<div class="page">
  <div class="header">
    <div>
      <div class="eyebrow">Gongwoojeong · Analysis</div>
      <div class="title">분석 채점본 · ${escapeHtml(p.sentenceId)}</div>
      <div class="meta">학생: ${sName} ${sNo}</div>
    </div>
    <div class="meta" style="text-align:right">
      <div>출력: ${stamp}</div>
      <div>${p.mode === "marked" ? "채점본" : "blank"}</div>
    </div>
  </div>
  <div class="section">
    <div class="section-title">① 학생 분석 본문 (단어 아래: 학생이 분석한 품사·역할)</div>
    ${passageHtml}
    <div class="legend">
      <span class="sw" style="background:#f0f7ee"></span>일치
      <span class="sw" style="background:#ffe9e9"></span>불일치
      <span class="sw" style="background:#fff7e6"></span>여분
      <span class="sw" style="background:transparent;border-style:dashed"></span>미분석
    </div>
    <div class="trans"><b>학생 한글해석:</b> ${trans}</div>
  </div>
  ${p.mode === "marked" ? markedBody : blankBody}
</div>
`;
  return wrapDoc(`Analysis ${p.sentenceId}`, body);
};

// ============================================================
// 통합 유닛 워크북 (앞면=영문분석+학생해석 / 뒷면=구조도)
// ============================================================
export interface UnitCombinedItem {
  passageCode: string;
  /** AnalysisPayload — 분석 채점본 데이터(units/studentProgress 포함) */
  analysis: AnalysisPayload;
  /** 학생 한글해석 (없으면 빈 문자열) */
  studentTranslation: string;
}
export interface UnitCombinedPayload {
  unitTitle: string;
  unitCode: string;
  studentName: string | null;
  studentNo: string | null;
  items: UnitCombinedItem[];
}

export const buildUnitCombinedWorkbookHtml = (p: UnitCombinedPayload): string => {
  const stamp = nowStamp();
  const sName = p.studentName ? escapeHtml(p.studentName) : "_______";
  const sNo = p.studentNo ? `(${escapeHtml(p.studentNo)})` : "";
  const headerMeta = `${escapeHtml(p.unitCode)} · 학생: ${sName} ${sNo}`;

  // 앞면: 모든 지문을 하나의 박스에 (문장별 줄바꿈만 유지), 한글해석도 한 박스에 모음
  const passageBlocks = p.items
    .map((it, i) => {
      const passageHtml = buildAnalysisPassageFragment(it.analysis);
      return `
        <div class="cb-prow">
          <div class="cb-pnum">${i + 1}.</div>
          <div class="cb-pbody">
            <div class="cb-pcode">${escapeHtml(it.passageCode)}</div>
            ${passageHtml}
          </div>
        </div>`;
    })
    .join("");

  const transBlocks = p.items
    .map((it, i) => {
      const koRaw = it.studentTranslation && it.studentTranslation.trim();
      const ko = koRaw
        ? escapeHtml(it.studentTranslation)
        : '<span class="muted">(미제출)</span>';
      return `
        <div class="cb-trow">
          <span class="cb-tnum">${i + 1}.</span>
          <span class="cb-tcode">${escapeHtml(it.passageCode)}</span>
          <span class="cb-ttext">${ko}</span>
        </div>`;
    })
    .join("");

  const structurePage = `
<div class="page cb-back">
  <div class="header">
    <div>
      <div class="eyebrow">Gongwoojeong · Unit Wrap-up</div>
      <div class="title">유닛 마무리 · ${escapeHtml(p.unitTitle)}</div>
      <div class="meta">${headerMeta}</div>
    </div>
    <div class="meta" style="text-align:right">
      <div>출력: ${stamp}</div>
      <div>구조도 · 지스트 · 영작 · 어법·어휘 · 재영작</div>
    </div>
  </div>
  <div class="section">
    <div class="section-title">① 구조도</div>
    ${workbookStudyGuideHtml("structure")}
    <div class="cb-grid"></div>
  </div>
  <div class="section">
    <div class="section-title">핵심 키워드 정리</div>
    ${workbookStudyGuideHtml("keywords")}
    ${p.items
      .map(
        (it) => `<div style="display:flex;align-items:flex-end;gap:2.5mm;padding:0.7mm 0;border-bottom:0.3pt dashed #bbb;">
      <span style="font-size:7pt;color:#777;font-family:monospace;min-width:17mm;">${escapeHtml(it.passageCode)}</span>
      <span style="flex:1;border-bottom:0.5pt solid #000;height:4mm;"></span>
      <span style="flex:1;border-bottom:0.5pt solid #000;height:4mm;"></span>
      <span style="flex:1;border-bottom:0.5pt solid #000;height:4mm;"></span>
    </div>`,
      )
      .join("")}
  </div>
  <div class="cb-two-cols">
    <div class="section">
      <div class="section-title">② 지스트 (한글 주제문)</div>
    ${workbookStudyGuideHtml("gist")}
      <div class="cb-write cb-write-wide"><div class="cb-line"></div><div class="cb-line"></div></div>
    </div>
    <div class="section">
      <div class="section-title">③ 영작</div>
    ${workbookStudyGuideHtml("writing")}
      <div class="cb-write cb-write-wide"><div class="cb-line"></div><div class="cb-line"></div></div>
    </div>
  </div>
  <div class="cb-two-cols">
    <div class="section">
      <div class="section-title">④ 주요 어법 정리</div>
    ${workbookStudyGuideHtml("grammar")}
      <div class="cb-write cb-write-large"><div class="cb-line"></div><div class="cb-line"></div><div class="cb-line"></div></div>
    </div>
    <div class="section">
      <div class="section-title">⑤ 주요 어휘 (유의어/반의어)</div>
    ${workbookStudyGuideHtml("vocabulary")}
      <div class="cb-write cb-write-large"><div class="cb-line"></div><div class="cb-line"></div><div class="cb-line"></div></div>
    </div>
  </div>
  <div class="section">
    <div class="section-title">⑥ 재영작</div>
    ${workbookStudyGuideHtml("rewriting")}

    <div class="cb-write cb-write-wide">
      <div class="cb-line"></div><div class="cb-line"></div>
    </div>
  </div>
</div>`;

  const body = `
<style>
  ${ANALYSIS_CHIP_STYLE}
  .cb-passage-page { padding: 1.5mm 2mm; }
  .cb-front .section-title {
    font-size: 9pt; font-weight: 700; margin: 0.5mm 0 1mm;
    border-left: 2pt solid #000; padding-left: 2mm;
  }
  .cb-front { margin-bottom: 2mm; }
  /* 앞면: 분석 본문 통합 박스 */
  .cb-passages {
    border: 0.5pt solid #000; padding: 1.5mm 2.8mm;
  }
  .cb-prow {
    display: flex; gap: 1.5mm; padding: 0.6mm 0;
    border-bottom: 0.3pt dashed #bbb;
  }
  .cb-prow:last-child { border-bottom: none; }
  .cb-pnum { font-weight: 700; font-size: 8.5pt; color: #333; min-width: 4.5mm; padding-top: 0.4mm; }
  .cb-pbody { flex: 1; min-width: 0; }
  .cb-pcode {
    font-size: 6.5pt; color: #888; font-family: ui-monospace, "SF Mono", Menlo, monospace;
    margin-bottom: 0.3mm; letter-spacing: -0.02em;
  }
  .cb-pbody .passage,
  .cb-pbody .body-text {
    padding: 0 !important; margin: 0;
    line-height: 1.55 !important; font-size: 9pt !important;
    letter-spacing: 0; word-spacing: 0.02em;
  }
  /* 앞면: 한글해석 통합 박스 */
  .cb-trans-box {
    border: 0.5pt solid #000; padding: 1.3mm 2.8mm;
    font-size: 9pt; line-height: 1.55; color: #222; letter-spacing: 0;
  }
  .cb-trow { padding: 0.6mm 0; border-bottom: 0.3pt dashed #ccc; }
  .cb-trow:last-child { border-bottom: none; }
  .cb-tnum { font-weight: 700; margin-right: 1mm; }
  .cb-tcode {
    font-size: 6.5pt; color: #888; margin-right: 1.5mm;
    font-family: ui-monospace, "SF Mono", Menlo, monospace; letter-spacing: -0.02em;
  }
  /* 학생 해석은 흐리게(따라쓰기/다시쓰기용) */
  .cb-ttext {
    white-space: pre-wrap; color: #c2c2c2;
    -webkit-print-color-adjust: exact; print-color-adjust: exact;
  }
  .cb-ttext .muted { color: #d8d8d8; }
  .cb-empty { padding: 4mm; text-align: center; font-size: 10pt; color: #777; }

  /* 뒷면 */
  .cb-back { padding: 0 0 2mm; }
  .cb-back .section { padding: 1mm 2mm; break-inside: avoid; page-break-inside: avoid; }
  .cb-back .section-title {
    font-size: 9.5pt; font-weight: 700; margin-bottom: 1mm;
    border-left: 2pt solid #000; padding-left: 2mm;
  }
  .cb-grid {
    min-height: 52mm;
    background-image:
      linear-gradient(#bbb 0.3pt, transparent 0.3pt),
      linear-gradient(90deg, #bbb 0.3pt, transparent 0.3pt);
    background-size: 4mm 4mm;
    border: 0.5pt solid #000;
  }
  .cb-write { display: flex; flex-direction: column; gap: 5mm; padding-top: 1.5mm; }
  .cb-write-wide { gap: 7mm; padding-top: 1.5mm; padding-bottom: 0.5mm; }
  .cb-write-large { gap: 7mm; padding-top: 1.5mm; padding-bottom: 0.5mm; }
  .cb-line { border-bottom: 0.5pt solid #000; height: 0; }
  .cb-two-cols { display: grid; grid-template-columns: 1fr 1fr; gap: 3mm; break-inside: avoid; page-break-inside: avoid; }

</style>

<div class="page cb-passage-page">
  <div class="header">
    <div>
      <div class="eyebrow">Gongwoojeong · Unit Workbook</div>
      <div class="title">유닛 통합 워크북 · ${escapeHtml(p.unitTitle)}</div>
      <div class="meta">${headerMeta}</div>
    </div>
    <div class="meta" style="text-align:right">
      <div>출력: ${stamp}</div>
      <div>지문 ${p.items.length}건 · 앞면</div>
    </div>
  </div>
  <div class="section cb-front">
    <div class="section-title">① 본문 (학생 분석)</div>
    ${workbookStudyGuideHtml("analysis")}
    <div class="cb-passages">
      ${passageBlocks || '<div class="cb-empty">(완료 지문 없음)</div>'}
    </div>
  </div>
  <div class="section cb-front">
    <div class="section-title">② 학생 한글해석 <span style="font-weight:400;font-size:8pt;color:#777">(흐린 글씨 · 따라쓰기·고쳐쓰기)</span></div>
    ${workbookStudyGuideHtml("translation")}
    <div class="cb-trans-box">
      ${transBlocks || '<div class="cb-empty">(미제출)</div>'}
    </div>
  </div>
</div>

${structurePage}
`;
  return wrapDoc(`UnitWorkbook ${p.unitCode}`, body);
};


// ============================================================
// 선택유닛 전체 통합 워크북 (분석표기 · 첨삭 · 구조도 정리)
//   ① 선택유닛 전체 원문 — 학생 분석 표기 + 중요어법 표기
//   ② 선택유닛 전체 학생해석 — 틀린 부분 첨삭(모범해석 대조 + 선생님 메모)
//   ③ 전체 구조도 · 지스트 · 영작 정리
// ============================================================
export interface BookCombinedItem {
  passageCode: string;
  important?: boolean;
  topicSentence?: boolean;
  /** 선생님 평가 등급 (sentence_progress.last_grade) — 문장 코드 옆 배지 */
  grade?: string | null;
  /** 재학습 회차 (sentence_approvals.attempt_no) — 2 이상만 "재학습 N회" 배지 */
  redoRound?: number | null;
  /** 수업에서 다룬 기록 (횟수·최근 날짜) */
  classSession?: ClassSessionSummary | null;
  english: string;
  /** 틀린 지시어·문장부호 — 원문에 굵게 */
  emphasis?: WorkbookEmphasis | null;
  /** 분석 채점본 데이터 (없으면 평문 출력) */
  analysis: AnalysisPayload | null;
  studentTranslation: string;
  referenceKorean: string;
  /** 선생님 첨삭 메모 (라벨 · 내용) */
  memo: Array<{ label: string; text: string }>;
  /** 중요 어법 표기 (Grammar Watch 등) */
  grammarNote: string;
  /** 코칭(조건부 통과) 메모 — 있으면 "코칭" 배지와 함께 다시 쓰기 유도 */
  coachMemo?: string;
}
export interface BookCombinedUnit {
  unitTitle: string;
  unitCode: string;
  items: BookCombinedItem[];
  words?: Array<{ word: string; meaning: string }>;
}
export interface BookCombinedPayload {
  bookTitle: string;
  /** 과별 주요어법 — 앞면 상단 표시 */
  keyGrammar?: string[];
  studentName: string | null;
  studentNo: string | null;
  units: BookCombinedUnit[];
  /** 선택 유닛 전체 단어 정리 (중복 제거) */
  words?: Array<{ word: string; meaning: string }>;
  /** 학생해석 자동 첨삭(diff) 표기 끄기 */
  disableCorrection?: boolean;
  /** 학생해석 텍스트를 아예 빼고 빈칸으로 출력 (코칭 메모는 유지) */
  hideStudentTranslation?: boolean;
}

/** 한글 해석 첨삭 — 학생 제출본 vs 모범해석 토큰 diff */
const koTokens = (s: string): string[] =>
  (s ?? "").replace(/\s+/g, " ").trim().split(" ").filter(Boolean);

const normTok = (t: string): string => t.replace(/[.,!?~"'`·…“”‘’()\[\]]/g, "");

type DiffOp = { type: "same" | "del" | "ins"; text: string };

export const diffKoreanTokens = (student: string, reference: string): DiffOp[] => {
  const a = koTokens(student);
  const b = koTokens(reference);
  if (a.length === 0 || b.length === 0) {
    return a.map((t) => ({ type: "same" as const, text: t }));
  }
  const n = a.length;
  const m = b.length;
  // LCS DP (문장 단위라 크기 작음)
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] =
        normTok(a[i]) === normTok(b[j])
          ? dp[i + 1][j + 1] + 1
          : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const ops: DiffOp[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (normTok(a[i]) === normTok(b[j])) {
      ops.push({ type: "same", text: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      ops.push({ type: "del", text: a[i] });
      i++;
    } else {
      ops.push({ type: "ins", text: b[j] });
      j++;
    }
  }
  while (i < n) ops.push({ type: "del", text: a[i++] });
  while (j < m) ops.push({ type: "ins", text: b[j++] });
  return ops;
};

const renderKoDiff = (
  student: string,
  reference: string,
  disableCorrection = false,
): string => {
  const st = (student ?? "").trim();
  if (!st) return '<span class="bk-muted">(미제출)</span>';
  if (disableCorrection) {
    return `<span class="bk-ko-faint">${escapeHtml(st)}</span>`;
  }
  const ref = (reference ?? "").trim();
  if (!ref) return `<span class="bk-ko">${escapeHtml(st)}</span>`;
  const ops = diffKoreanTokens(st, ref);
  return ops
    .map((o) => {
      const t = escapeHtml(o.text);
      if (o.type === "same") return `<span class="bk-ok">${t}</span>`;
      if (o.type === "del") return `<span class="bk-del">${t}</span>`;
      return `<span class="bk-ins">${t}</span>`;
    })
    .join(" ");
};

/** 워크북 앞면 상단 — 과별 주요어법 안내(형광펜 지도용) */
export const keyGrammarBannerHtml = (list?: string[]): string => {
  const items = (list ?? []).map((g) => g.trim()).filter(Boolean);
  if (items.length === 0) return "";
  const chips = items
    .map((g, i) => `<span style="display:inline-block;margin-right:4mm;"><b>${i + 1}.</b> ${escapeHtml(g)}</span>`)
    .join("");
  return `<div style="border:1.5px solid #000;border-radius:2mm;padding:1.6mm 3mm;margin:0 0 2.5mm;font-size:10pt;"><b style="margin-right:3mm;">★ 이 과의 주요어법</b>${chips}<span style="color:#555;font-size:8.5pt;">— 본문에서 해당 문장에 형광펜 표시 후 정리하세요</span></div>`;
};

export const buildBookCombinedWorkbookHtml = (p: BookCombinedPayload): string => {
  const stamp = nowStamp();
  const sName = p.studentName ? escapeHtml(p.studentName) : "_______";
  const sNo = p.studentNo ? `(${escapeHtml(p.studentNo)})` : "";
  const headerMeta = `학생: ${sName} ${sNo}`;
  const allItems = p.units.flatMap((u) => u.items);
  // 짧은 워크북은 원문과 해석을 굳이 두 장으로 나누지 않는다.
  // 4지문 이하는 B5에서도 한 면에 안정적으로 들어가는 분량이다.
  const useOneSheetForSourceAndTranslation = allItems.length <= 4;

  const header = (eyebrow: string, title: string, right: string) => `
  <div class="header">
    <div>
      <div class="eyebrow">Gongwoojeong · ${escapeHtml(eyebrow)}</div>
      <div class="title">${escapeHtml(title)}</div>
      <div class="meta">${headerMeta}</div>
    </div>
    <div class="meta" style="text-align:right">
      <div>출력: ${stamp}</div>
      <div>${escapeHtml(right)}</div>
    </div>
  </div>`;

  // ---------- ① 원문 (분석 표기 + 중요어법) ----------
  let idx = 0;
  const sourceSections = p.units
    .map((u) => {
      const rows = u.items
        .map((it) => {
          idx += 1;
          const passageHtml = `<div class="body-text">${emphasizeEnglishHtml(it.english, it.emphasis)}</div>`;
          const grammar = it.grammarNote.trim()
            ? `<div class="bk-gram"><span class="bk-gram-tag">중요어법</span>${escapeHtml(it.grammarNote)}</div>`
            : "";
          const coachMark = (it.coachMemo ?? "").trim()
            ? '<span class="bk-coach-tag bk-coach-inline">코칭</span>'
            : "";
          return `
        <div class="bk-prow">
          <div class="bk-num">${idx}.</div>
          <div class="bk-body">
            <div class="bk-code">${escapeHtml(it.passageCode)}${it.important ? " · ★ 중요문장" : ""}${it.topicSentence ? " · ⚑ 주제문" : ""}${redoRoundBadgeHtml(it.redoRound)}${classSessionBadgeHtml(it.classSession)}${gradeBadgeHtml(it.grade)} ${coachMark}</div>
            ${passageHtml}
            ${grammar}
          </div>
        </div>`;
        })
        .join("");
      return `
      <div class="bk-unit">
        <div class="bk-unit-title">${escapeHtml(u.unitTitle)} <span class="bk-unit-code">${escapeHtml(u.unitCode)}</span></div>
        <div class="bk-box">${rows || '<div class="bk-muted">(지문 없음)</div>'}</div>
      </div>`;
    })
    .join("");

  // ---------- ② 학생해석 ----------
  const hideKo = !!p.hideStudentTranslation;
  const disableCorrection = !!p.disableCorrection || hideKo;
  let idx2 = 0;
  const transSections = p.units
    .map((u) => {
      const rows = u.items
        .map((it) => {
          idx2 += 1;
          const memoHtml = it.memo.length
            ? `<div class="bk-memo">${it.memo
                .map(
                  (m) =>
                    `<div class="bk-memo-row"><span class="bk-memo-tag">${escapeHtml(m.label)}</span>${escapeHtml(m.text)}</div>`,
                )
                .join("")}</div>`
            : "";
          const coachTxt = (it.coachMemo ?? "").trim();
          const coachHtml = coachTxt
            ? `<div class="bk-coach"><span class="bk-coach-tag">코칭 — 워크북에서 다시 써보세요</span>${escapeHtml(coachTxt)}</div>`
            : "";
          const refHtml =
            !disableCorrection && it.referenceKorean.trim()
              ? `<div class="bk-ref"><span class="bk-ref-tag">모범</span>${escapeHtml(it.referenceKorean)}</div>`
              : "";
          return `
        <div class="bk-trow">
          <div class="bk-num">${idx2}.</div>
          <div class="bk-body">
            <div class="bk-code">${escapeHtml(it.passageCode)}${it.important ? " · ★ 중요문장" : ""}${it.topicSentence ? " · ⚑ 주제문" : ""}${redoRoundBadgeHtml(it.redoRound)}${classSessionBadgeHtml(it.classSession)}${gradeBadgeHtml(it.grade)}</div>
            ${hideKo
              ? ""
              : `<div class="bk-ko-line">${renderKoDiff(it.studentTranslation, it.referenceKorean, disableCorrection)}</div>`}
            ${refHtml}
            ${coachHtml}
            ${memoHtml}
            <div class="bk-rewrite"><span class="bk-rewrite-tag">${hideKo ? "해석 쓰기" : "고쳐쓰기"}</span><span class="bk-line"></span></div>
            ${hideKo ? '<div class="bk-rewrite"><span class="bk-rewrite-tag"></span><span class="bk-line"></span></div>' : ""}
          </div>
        </div>`;
        })
        .join("");
      return `
      <div class="bk-unit">
        <div class="bk-unit-title">${escapeHtml(u.unitTitle)} <span class="bk-unit-code">${escapeHtml(u.unitCode)}</span></div>
        <div class="bk-box">${rows || '<div class="bk-muted">(지문 없음)</div>'}</div>
      </div>`;
    })
    .join("");

  // ---------- ③ 전체 구조도 · 지스트 · 영작 정리 (전체 통합 1페이지) ----------
  const wrapUpPages = `
<div class="page bk-back">
  ${header("Wrap-up", `③ 전체 구조도 · 주제문 · 영작 정리 · ${p.bookTitle}`, `유닛 ${p.units.length}개 · 지문 ${allItems.length}건`)}
  <div class="section">
    <div class="section-title">① 전체 구조도 (한 권의 내용을 하나의 구조도로)</div>
    ${workbookStudyGuideHtml("structure")}
    <div class="bk-grid"></div>
  </div>
  <div class="section">
    <div class="section-title">핵심 키워드 정리 (유닛별)</div>
    ${workbookStudyGuideHtml("keywords")}
    ${p.units
      .map(
        (u) => `<div style="display:flex;align-items:flex-end;gap:2.5mm;padding:0.7mm 0;border-bottom:0.3pt dashed #bbb;">
      <span style="font-size:7pt;color:#777;min-width:34mm;">${escapeHtml(u.unitTitle)} <span style="font-family:monospace;color:#999;">${escapeHtml(u.unitCode)}</span></span>
      <span style="flex:1;border-bottom:0.5pt solid #000;height:4mm;"></span>
      <span style="flex:1;border-bottom:0.5pt solid #000;height:4mm;"></span>
      <span style="flex:1;border-bottom:0.5pt solid #000;height:4mm;"></span>
    </div>`,
      )
      .join("")}
  </div>
  <div class="section">
    <div class="section-title">② 주제문 정리</div>
    ${workbookStudyGuideHtml("gist")}
    <div class="bk-write">
      <div class="bk-line"></div><div class="bk-line"></div><div class="bk-line"></div>
    </div>
  </div>
  <div class="section">
    <div class="section-title">③ 영작</div>
    ${workbookStudyGuideHtml("writing")}
    <div class="bk-write">
      <div class="bk-line"></div><div class="bk-line"></div><div class="bk-line"></div><div class="bk-line"></div>
    </div>
  </div>
</div>`;

  // ---------- ④ 전체 단어 정리 (테스트지 형식: 영단어 보고 뜻 쓰기 + 하단 정답지) ----------
  const words = p.words ?? [];
  const wordPage = words.length
    ? `
<div class="page bk-page">
  ${header("Vocabulary Test", `④ 선택유닛 전체 단어 테스트 · ${p.bookTitle}`, `단어 ${words.length}개`)}
  <div class="bk-wgrid">
    ${words
      .map(
        (w, i) => `<div class="bk-wrow">
          <span class="bk-wnum">${i + 1}</span>
          <span class="bk-wword">${escapeHtml(w.word)}</span>
          <span class="bk-wblank"></span>
        </div>`,
      )
      .join("")}
  </div>
  <div class="bk-wkey">
    <div class="bk-wkey-title">정답</div>
    <div class="bk-wkey-grid">
      ${words
        .map(
          (w, i) => `<span class="bk-wkey-item"><b>${i + 1}.</b> ${escapeHtml(w.meaning ?? "")}</span>`,
        )
        .join("")}
    </div>
  </div>
</div>`
    : "";

  const body = `
<style>
  ${ANALYSIS_CHIP_STYLE}
  .bk-page { padding: 1.5mm 2mm; }
  .bk-unit { margin-bottom: 3mm; }
  .bk-unit-title {
    font-size: 9pt; font-weight: 700; margin: 1.5mm 0 1mm;
    border-left: 2pt solid #000; padding-left: 2mm;
  }
  .bk-unit-code { font-size: 6.5pt; color: #888; font-weight: 400; margin-left: 1.5mm; }
  .bk-box { border: 0.5pt solid #000; padding: 1.5mm 2.8mm; }
  .bk-prow, .bk-trow {
    display: flex; gap: 1.5mm; padding: 0.8mm 0;
    border-bottom: 0.3pt dashed #bbb;
  }
  .bk-prow:last-child, .bk-trow:last-child { border-bottom: none; }
  .bk-num { font-weight: 700; font-size: 8.5pt; min-width: 5mm; padding-top: 0.4mm; }
  .bk-body { flex: 1; min-width: 0; }
  .bk-code {
    font-size: 6.5pt; color: #888; letter-spacing: -0.02em;
    font-family: ui-monospace, "SF Mono", Menlo, monospace; margin-bottom: 0.3mm;
  }
  .bk-body .passage, .bk-body .body-text {
    padding: 0 !important; margin: 0;
    line-height: 1.6 !important; font-size: 9pt !important;
  }
  .bk-gram {
    margin-top: 0.8mm; font-size: 8pt; line-height: 1.4;
    background: #fff8e0; border-left: 1.5pt solid #d9a300; padding: 0.8mm 2mm;
    -webkit-print-color-adjust: exact; print-color-adjust: exact;
  }
  .bk-gram-tag { font-weight: 800; font-size: 7pt; color: #8a6800; margin-right: 1.5mm; }
  /* 첨삭 */
  .bk-ko-line { font-size: 9.5pt; line-height: 1.7; white-space: normal; }
  .bk-ok { color: #333; }
  .bk-del { color: #c00; text-decoration: line-through; text-decoration-thickness: 0.6pt; }
  .bk-ins {
    color: #0a58a8; font-weight: 700; border-bottom: 0.5pt dotted #0a58a8;
  }
  .bk-ko { color: #333; }
  .bk-ko-faint { color: #c2c2c2; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .bk-ref {
    margin-top: 0.6mm; font-size: 8pt; color: #555;
  }
  .bk-ref-tag {
    font-size: 7pt; font-weight: 700; color: #666;
    border: 0.3pt solid #bbb; border-radius: 1mm; padding: 0 1mm; margin-right: 1.5mm;
  }
  .bk-memo { margin-top: 0.8mm; }
  .bk-memo-row { font-size: 8pt; line-height: 1.45; color: #222; }
  .bk-memo-tag {
    font-size: 7pt; font-weight: 800; color: #7a1fa2;
    margin-right: 1.5mm;
  }
  /* 코칭(조건부 통과) 표시 */
  .bk-coach {
    margin-top: 0.8mm; font-size: 8pt; line-height: 1.45; color: #4c1d95;
    background: #f3ecfd; border-left: 1.5pt solid #7c3aed; padding: 0.8mm 2mm;
    white-space: pre-wrap;
    -webkit-print-color-adjust: exact; print-color-adjust: exact;
  }
  .bk-coach-tag {
    display: inline-block; background: #7c3aed; color: #fff;
    font-size: 7pt; font-weight: 800; border-radius: 1mm;
    padding: 0 1.2mm; margin-right: 1.5mm; vertical-align: 0.4mm;
    -webkit-print-color-adjust: exact; print-color-adjust: exact;
  }
  .bk-coach-inline { margin-left: 1mm; margin-right: 0; }
  .bk-rewrite { display: flex; align-items: flex-end; gap: 1.5mm; margin-top: 1.6mm; }
  .bk-rewrite-tag { font-size: 7pt; color: #888; white-space: nowrap; }
  .bk-rewrite .bk-line { flex: 1; }
  .bk-line { border-bottom: 0.5pt solid #000; height: 3.6mm; }
  .bk-muted { color: #888; font-size: 8.5pt; padding: 2mm; text-align: center; }
  /* 뒷장 */
  .bk-back { padding: 0 0 4mm; }
  .bk-back .section { padding: 2mm 5mm; }
  .bk-back .section-title {
    font-size: 9.5pt; font-weight: 700; margin-bottom: 1mm;
    border-left: 2pt solid #000; padding-left: 2mm;
  }
  .bk-grid {
    min-height: 78mm;
    background-image:
      linear-gradient(#bbb 0.3pt, transparent 0.3pt),
      linear-gradient(90deg, #bbb 0.3pt, transparent 0.3pt);
    background-size: 4mm 4mm;
    border: 0.5pt solid #000;
  }
  .bk-gist { display: flex; flex-direction: column; gap: 2mm; padding-top: 1.5mm; }
  .bk-gist-row { display: flex; align-items: flex-end; gap: 1.5mm; }
  .bk-gist-num { font-size: 8pt; font-weight: 700; min-width: 5mm; }
  .bk-gist-row .bk-line { flex: 1; }
  .bk-write { display: flex; flex-direction: column; gap: 6mm; padding-top: 2mm; }
  .bk-legend { font-size: 7.5pt; color: #666; padding: 1mm 0 0; }
  /* 단어 정리 */
  .bk-wgrid {
    display: grid; grid-template-columns: 1fr 1fr; gap: 0 4mm;
    border: 0.5pt solid #000; padding: 1.5mm 2.5mm;
  }
  .bk-wrow {
    display: flex; align-items: baseline; gap: 1.5mm;
    border-bottom: 0.3pt dashed #bbb; padding: 0.9mm 0; font-size: 8.5pt;
  }
  .bk-wnum { color: #888; font-size: 6.5pt; min-width: 5mm; }
  .bk-wword { font-weight: 700; min-width: 26mm; }
  .bk-wmean { color: #333; flex: 1; }
  /* 단어 테스트지: 뜻 쓰는 빈칸 + 하단 정답지 */
  .bk-wblank { flex: 1; border-bottom: 0.5pt solid #000; height: 4mm; }
  .bk-wkey {
    margin-top: 2.5mm; border: 0.5pt dashed #999; padding: 1.5mm 2.5mm;
  }
  .bk-wkey-title { font-size: 7pt; font-weight: 800; color: #666; margin-bottom: 1mm; }
  .bk-wkey-grid {
    display: grid; grid-template-columns: repeat(4, 1fr); gap: 0.4mm 3mm;
    font-size: 6.5pt; color: #555; line-height: 1.35;
  }
  .bk-wkey-item { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  /* 짧은 워크북: 원문과 해석을 같은 면에 이어 배치 */
  .bk-one-sheet .header { padding-top: 1mm; padding-bottom: 1.5mm; }
  .bk-one-sheet .bk-part-title {
    font-size: 9.5pt; font-weight: 800; margin: 1.5mm 0 0.8mm;
    border-left: 2pt solid #000; padding-left: 2mm;
  }
  .bk-one-sheet .bk-unit { margin-bottom: 1.5mm; }
  .bk-one-sheet .bk-unit-title { margin: 0.8mm 0 0.6mm; }
  .bk-one-sheet .bk-box { padding-top: 0.8mm; padding-bottom: 0.8mm; }
  .bk-one-sheet .bk-prow,
  .bk-one-sheet .bk-trow { padding-top: 0.45mm; padding-bottom: 0.45mm; }
  .bk-one-sheet .bk-body .passage,
  .bk-one-sheet .bk-body .body-text { line-height: 1.45 !important; }
  .bk-one-sheet .bk-ko-line { line-height: 1.45; }
  .bk-one-sheet .bk-rewrite { margin-top: 1mm; }
  .bk-one-sheet .bk-line { height: 3mm; }
</style>

${useOneSheetForSourceAndTranslation
  ? `<div class="page bk-page bk-one-sheet">
  ${header("Book Workbook", `원문 · 한글 해석 · ${p.bookTitle}`, `유닛 ${p.units.length}개 · 지문 ${allItems.length}건`)}
  ${keyGrammarBannerHtml(p.keyGrammar)}
  <div class="bk-part-title">① 선택유닛 전체 원문</div>
  ${workbookStudyGuideHtml("analysis")}
  ${sourceSections || '<div class="bk-muted">(지문 없음)</div>'}
  <div class="bk-part-title">② ${hideKo ? "한글 해석 다시 쓰기" : disableCorrection ? "선택유닛 전체 학생해석" : "선택유닛 전체 학생해석 (첨삭)"}</div>
  ${workbookStudyGuideHtml("translation")}
  ${hideKo
    ? '<div class="bk-legend">코칭 내용을 참고해 해석을 처음부터 다시 써보세요.</div>'
    : disableCorrection
    ? '<div class="bk-legend">학생이 제출한 해석 그대로 출력됩니다.</div>'
    : `<div class="bk-legend"><span class="bk-ok">일치</span> · <span class="bk-del">빼야 할 부분</span> · <span class="bk-ins">보충할 부분(모범해석 기준)</span></div>`}
  ${transSections || '<div class="bk-muted">(제출 없음)</div>'}
</div>`
  : `<div class="page bk-page">
  ${header("Book Workbook", `① 선택유닛 전체 원문 · ${p.bookTitle}`, `유닛 ${p.units.length}개 · 지문 ${allItems.length}건`)}
  ${keyGrammarBannerHtml(p.keyGrammar)}
  ${workbookStudyGuideHtml("analysis")}
  ${sourceSections || '<div class="bk-muted">(지문 없음)</div>'}
</div>

<div class="page bk-page">
  ${header("Book Workbook", hideKo ? `② 한글 해석 다시 쓰기 · ${p.bookTitle}` : disableCorrection ? `② 선택유닛 전체 학생해석 · ${p.bookTitle}` : `② 선택유닛 전체 학생해석 (첨삭) · ${p.bookTitle}`, `지문 ${allItems.length}건`)}
  ${workbookStudyGuideHtml("translation")}
  ${hideKo
    ? '<div class="bk-legend">코칭 내용을 참고해 해석을 처음부터 다시 써보세요.</div>'
    : disableCorrection
    ? '<div class="bk-legend">학생이 제출한 해석 그대로 출력됩니다.</div>'
    : `<div class="bk-legend">
    <span class="bk-ok">일치</span> ·
    <span class="bk-del">빼야 할 부분</span> ·
    <span class="bk-ins">보충할 부분(모범해석 기준)</span>
  </div>`}
  ${transSections || '<div class="bk-muted">(제출 없음)</div>'}
</div>`}

${wrapUpPages}
${wordPage}
`;
  return wrapDoc(`BookWorkbook ${p.bookTitle}`, body);
};

// ============================================================
// 주간·월간 첨삭 리포트 인쇄 (학생 1명 = 1장)
// ============================================================
export interface CoachingReportPrintPayload {
  studentName: string;
  studentNo: string;
  periodLabel: string;
  passCount: number;
  gradeSummary: string; // "매우잘함 3 · 잘함 5 ..."
  praises: string[];
  memos: { sentenceId: string; gradeLabel: string; atLabel: string; plainMemo: string }[];
  redoCount: number;
  /** "수업 2일 · 5문장 (11/10, 11/12)" */
  classSummary?: string;
  memoFieldSummary: string; // "No skipping 2회 · ..."
  wordAvg: number | null;
  wordMin: number | null;
  wordTests: number;
  handouts: { testDate: string; sessionNo: number; wordHoScore: number | null; syntaxHoResult: string | null }[];
}

export const buildCoachingReportHtml = (p: CoachingReportPrintPayload): string => {
  const gradeChips = p.gradeSummary
    ? `<div class="cr-line"><b>등급 분포</b> · ${escapeHtml(p.gradeSummary)}</div>`
    : "";
  const praiseBlock = p.praises.length
    ? `<div class="section"><div class="section-title">받은 칭찬</div>${p.praises
        .map((t) => `<div class="cr-line">💪 ${escapeHtml(t)}</div>`)
        .join("")}</div>`
    : "";
  const memoBlock = p.memos.length
    ? `<div class="section"><div class="section-title">첨삭 메모 (${p.memos.length}건)</div>${p.memos
        .map(
          (m) => `<div class="cr-memo"><div class="cr-memo-head"><b>${escapeHtml(m.sentenceId)}</b> · ${escapeHtml(m.gradeLabel)} · ${escapeHtml(m.atLabel)}</div><div class="cr-memo-body">${escapeHtml(m.plainMemo).replace(/\n/g, "<br/>")}</div></div>`,
        )
        .join("")}</div>`
    : "";
  const wordLine =
    p.wordAvg != null
      ? `<div class="cr-line"><b>단어테스트</b> · 평균 ${p.wordAvg}% · 최저 ${p.wordMin}% · ${p.wordTests}회</div>`
      : "";
  const handoutBlock = p.handouts.length
    ? `<div class="section"><div class="section-title">핸드아웃 성적</div>${p.handouts
        .map(
          (h) =>
            `<div class="cr-line">${escapeHtml(h.testDate)} ${h.sessionNo}차시 · 단어HO ${h.wordHoScore ?? "-"} · 구문HO ${escapeHtml(h.syntaxHoResult ?? "-")}</div>`,
        )
        .join("")}</div>`
    : "";
  const weakLine =
    p.redoCount > 0 || p.memoFieldSummary || p.classSummary
      ? `<div class="section"><div class="section-title">재학습 · 취약 유형</div>${
          p.redoCount > 0 ? `<div class="cr-line"><b>재학습 지정</b> · ${p.redoCount}회</div>` : ""
        }${p.classSummary ? `<div class="cr-line"><b>수업에서 다룬 문장</b> · ${escapeHtml(p.classSummary)}</div>` : ""}${p.memoFieldSummary ? `<div class="cr-line"><b>항목별 지적</b> · ${escapeHtml(p.memoFieldSummary)}</div>` : ""}</div>`
      : "";

  const body = `
<div class="page">
  <div class="header">
    <div>
      <div class="eyebrow">GWJ EDU · COACHING REPORT</div>
      <div class="title">첨삭 리포트 — ${escapeHtml(p.studentName)} ${escapeHtml(p.studentNo ? `(${p.studentNo})` : "")}</div>
    </div>
    <div class="meta">${escapeHtml(p.periodLabel)}</div>
  </div>
  <div class="section">
    <div class="section-title">학습량 · 등급 요약</div>
    <div class="cr-line"><b>통과 문장</b> · ${p.passCount}개</div>
    ${gradeChips}
    ${wordLine}
  </div>
  ${praiseBlock}
  ${weakLine}
  ${memoBlock}
  ${handoutBlock}
  <style>
    .cr-line { font-size: 9.5pt; line-height: 1.6; margin: 0.5mm 0; }
    .cr-memo { border: 0.4pt solid #bbb; border-radius: 2mm; padding: 1.5mm 2mm; margin: 1.2mm 0; page-break-inside: avoid; }
    .cr-memo-head { font-size: 8.5pt; color: #333; margin-bottom: 0.8mm; }
    .cr-memo-body { font-size: 9pt; line-height: 1.55; white-space: normal; }
  </style>
</div>`;
  return wrapDoc(`첨삭리포트 ${p.studentName} ${p.periodLabel}`, body);
};

// ============================================================
// 관용어구 뱅크 출력 — 학습용 정리지 / 테스트지(+정답지)
// ============================================================
export interface IdiomSheetPayload {
  studentName: string;
  studentNo?: string | null;
  items: { expression: string; meaning: string }[];
  /** study: 영어+뜻 나란히 / test: 영어만, 뜻은 빈칸 + 정답지 페이지 */
  mode: "study" | "test";
}

export const buildIdiomSheetHtml = (p: IdiomSheetPayload): string => {
  const stamp = nowStamp();
  const sName = p.studentName ? escapeHtml(p.studentName) : "_______";
  const sNo = p.studentNo ? `(${escapeHtml(p.studentNo)})` : "";
  const isTest = p.mode === "test";

  const half = Math.ceil(p.items.length / 2);
  const left = p.items.slice(0, half);
  const right = p.items.slice(half);

  const renderRow = (
    it: { expression: string; meaning: string },
    idx0: number,
    blank: boolean,
  ): string => {
    const idx = idx0 + 1;
    const ko = blank
      ? `<div class="cell ko blank">______</div>`
      : `<div class="cell ko">${escapeHtml(it.meaning || "—")}</div>`;
    return `<div class="row"><div class="num">${idx}.</div><div class="cell en">${escapeHtml(it.expression)}</div>${ko}</div>`;
  };

  const grid = (blank: boolean) =>
    p.items.length === 0
      ? `<div class="empty">등록된 관용어구가 없습니다.</div>`
      : `<div class="grid">
          <div class="col">${left.map((it, i) => renderRow(it, i, blank)).join("")}</div>
          <div class="col">${right.map((it, i) => renderRow(it, half + i, blank)).join("")}</div>
        </div>`;

  const headerBlock = (subtitle: string, extraMeta: string) => `
  <div class="header">
    <div>
      <div class="eyebrow">Gongwoojeong · Idiom Bank</div>
      <div class="title">관용어구 ${subtitle}</div>
      <div class="meta">${p.items.length}개 표현</div>
    </div>
    <div class="meta" style="text-align:right">
      <div>학생: <b>${sName}</b> ${sNo}</div>
      <div>출력: ${stamp}</div>
      ${extraMeta}
    </div>
  </div>`;

  const mainPage = `
<div class="page">
  ${headerBlock(isTest ? "테스트지" : "정리지", isTest ? `<div>점수: ___ / ${p.items.length}</div>` : "")}
  ${grid(isTest)}
</div>`;

  const answerPage = isTest
    ? `
<div class="page">
  ${headerBlock("테스트 정답지", "")}
  ${grid(false)}
</div>`
    : "";

  const body = `
<style>
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 4mm; padding: 4mm 5mm; }
  .col { display: flex; flex-direction: column; }
  .row {
    display: grid; grid-template-columns: 7mm 1.2fr 1fr; gap: 2mm;
    align-items: end; border-bottom: 0.5pt solid #000;
    padding: 2mm 0; min-height: 9mm;
  }
  .num { font-size: 8pt; color: #444; text-align: right; padding-right: 1mm; }
  .en { font-size: 10.5pt; font-weight: 600; }
  .ko { font-size: 9.5pt; color: #333; }
  .blank { color: transparent; }
  .empty { padding: 24mm; text-align: center; font-size: 11pt; color: #555; }
</style>
${mainPage}
${answerPage}
`;
  return wrapDoc(`관용어구 ${isTest ? "테스트지" : "정리지"} ${p.studentName}`, body);
};

// ============================================================
// 관용어구 부록 — 워크본 문서 뒤쪽에 붙이는 섹션 (단독 문서가 아님)
// ============================================================
export interface IdiomAppendixPayload {
  studentName: string;
  studentNo?: string | null;
  items: { expression: string; meaning: string }[];
}

export const buildIdiomAppendixSection = (p: IdiomAppendixPayload): string => {
  const half = Math.ceil(p.items.length / 2);
  const left = p.items.slice(0, half);
  const right = p.items.slice(half);
  const sName = p.studentName ? escapeHtml(p.studentName) : "_______";
  const sNo = p.studentNo ? ` (${escapeHtml(p.studentNo)})` : "";

  const row = (it: { expression: string; meaning: string }, idx0: number): string =>
    `<div class="iapx-row"><div class="iapx-num">${idx0 + 1}.</div><div class="iapx-en">${escapeHtml(it.expression)}</div><div class="iapx-ko">${escapeHtml(it.meaning || "—")}</div></div>`;

  const col = (list: typeof left, offset: number) => list.map((it, i) => row(it, offset + i)).join("");

  return `
<section class="iapx">
  <style>
    .iapx { font-family: inherit; margin-top: 5mm; page-break-before: auto; break-before: auto; }
    .iapx-head { display: flex; justify-content: space-between; align-items: baseline; border-bottom: 1.2pt solid #000; padding: 2mm 0 1.5mm; break-after: avoid; page-break-after: avoid; }
    .iapx-title { font-size: 13pt; font-weight: 800; letter-spacing: 0.5px; }
    .iapx-meta { font-size: 9pt; color: #333; }
    .iapx-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 0 5mm; padding: 2.5mm 0 0; }
    .iapx-row { display: grid; grid-template-columns: 6mm 1.2fr 1fr; gap: 2mm; align-items: end; border-bottom: 0.5pt solid #999; padding: 1.6mm 0; min-height: 8mm; break-inside: avoid; page-break-inside: avoid; }
    .iapx-num { font-size: 8pt; color: #555; text-align: right; padding-right: 1mm; }
    .iapx-en { font-size: 10pt; font-weight: 600; word-break: break-word; }
    .iapx-ko { font-size: 9pt; color: #333; word-break: keep-all; }
  </style>
  <div class="iapx-head">
    <div class="iapx-title">부록 · 관용어구 모음</div>
    <div class="iapx-meta">${sName}${sNo} · ${p.items.length}개 표현</div>
  </div>
  <div class="iapx-grid">
    <div>${col(left, 0)}</div>
    <div>${col(right, half)}</div>
  </div>
</section>`;
};

// ============================================================
// 사전활동 부록 — 학생이 고른 "모르는 단어"를 워크북 맨 뒤에 붙인다.
// 뜻·품사는 빈칸: 학생이 사전에서 찾아 쓰고 암기하는 활동지.
// ============================================================
export interface DictionaryActivityPayload {
  studentName: string;
  studentNo?: string | null;
  words: string[];
}

export const buildDictionaryActivitySection = (p: DictionaryActivityPayload): string => {
  if (p.words.length === 0) return "";
  const sName = p.studentName ? escapeHtml(p.studentName) : "_______";
  const sNo = p.studentNo ? ` (${escapeHtml(p.studentNo)})` : "";

  const rows = p.words
    .map(
      (word, i) => `
      <tr>
        <td class="dapx-num">${i + 1}</td>
        <td class="dapx-word">${escapeHtml(word)}</td>
        <td></td><td></td><td></td>
      </tr>`,
    )
    .join("");

  return `
<section class="dapx" style="page-break-before: always; break-before: page;">
  <style>
    .dapx { font-family: inherit; }
    .dapx-head { display: flex; justify-content: space-between; align-items: baseline; border-bottom: 1.2pt solid #000; padding: 2mm 5mm 1.5mm; }
    .dapx-title { font-size: 13pt; font-weight: 800; letter-spacing: 0.5px; }
    .dapx-meta { font-size: 9pt; color: #333; }
    .dapx-guide { font-size: 9pt; color: #333; padding: 2mm 5mm 0; }
    .dapx table { width: calc(100% - 10mm); margin: 2mm 5mm; border-collapse: collapse; table-layout: fixed; }
    .dapx th, .dapx td { border: 0.6pt solid #666; padding: 1.6mm 2mm; height: 9mm; overflow-wrap: anywhere; font-size: 10pt; }
    .dapx th { font-size: 9pt; background: #f0f0f0; }
    .dapx thead { display: table-header-group; }
    .dapx tr { break-inside: avoid; }
    .dapx-num { text-align: center; color: #555; font-size: 8pt; }
    .dapx-word { font-weight: 700; }
  </style>
  <div class="dapx-head">
    <div class="dapx-title">부록 · 사전활동 (모르는 단어)</div>
    <div class="dapx-meta">${sName}${sNo} · ${p.words.length}개 단어</div>
  </div>
  <p class="dapx-guide">사전에서 뜻과 품사를 찾아 쓰고, 암기한 뒤 ✓ 하세요.</p>
  <table>
    <colgroup>
      <col style="width:8%"><col style="width:26%"><col style="width:38%"><col style="width:16%"><col style="width:12%">
    </colgroup>
    <thead>
      <tr><th>번호</th><th>단어</th><th>뜻</th><th>품사</th><th>암기 ✓</th></tr>
    </thead>
    <tbody>${rows}
    </tbody>
  </table>
</section>`;
};
