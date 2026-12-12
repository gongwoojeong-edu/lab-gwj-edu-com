import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";
import { Check, X, Lock, Trash2, Table2, Layers } from "lucide-react";
import { Button } from "@/components/ui/button";
import { VERB_PATTERNS, type VerbPattern } from '@/lib/verbPattern';
import { GrammarTablePanel } from "./GrammarTablePanel";
import { grammarSummary } from "@/lib/grammarTable";
import { GrammarChart } from "./GrammarChart";
import { ElementaryShapeOptions } from './ElementaryShapeOptions';
import { shapeOptionsComplete, type ElementaryShape, type ShapeOptions, type ShapeOptionKey } from '@/lib/elementaryShapeOptions';
import type { GrammarChoice } from "@/lib/grammarTable";
import { createContext, useContext, useEffect, useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

// ============================================================
// 정답 입력 모드 — wrong 상태/스타일 일괄 차단
// ============================================================
const AnswerInputModeContext = createContext(false);
export const AnswerInputModeProvider = AnswerInputModeContext.Provider;
const useAnswerInputMode = () => useContext(AnswerInputModeContext);
/** 정답 입력 모드면 "wrong" → "idle" 로 마스킹 */
const useMaskStatus = () => {
  const ans = useAnswerInputMode();
  return (s: StepStatus): StepStatus => (ans && s === "wrong" ? "idle" : s);
};
import type {
  WordAnswer,
  NounAnswer,
  VerbAnswer,
  AdjAnswer,
  AdvAnswer,
  EtcAnswer,
  POS,
  NounForm,
  AdjForm,
  AdvForm,
  AdvSubtype,
  EtcKind,
  SentenceElement,
  VerbNumber,
  VerbTense,
  VerbAspect,
} from "@/data/sentences";

export type StepStatus = "idle" | "correct" | "wrong";

// ============================================================
// 절 깊이 (1=주절 종속절, 2=절 안의 절, 3=3중 중첩) — 접SV form일 때만 의미 있음
// ============================================================
export type ClauseDepth = 1 | 2 | 3;

// ============================================================
// 명사 진행 상태
// ============================================================
export interface NounProgress {
  form: NounForm | null;
  element: SentenceElement | null;
  role: string | null;
  formStatus: StepStatus;
  elementStatus: StepStatus;
  roleStatus: StepStatus;
  clauseDepth?: ClauseDepth | null; // form === '접SV' 일 때만 의미 있음
}

// ============================================================
// 형용사 진행 상태
// ============================================================
export interface AdjProgress {
  form: AdjForm | null;
  element: "C" | "M" | null;
  role: string | null;
  formStatus: StepStatus;
  elementStatus: StepStatus;
  roleStatus: StepStatus;
  clauseDepth?: ClauseDepth | null;
}

// ============================================================
// 부사 진행 상태
// ============================================================
export interface AdvProgress {
  form: AdvForm | null;
  subtype: AdvSubtype | null;
  role: string | null;
  formStatus: StepStatus;
  subtypeStatus: StepStatus;
  roleStatus: StepStatus;
  clauseDepth?: ClauseDepth | null;
}

// ============================================================
// 기타 진행 상태
// ============================================================
export interface EtcProgress {
  kind: EtcKind | null;
  role: string | null;
  kindStatus: StepStatus;
  roleStatus: StepStatus;
}

// ============================================================
// 동사 진행 상태 (다중 선택)
// ============================================================
export interface VerbProgress {
  pattern?: VerbPattern | null;
  number: VerbNumber | null;
  tense: VerbTense | null;
  aspect: VerbAspect[];
  voice: boolean;
  proVerb: boolean;
  confirmStatus: StepStatus;
}

interface AnalysisPanelProps {
  elementaryMode?: boolean;
  elementaryShape?: ElementaryShape;
  shapeOptions?: ShapeOptions;
  onShapeSelect?: (shape: ElementaryShape) => void;
  onShapeOptionChange?: (key: ShapeOptionKey, value: string) => void;
  selectedWord: string | null;
  selectionId?: string;
  grammarId?: string;
  allowNoElement?: boolean;
  onGrammarCommit?: (choice: GrammarChoice) => void;
  onExtraAdd?: () => void;
  /** Called when the learner presses 확인 on the grammar chart. */
  onSelectionConfirm?: () => void;
  /** Mobile only: referent choices for the selected word, shown inside the drawer. */
  extraLayers?: { id: string; label: string }[];
  onLayerSelect?: (id: string) => void;
  onLayerDelete?: (id: string) => void;
  answer: WordAnswer | null;

  pos: POS | null;
  posStatus: StepStatus;
  onPosChange: (p: POS) => void;

  noun: NounProgress;
  onNounFormChange: (f: NounForm) => void;
  onNounElementChange: (e: SentenceElement) => void;
  onNounRoleChange: (r: string) => void;
  onNounElementRole: (e: SentenceElement, r: string | null) => void;
  /** 절(접SV) 깊이 변경 — 명사절일 때만 호출됨 */
  onNounClauseDepthChange?: (d: ClauseDepth) => void;

  adj: AdjProgress;
  onAdjFormChange: (f: AdjForm) => void;
  onAdjElementChange: (e: "C" | "M") => void;
  onAdjRoleChange: (r: string) => void;
  onAdjElementRole: (e: "C" | "M", r: string | null) => void;
  onAdjClauseDepthChange?: (d: ClauseDepth) => void;

  adv: AdvProgress;
  onAdvFormChange: (f: AdvForm) => void;
  onAdvSubtypeChange: (s: AdvSubtype) => void;
  onAdvRoleChange: (r: string) => void;
  onAdvClauseDepthChange?: (d: ClauseDepth) => void;

  etc: EtcProgress;
  onEtcKindChange: (k: EtcKind) => void;
  onEtcRoleChange: (r: string) => void;
  onEtcCommit?: (kind: EtcKind, role: string) => void;

  verb: VerbProgress;
  onVerbTogglePattern?: (pattern: VerbPattern) => void;
  onVerbToggleNumber: (n: VerbNumber) => void;
  onVerbToggleTense: (t: VerbTense) => void;
  onVerbToggleAspect: (a: VerbAspect) => void;
  onVerbToggleVoice: () => void;
  onVerbToggleProVerb: () => void;
  onVerbConfirm: () => void;

  // ===== Idiom / Phrase layer (Layer 9) — SVOC와 독립 =====
  idiomEnabled?: boolean;        // selectedWordIndices.length >= 1
  idiomExistingMeaning?: string; // 현재 선택 인덱스에 등록된 숙어가 있다면 의미
  onIdiomSave?: (meaning: string) => void;
  onIdiomRemove?: () => void;
  canErase?: boolean;
  onEraseSelection?: () => void;

  // ===== 수식 화살표 (Modifier Arrow) =====
  /** 형용사/M owner에서만 true → [수식 대상 지정] 버튼 노출 */
  canAssignModifierTarget?: boolean;
  /** 현재 selectedId가 pending source인지 — 버튼 ON/OFF 표시 */
  isPendingModifier?: boolean;
  /** 이미 target이 지정되어 있는지 — "지우기" 버튼 노출 */
  hasModifierTarget?: boolean;
  /** 현재 지정된 수식 대상 단어 텍스트 (지정 완료 상태에서 라벨로 표시) */
  currentModifierTargetLabel?: string | null;
  onAssignModifierTarget?: () => void;
  onClearModifierTarget?: () => void;
  onCancelPendingModifier?: () => void;

  // ===== 지시어 화살표 (Referent Arrow, 대명사 전용) =====
  /** POS=명사 owner일 때 true → [지시어 지정] 버튼 노출 */
  canAssignReferentTarget?: boolean;
  isPendingReferent?: boolean;
  hasReferentTarget?: boolean;
  /** 현재 지정된 지시 대상 단어 텍스트 */
  currentReferentTargetLabel?: string | null;
  onAssignReferentTarget?: () => void;
  onClearReferentTarget?: () => void;
  onCancelPendingReferent?: () => void;

  // ===== 정답 저장 워크플로우 =====
  answerInputMode?: boolean;
  ownerStatus?: "empty" | "dirty" | "saved";
  onSaveAnswer?: () => void;
  onDiscardAnswer?: () => void;
}

// ============================================================
// LAYER 01: 품사 (5종 모두 활성)
// ============================================================
const POS_LIST: { key: POS; circle: string; label: string }[] = [
  { key: "명사", circle: "ⓝ", label: "명사" },
  { key: "형용사", circle: "ⓐ", label: "형용사" },
  { key: "부사", circle: "ⓓ", label: "부사" },
  { key: "동사", circle: "ⓥ", label: "동사" },
  { key: "기타", circle: "ⓔ", label: "기타" },
];

// ============================================================
// LAYER 02: 명사 형태
// ============================================================
const NOUN_FORMS: { key: NounForm; circle: string; label: string }[] = [
  { key: "명사", circle: "①", label: "명사" },
  { key: "to V", circle: "⑤", label: "to V" },
  { key: "V-ing", circle: "⑧", label: "V-ing" },
  { key: "접SV", circle: "⑪", label: "접SV" },
];

// LAYER 02: 형용사 형태
const ADJ_FORMS: { key: AdjForm; circle: string; label: string }[] = [
  { key: "형용사", circle: "②", label: "형용사" },
  { key: "to V", circle: "⑥", label: "to V" },
  { key: "V-ing/PP", circle: "⑨", label: "V-ing/PP" },
  { key: "접SV", circle: "⑫", label: "접SV" },
  // "전N"은 Layer02에서 제거 — [수식 대상 지정] 옆에 단축 버튼으로 이동
];

// LAYER 02: 부사 형태
const ADV_FORMS: { key: AdvForm; circle: string; label: string }[] = [
  { key: "부사", circle: "③", label: "부사" },
  { key: "to V", circle: "⑦", label: "to V" },
  { key: "ing/pp", circle: "⑩", label: "ing/pp" },
  { key: "접SV", circle: "⑬", label: "접SV" },
  { key: "전N", circle: "⑮", label: "전N" },
];

// LAYER 02: 기타 종류
const ETC_KINDS: { key: EtcKind; label: string }[] = [
  { key: "비교", label: "비교" },
  { key: "의문문", label: "의문문" },
  { key: "감탄문", label: "감탄문" },
  { key: "명령문", label: "명령문" },
  { key: "접속", label: "접속" },
  { key: "가정법", label: "가정법" },
  { key: "도치/생략/동격", label: "도치/생략/동격" },
  { key: "삽입", label: "삽입" },
  { key: "부연", label: "부연" },
];

// ============================================================
// LAYER 03a: 문장성분 (명사용 4개)
// ============================================================
const ELEMENTS: { key: SentenceElement; label: string; colorClass: string }[] = [
  { key: "S", label: "주어", colorClass: "bg-element-s-bg text-element-s border-element-s/40" },
  { key: "O", label: "목적어", colorClass: "bg-element-o-bg text-element-o border-element-o/40" },
  { key: "C", label: "보어", colorClass: "bg-element-c-bg text-element-c border-element-c/40" },
  { key: "M", label: "수식어", colorClass: "bg-element-m-bg text-element-m border-element-m/40" },
];

// 형용사용 (C, M만)
const ADJ_ELEMENTS: { key: "C" | "M"; label: string; colorClass: string }[] = [
  { key: "C", label: "보어", colorClass: "bg-element-c-bg text-element-c border-element-c/40" },
  { key: "M", label: "수식어", colorClass: "bg-element-m-bg text-element-m border-element-m/40" },
];

// ============================================================
// LAYER 03b: 역할 옵션 표현
// ----
// RoleOption: 단일 버튼 또는 그룹(헤더 + 버튼 목록)
// 그룹의 header는 클릭 불가능한 라벨, items만 선택 가능
// ============================================================
export type RoleOption =
  | string
  | { header: string; items: string[] };

const COMMON_ROLES_BY_ELEMENT: Record<SentenceElement, RoleOption[]> = {
  S: ["주어", "대명사", "가주어", "진주어"],
  O: [
    "목적어(타동)",
    "대명사",
    "간접목적어",
    "직접목적어",
    "가목적어",
    "진목적어",
    "전치사의o",
    "to V의o",
    "V-ing의o",
  ],
  C: ["주격보어", "목적격보어", "대명사"],
  M: [],
};

const FORM_BONUS_ROLES_BY_ELEMENT: Partial<
  Record<NounForm, Partial<Record<SentenceElement, string[]>>>
> = {
  "to V": { S: ["의미상주어"] },
  "V-ing": { S: ["의미상주어"] },
};

const FORM_ONLY_ROLES: Partial<Record<NounForm, RoleOption[]>> = {
  "to V": [
    "toV(주어)", "toV(목적어)", "toV(보어)", "의문사(to V)",
  ],
  "V-ing": [
    "동명사(주어)", "동명사(목적어)", "동명사(보어)",
  ],
  // 명사절 — 5개 form × 3개 SVOC role(주어/목적어/보어) = 15 평탄 버튼
  // 라벨 자체가 부배지로 그대로 노출됨 (열 순서 유지)
  "접SV": [
    "that(주어)", "that(목적어)", "that(보어)",
    "whether/if(주어)", "whether/if(목적어)", "whether/if(보어)",
    "의문사(주어)", "의문사(목적어)", "의문사(보어)",
    "관대what(주어)", "관대what(목적어)", "관대what(보어)",
    "복합관대~ever(주어)", "복합관대~ever(목적어)", "복합관대~ever(보어)",
  ],
};

// ============================================================
// 형용사 세부역할 매핑
// ============================================================
const ADJ_ROLES_BY_FORM: Record<AdjForm, RoleOption[]> = {
  "형용사": ["형용사", "a주격보어", "a목적격보어", "a명사수식"],
  "to V": ["to 명사뒤수식"],
  // 어법테이블 ⑨: V-ing(~하는) / p.p.(~된)
  "V-ing/PP": ["V-ing", "p.p."],
  // 어법테이블 ⑫: 관계대명사 / 관계부사
  "접SV": ["관계대명사", "관계부사"],
  "전N": ["형용사 전치사구"],
};

/** 어법테이블 간소화 이전에 저장된 세부역할을 현재 버튼 이름으로 읽는다(표시용). */
export const currentAdjRoleName = (role: string | null | undefined): string | null => {
  if (!role) return null;
  if (role.startsWith("관대 ")) return "관계대명사";
  if (role.startsWith("관부 ")) return "관계부사";
  if (/^ing ?명사|^ing (주격|목적격)보어/.test(role)) return "V-ing";
  if (/^pp ?명사|^pp (주격|목적격)보어/.test(role)) return "p.p.";
  return role;
};

// 형용사: element 단계 스킵하는 form (전N은 자동 M, 접SV는 자동 M, to V는 자동 M)
const ADJ_FORM_SKIPS_ELEMENT: Partial<Record<AdjForm, "C" | "M">> = {
  "전N": "M",
  "접SV": "M",
  "to V": "M",
  "V-ing/PP": "M",
};

// ============================================================
// 부사 세부역할 매핑
// ============================================================
const ADV_ROLES_BY_FORM: Record<AdvForm, RoleOption[]> = {
  "부사": ["부사"],
  "to V": ["목적", "감정의원인", "판단의근거", "결과"],
  "ing/pp": ["분사구문"],
  "접SV": ["시간", "이유", "조건", "양보", "결과", "목적"],
  "전N": ["부사 전치사구"],
};

// 부사 form일 때만 보이는 sub-type 행
const ADV_SUBTYPES: { key: AdvSubtype; label: string }[] = [
  { key: "일반부사", label: "일반부사" },
  { key: "접속부사", label: "접속부사" },
  { key: "유도부사", label: "유도부사" },
];

// ============================================================
// 기타 세부역할 매핑
// ============================================================
const ETC_ROLES_BY_KIND: Record<EtcKind, RoleOption[]> = {
  "비교": ["원급", "비교급", "최상급", "비교구문"],
  "의문문": ["의문대명사", "의문부사", "의문형용사", "간접의문"],
  "감탄문": ["What 감탄", "How 감탄"],
  "명령문": ["긍정명령", "부정명령", "Let 명령"],
  "접속": ["병렬", "상관", "유사관대"],
  "가정법": [
    {
      header: "가정법",
      items: ["가정법 현재", "가정법 과거", "가정법 과거완료", "혼합가정법"],
    },
    {
      header: "I wish",
      items: ["가정법 과거", "가정법 과거완료"],
    },
    {
      header: "as if",
      items: ["가정법 과거", "가정법 과거완료"],
    },
  ],
  "도치/생략/동격": [
    { header: "기타", items: ["도치", "생략", "동격"] },
  ],
  "삽입": ["어구 삽입", "절 삽입", "콤마 삽입"],
  "부연": ["부연 설명", "동격 부연", "추가 정보"],
};

const StatusPill = ({ status }: { status: StepStatus }) => {
  const mask = useMaskStatus();
  const s = mask(status);
  if (s === "correct")
    return (
      <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-element-o uppercase tracking-wider">
        <Check className="size-3" /> OK
      </span>
    );
  if (s === "wrong")
    return (
      <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-destructive uppercase tracking-wider">
        <X className="size-3" /> Try
      </span>
    );
  return null;
};

export const AnalysisPanel = ({
  selectedWord,
  selectionId,
  grammarId,
  allowNoElement = false,
  onGrammarCommit,
  onExtraAdd,
  onSelectionConfirm,
  extraLayers = [],
  onLayerSelect,
  onLayerDelete,
  answer,
  pos,
  posStatus,
  onPosChange,
  noun,
  onNounFormChange,
  onNounElementChange,
  onNounRoleChange,
  onNounElementRole,
  onNounClauseDepthChange,
  adj,
  onAdjFormChange,
  onAdjElementChange,
  onAdjRoleChange,
  onAdjElementRole,
  onAdjClauseDepthChange,
  adv,
  onAdvFormChange,
  onAdvSubtypeChange,
  onAdvRoleChange,
  onAdvClauseDepthChange,
  etc,
  onEtcKindChange,
  onEtcRoleChange,
  onEtcCommit,
  verb,
  onVerbTogglePattern,
  onVerbToggleNumber,
  onVerbToggleTense,
  onVerbToggleAspect,
  onVerbToggleVoice,
  onVerbToggleProVerb,
  onVerbConfirm,
  idiomEnabled,
  idiomExistingMeaning,
  onIdiomSave,
  onIdiomRemove,
  canErase,
  onEraseSelection,
  canAssignModifierTarget,
  isPendingModifier,
  hasModifierTarget,
  currentModifierTargetLabel,
  onAssignModifierTarget,
  onClearModifierTarget,
  onCancelPendingModifier,
  canAssignReferentTarget,
  isPendingReferent,
  hasReferentTarget,
  currentReferentTargetLabel,
  onAssignReferentTarget,
  onClearReferentTarget,
  onCancelPendingReferent,
  ownerStatus = "empty",
  onSaveAnswer,
  onDiscardAnswer,
  elementaryMode = false,
  elementaryShape,
  shapeOptions = {},
  onShapeSelect,
  onShapeOptionChange,
}: AnalysisPanelProps) => {
  const answerInputMode = useAnswerInputMode();
  const isMobile = useIsMobile();
  const hasSelection = !!selectedWord;
  const [selectionMenu, setSelectionMenu] = useState<'grammar' | 'extra' | null>(null);
  // The selector opens under the sentence as soon as a word is picked; extra layers show their own chooser.
  useEffect(() => {
    setSelectionMenu(selectionId && !selectionId.includes('::extra-') ? 'grammar' : null);
  }, [selectionId]);

  // ALWAYS-ON 정책: selection 이 없어도 메뉴/지우개/관용구 카드는 항상 노출.
  // 원본 answer 의 pos 는 표시에 사용하지 않는다 (AI 추론 0%).
  const currentPos = pos ?? null;
  const posCorrect = posStatus === "correct";
  const isNoun = currentPos === "명사";
  const isVerb = currentPos === "동사";
  const isAdj = currentPos === "형용사";
  const isAdv = currentPos === "부사";
  const isEtc = currentPos === "기타";

  // 수식/지시어 props 묶음 — Noun/Adj 패널 내부 Layer 3 하단에서 사용
  const modifierSectionProps = {
    canAssignModifierTarget: !!canAssignModifierTarget,
    isPendingModifier: !!isPendingModifier,
    hasModifierTarget: !!hasModifierTarget,
    currentModifierTargetLabel: currentModifierTargetLabel ?? null,
    onAssignModifierTarget,
    onClearModifierTarget,
    onCancelPendingModifier,
  };
  const referentSectionProps = {
    canAssignReferentTarget: !!canAssignReferentTarget,
    isPendingReferent: !!isPendingReferent,
    hasReferentTarget: !!hasReferentTarget,
    currentReferentTargetLabel: currentReferentTargetLabel ?? null,
    onAssignReferentTarget,
    onClearReferentTarget,
    onCancelPendingReferent,
  };

  const renderSubPanel = () => {
    if ((isNoun || isAdj || isAdv) && onGrammarCommit) {
      const details = isNoun ? noun : isAdj ? adj : adv;
      return <>
        <GrammarTablePanel allowNoElement={allowNoElement} key={`${selectionId}-${currentPos}`} pos={isNoun ? "명사" : isAdj ? "형용사" : "부사"}
          progress={{ pos: currentPos, grammarId, ...details }} onCommit={onGrammarCommit} />
        {isNoun && <RelationSection variant="referent" isPending={referentSectionProps.isPendingReferent} hasTarget={referentSectionProps.hasReferentTarget} currentTargetLabel={referentSectionProps.currentReferentTargetLabel} onAssign={onAssignReferentTarget} onClear={onClearReferentTarget} onCancel={onCancelPendingReferent} />}
        {(isAdj || isAdv) && <RelationSection variant="modifier" isPending={modifierSectionProps.isPendingModifier} hasTarget={modifierSectionProps.hasModifierTarget} currentTargetLabel={modifierSectionProps.currentModifierTargetLabel} onAssign={onAssignModifierTarget} onClear={onClearModifierTarget} onCancel={onCancelPendingModifier} />}
      </>;
    }
    if (isVerb)
      return (
        <VerbPanel
          verb={verb}
          onVerbTogglePattern={onVerbTogglePattern}
          onVerbToggleNumber={onVerbToggleNumber}
          onVerbToggleTense={onVerbToggleTense}
          onVerbToggleAspect={onVerbToggleAspect}
          onVerbToggleVoice={onVerbToggleVoice}
          onVerbToggleProVerb={onVerbToggleProVerb}
          onVerbConfirm={onVerbConfirm}
        />
      );
    if (isAdj)
      return (
        <AdjPanel
          answer={(answer as AdjAnswer | null) ?? undefined}
          adj={adj}
          onAdjFormChange={onAdjFormChange}
          onAdjElementChange={onAdjElementChange}
          onAdjRoleChange={onAdjRoleChange}
          onAdjElementRole={onAdjElementRole}
          onClauseDepthChange={onAdjClauseDepthChange}
          modifier={modifierSectionProps}
        />
      );
    if (isAdv)
      return (
        <AdvPanel
          answer={(answer as AdvAnswer | null) ?? undefined}
          adv={adv}
          onAdvFormChange={onAdvFormChange}
          onAdvSubtypeChange={onAdvSubtypeChange}
          onAdvRoleChange={onAdvRoleChange}
          onClauseDepthChange={onAdvClauseDepthChange}
        />
      );
    if (isEtc)
      return (
        <EtcPanel
          answer={(answer as EtcAnswer | null) ?? undefined}
          etc={etc}
          onEtcKindChange={onEtcKindChange}
          onEtcRoleChange={onEtcRoleChange}
          onEtcCommit={onEtcCommit}
          idiomEnabled={!!idiomEnabled}
          idiomSurface={selectedWord ?? ""}
          idiomExistingMeaning={idiomExistingMeaning}
          onIdiomSave={onIdiomSave}
          onIdiomRemove={onIdiomRemove}
          answerInputMode={answerInputMode}
        />
      );
    return null;
  };

  const chartProgress = { pos: currentPos, grammarId, ...(isNoun ? noun : isAdj ? adj : isAdv ? adv : {}) };
  const chartSummary = hasSelection ? grammarSummary(chartProgress) : undefined;
  const renderChart = () => onGrammarCommit ? <GrammarChart allowNoElement={allowNoElement} key={selectionId} progress={chartProgress}
      onCommit={onGrammarCommit} onVerbSelect={() => onPosChange('동사')} onConfirm={() => { setSelectionMenu(null); onSelectionConfirm?.(); }}
      verbPanel={<VerbPanel compact verb={verb} onVerbTogglePattern={onVerbTogglePattern} onVerbToggleNumber={onVerbToggleNumber} onVerbToggleTense={onVerbToggleTense} onVerbToggleAspect={onVerbToggleAspect} onVerbToggleVoice={onVerbToggleVoice} onVerbToggleProVerb={onVerbToggleProVerb} onVerbConfirm={onVerbConfirm} />}
      extra={<>
    {(isAdj || isAdv) && <RelationSection variant="modifier" isPending={modifierSectionProps.isPendingModifier} hasTarget={modifierSectionProps.hasModifierTarget} currentTargetLabel={modifierSectionProps.currentModifierTargetLabel} onAssign={onAssignModifierTarget} onClear={onClearModifierTarget} onCancel={onCancelPendingModifier} />}
      </>} /> : null;

  if (elementaryMode) return <aside className="min-w-0 bg-card border-t border-border px-3 py-2 space-y-2">
    <p className="truncate text-sm font-bold text-foreground">{selectedWord}</p>
    <div role="group" aria-label="문장 도형" className="flex flex-wrap gap-1.5">
      {([['S', '□ 네모'], ['V', '○ 동그라미'], ['O', '△ 세모'], ['C', '▽ 역삼각형'], ['M', '( ) 괄호']] as const).map(([shape, label]) =>
        <Button key={shape} variant={elementaryShape === shape ? 'default' : 'outline'} className="h-9 px-2" aria-pressed={elementaryShape === shape} onClick={() => onShapeSelect?.(shape)}>{label}</Button>)}
    </div>
    {elementaryShape && onShapeOptionChange && <ElementaryShapeOptions shape={elementaryShape} options={shapeOptions} onChange={onShapeOptionChange} />}
    <div className="flex items-center justify-between gap-2 border-t border-border pt-2">
      <p role="status" className="text-xs text-muted-foreground">{!elementaryShape ? '도형 선택 전' : shapeOptionsComplete(elementaryShape, shapeOptions) ? '✓ 필수 선택 완료' : '필수 선택이 남아 있어요'}</p>
      <Button size="sm" disabled={!elementaryShape || !shapeOptionsComplete(elementaryShape, shapeOptions)} onClick={() => { onSelectionConfirm?.(); }}>확인</Button>
    </div>
  </aside>;

  return (
    <aside className="min-w-0 glass-panel rounded-xl px-2.5 py-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))]">
      {/* 정답 저장/취소 컨트롤은 화면 상단 헤더(정답 초기화 옆)로 이동됨 */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {/* Selected word — 항상 노출, 미선택 시 placeholder */}
        <span
          className={cn(
            "text-sm font-bold truncate max-w-[240px]",
            hasSelection ? "text-foreground" : "text-muted-foreground/60 italic font-kr",
          )}
        >
          {hasSelection ? `"${selectedWord}"` : "단어를 선택하세요"}
        </span>
        <StatusPill status={posStatus} />

        {onGrammarCommit ? <>
          {(['grammar', 'extra'] as const).map(menu => {
            const open = menu === 'grammar' ? selectionMenu === 'grammar' : isEtc && selectionMenu !== 'grammar';
            return <Button key={menu} variant={open ? 'default' : 'outline'} disabled={!hasSelection} aria-expanded={open} className="h-auto min-h-8 sm:min-h-7 max-w-full whitespace-normal gap-1.5 px-2.5 py-1 text-xs" onClick={() => {
              setSelectionMenu(selectionMenu === menu ? null : menu);
              if (menu === 'extra' && (!isEtc || etc.roleStatus === 'correct')) onExtraAdd?.();
            }}>{menu === 'grammar' ? <Table2 className="h-3.5 w-3.5" /> : <Layers className="h-3.5 w-3.5" />}{menu === 'grammar' ? '1·2) 어법테이블 · 문장성분' : '3) 기타 분석'}</Button>;
          })}
          {hasSelection && selectionMenu !== 'grammar' && <p role="status" className={cn('min-w-0 text-xs font-kr', chartSummary ? 'font-bold text-primary' : 'text-muted-foreground')}>
            {chartSummary ? `✓ 선택됨: ${chartSummary}` : isEtc ? '기타 분석을 골라 주세요.' : '아직 선택 전입니다. 어법테이블에서 골라 주세요.'}
          </p>}
        </> : <div className="flex items-center gap-1 flex-wrap">
          {POS_LIST.map(({ key, circle, label }) => {
            const isSelected = pos === key;
            const isCorrect = isSelected && posCorrect;
            const isWrong = !answerInputMode && isSelected && posStatus === "wrong";
            const disabled = !hasSelection;

            const trigger = (
              <Button variant="outline"
                type="button"
                onClick={() => {
                  if (disabled) return;
                  if (key === "기타" && onExtraAdd) {
                    if (!isEtc || etc.roleStatus === "correct") onExtraAdd();
                    return;
                  }
                  onPosChange(key);
                }}
                disabled={disabled}
                title={label}
                className={cn(
                  "inline-flex items-center gap-0.5 h-7 px-2 rounded-lg border text-[11px] font-bold font-kr transition-all",
                  "border-border bg-card text-foreground hover:border-primary/40 hover:bg-secondary",
                  isCorrect && "bg-primary/10 text-primary border-primary/40",
                  isWrong && "border-destructive bg-destructive/10 text-destructive animate-pulse",
                  disabled && "opacity-40 cursor-not-allowed",
                )}
              >
                <span className="font-mono text-[13px] leading-none">{circle}</span>
                <span>{label}</span>
              </Button>
            );

            if (!isMobile && hasSelection && isSelected && (isNoun || isVerb || isAdj || isAdv || isEtc)) {
              return (
                <Popover key={key === "기타" ? `${key}-${selectionId ?? ""}` : key} defaultOpen>
                  <PopoverTrigger asChild>{trigger}</PopoverTrigger>
                  <PopoverContent
                    align="center"
                    side="bottom"
                    sideOffset={8}
                    collisionPadding={12}
                    avoidCollisions
                    className="w-[min(92vw,380px)] p-3 space-y-3 z-[60] max-h-[80dvh] overflow-y-auto"
                  >
                    {renderSubPanel()}
                  </PopoverContent>
                </Popover>
              );
            }

            return <div key={key}>{trigger}</div>;
          })}
        </div>}
      </div>

      {hasSelection && onGrammarCommit && (selectionMenu === 'grammar'
        ? <div className="mt-1.5 border-t border-border pt-1.5">{renderChart()}</div>
        : isEtc ? <div className="mt-1.5 max-w-md border-t border-border pt-1.5">{renderSubPanel()}</div> : null)}
      {isMobile && hasSelection && !onGrammarCommit && <div className="mt-3 border-t border-border pt-3">{renderSubPanel()}</div>}
      {extraLayers.length > 0 && <div className="flex flex-wrap items-center gap-1 mt-1.5 border-t border-border pt-1.5">
        <span className="text-[11px] font-bold text-muted-foreground font-kr">이 자리의 분석</span>
        {extraLayers.map(layer => <div key={layer.id} className="inline-flex items-center gap-1">
          <Button variant={selectionId === layer.id ? "secondary" : "ghost"} size="sm" className="text-xs h-7" onClick={() => onLayerSelect?.(layer.id)}>{layer.label}</Button>
          {layer.id.includes("::extra-") && <Button variant="ghost" size="icon" className="h-7 w-7" title={`${layer.label} 삭제`} aria-label={`${layer.label} 삭제`} onClick={() => onLayerDelete?.(layer.id)}><Trash2 className="h-3 w-3" /></Button>}
        </div>)}
      </div>}

    </aside>
  );
};

// IdiomSection은 외부(Index.tsx 하단 toolbar)에서 직접 사용

// ============================================================
// Idiom / Phrase Section — SVOC 분석과 독립
// 항상 패널 하단에 별도 카드로 노출. enabled=false 면 안내 메시지만 표시.
// ============================================================
export const IdiomSection = ({
  surface,
  existingMeaning,
  answerInputMode,
  onSave,
  onRemove,
  enabled,
}: {
  surface: string;
  existingMeaning?: string;
  answerInputMode: boolean;
  onSave?: (meaning: string) => void;
  onRemove?: () => void;
  enabled: boolean;
}) => {
  const [draft, setDraft] = useState(existingMeaning ?? "");

  // existingMeaning이 외부에서 바뀌면 입력값 동기화
  useEffect(() => {
    setDraft(existingMeaning ?? "");
  }, [existingMeaning]);

  const handleSave = () => {
    const m = draft.trim();
    if (!m) return;
    onSave?.(m);
  };

  return (
    <div className="mt-2 pt-2 border-t-2 border-dashed border-border">
      <div className="flex items-center justify-between mb-1">
        <p className="text-[10px] font-bold uppercase tracking-widest font-kr"
          style={{ color: "hsl(var(--idiom-fg))" }}
        >
          🟩 관용구 / Phrase
        </p>
        {existingMeaning && (
          <span
            className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded"
            style={{
              background: "hsl(var(--idiom-bg))",
              color: "hsl(var(--idiom-fg))",
            }}
          >
            등록됨
          </span>
        )}
      </div>

      {!enabled ? (
        <p className="text-[10px] text-muted-foreground/70 italic font-kr px-1">
          단어를 선택하면 관용구/특수 의미로 등록할 수 있습니다.
        </p>
      ) : answerInputMode ? (
        <div className="space-y-1.5">
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleSave();
              }
            }}
            placeholder={`"${surface}" 의미 (예: ~을 떠맡다)`}
            className="w-full h-8 px-2 rounded-md border border-border bg-background text-[12px] font-kr focus:outline-none focus:ring-2 focus:ring-primary/40"
          />
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleSave}
              disabled={!draft.trim()}
              className="px-2.5 py-1 rounded-md text-[11px] font-bold font-kr transition-colors disabled:opacity-40"
              style={{
                background: "hsl(var(--idiom-bg))",
                color: "hsl(var(--idiom-fg))",
                border: "1px solid hsl(var(--idiom-border))",
              }}
            >
              {existingMeaning ? "수정 저장" : "🟩 관용구 저장"}
            </button>
            {existingMeaning && (
              <button
                type="button"
                onClick={onRemove}
                className="px-2.5 py-1 rounded-md text-[11px] font-bold font-kr bg-destructive/10 text-destructive hover:bg-destructive/20 transition-colors"
              >
                삭제
              </button>
            )}
          </div>
        </div>
      ) : existingMeaning ? (
        <p
          className="text-[12px] font-kr px-2 py-1 rounded"
          style={{
            background: "hsl(var(--idiom-bg))",
            color: "hsl(var(--idiom-fg))",
          }}
        >
          {existingMeaning}
        </p>
      ) : (
        <p className="text-[10px] text-muted-foreground/70 italic font-kr px-1">
          정답 입력 모드에서 관용구로 등록할 수 있습니다.
        </p>
      )}
    </div>
  );
};

// ============================================================
// 공용: 관계(수식 / 지시어) 지정 섹션 — 명사/형용사 패널 내부 Layer 3 하단에 위치
// ============================================================
interface RelationSectionProps {
  /** "modifier" | "referent" — variant에 따라 라벨/색만 다름 */
  variant: "modifier" | "referent";
  isPending: boolean;
  hasTarget: boolean;
  currentTargetLabel: string | null;
  onAssign?: () => void;
  onClear?: () => void;
  onCancel?: () => void;
}
const RelationSection = ({
  variant,
  isPending,
  hasTarget,
  currentTargetLabel,
  onAssign,
  onClear,
  onCancel,
}: RelationSectionProps) => {
  const isMod = variant === "modifier";
  const title = isMod ? "수식 화살표" : "지시어 (대명사)";
  const assignLabel = isMod ? "→ 수식 대상 지정" : "→ 지시어 지정";
  const pendingMsg = isMod
    ? "🎯 본문에서 수식받을 단어를 클릭하세요"
    : "👉 본문에서 가리키는 단어를 클릭하세요";
  const accent = isMod
    ? "bg-primary/10 text-primary hover:bg-primary/20"
    : "bg-muted text-foreground hover:bg-muted/70";
  const targetText = isMod
    ? "text-primary font-bold"
    : "text-foreground font-bold underline decoration-dotted";

  return (
    <div className="mt-2 flex flex-col gap-1.5 border-t border-border/40 pt-2">
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground font-kr">
          {title}
        </span>
        {isPending ? (
          <>
            <span className={cn("text-[11px] font-bold font-kr animate-pulse", isMod ? "text-primary" : "text-foreground")}>
              {pendingMsg}
            </span>
            <button
              type="button"
              onClick={onCancel ?? onAssign}
              className="ml-auto px-2.5 py-1 rounded-md text-[11px] font-bold font-kr transition-colors border bg-secondary text-secondary-foreground border-transparent hover:bg-secondary/70"
              title="지정 취소 (ESC)"
            >
              취소
            </button>
          </>
        ) : hasTarget ? (
          <>
            <span className="text-[11px] font-semibold text-foreground font-kr">
              대상:{" "}
              <span className={targetText}>{currentTargetLabel ?? "?"}</span>
            </span>
            <div className="ml-auto flex items-center gap-1.5">
              <button
                type="button"
                onClick={onAssign}
                className={cn("px-2.5 py-1 rounded-md text-[11px] font-bold font-kr transition-colors border border-transparent", accent)}
                title="다른 단어로 변경"
              >
                ↻ 변경
              </button>
              <button
                type="button"
                onClick={onClear}
                className="px-2.5 py-1 rounded-md text-[11px] font-bold font-kr transition-colors border bg-secondary text-secondary-foreground border-transparent hover:bg-secondary/70"
                title="삭제"
              >
                ✕ 삭제
              </button>
            </div>
          </>
        ) : (
          <button
            type="button"
            onClick={onAssign}
            className={cn("px-2.5 py-1 rounded-md text-[11px] font-bold font-kr transition-colors border border-transparent", accent)}
            title="버튼을 누른 뒤 본문 단어를 클릭하세요"
          >
            {assignLabel}
          </button>
        )}
      </div>
    </div>
  );
};

// 패널에 주입되는 관계 섹션 props
type ModifierSectionInput = {
  canAssignModifierTarget: boolean;
  isPendingModifier: boolean;
  hasModifierTarget: boolean;
  currentModifierTargetLabel: string | null;
  onAssignModifierTarget?: () => void;
  onClearModifierTarget?: () => void;
  onCancelPendingModifier?: () => void;
};
type ReferentSectionInput = {
  canAssignReferentTarget: boolean;
  isPendingReferent: boolean;
  hasReferentTarget: boolean;
  currentReferentTargetLabel: string | null;
  onAssignReferentTarget?: () => void;
  onClearReferentTarget?: () => void;
  onCancelPendingReferent?: () => void;
};

// ============================================================
// 명사 패널
// ============================================================
interface NounPanelProps {
  answer?: NounAnswer;
  noun: NounProgress;
  onNounFormChange: (f: NounForm) => void;
  onNounElementChange: (e: SentenceElement) => void;
  onNounRoleChange: (r: string) => void;
  onNounElementRole: (e: SentenceElement, r: string | null) => void;
  onClauseDepthChange?: (d: ClauseDepth) => void;
  referent?: ReferentSectionInput;
}

const NounPanel = ({
  answer,
  noun,
  onNounFormChange,
  onNounRoleChange,
  onNounElementRole,
  onClauseDepthChange,
  referent,
}: NounPanelProps) => {
  const mask = useMaskStatus();
  const roleStatus = mask(noun.roleStatus);
  const elementStatus = mask(noun.elementStatus);
  const done = roleStatus === "correct";
  const showReferent = !!referent?.canAssignReferentTarget;

  // 라벨에서 element 추론 (form-only 라벨용)
  const inferElement = (label: string): SentenceElement | null => {
    if (/\(주어\)/.test(label) || /의미상주어/.test(label)) return "S";
    if (/\(목적어\)/.test(label)) return "O";
    if (/\(보어\)/.test(label)) return "C";
    return null;
  };

  type Btn = { element: SentenceElement | null; role: string | null; display: string };

  const handlePick = (form: NounForm, btn: Btn) => {
    if (noun.form !== form) onNounFormChange(form);
    if (btn.element) {
      setTimeout(() => onNounElementRole(btn.element!, btn.role), 0);
    } else if (btn.role) {
      setTimeout(() => onNounRoleChange(btn.role!), 0);
    }
  };

  return (
    <>
      {noun.form === "접SV" && onClauseDepthChange && (
        <ClauseDepthRow value={noun.clauseDepth ?? 1} onChange={onClauseDepthChange} />
      )}
      <div className="space-y-1">
        <div className="flex items-center justify-between">
          <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground font-kr">
            Layer 02·03 · 형태 / 성분·세부역할
          </p>
          <StatusPill status={done ? "correct" : roleStatus === "wrong" || elementStatus === "wrong" ? "wrong" : "idle"} />
        </div>
        <div className="space-y-0.5 max-h-[60vh] overflow-y-auto pr-1">
          {NOUN_FORMS.map(({ key: form, circle, label: formLabel }) => {
            const buttons: Btn[] = [];
            const formOnly = FORM_ONLY_ROLES[form] ?? [];
            if (formOnly.length > 0) {
              formOnly.forEach((opt) => {
                if (typeof opt === "string") {
                  buttons.push({ element: inferElement(opt), role: opt, display: opt });
                }
              });
              // 어법테이블 ⑤⑧⑪: 주어·목적어·보어만 (수식어 버튼 없음)
            } else {
              ELEMENTS.forEach(({ key: elKey, label: elLabel }) => {
                const common = COMMON_ROLES_BY_ELEMENT[elKey] ?? [];
                const bonus = FORM_BONUS_ROLES_BY_ELEMENT[form]?.[elKey] ?? [];
                const all = [...common, ...bonus];
                if (all.length === 0 && elKey === "M") {
                  buttons.push({ element: "M", role: null, display: "수식어" });
                  return;
                }
                all.forEach((opt) => {
                  if (typeof opt === "string") {
                    buttons.push({ element: elKey, role: opt, display: `${opt}(${elLabel})` });
                  }
                });
              });
            }

            return (
              <div
                key={form}
                className="flex items-start gap-2 py-1 border-b border-border/40 last:border-0"
              >
                <span
                  className="shrink-0 w-[64px] pt-1 text-[11px] font-bold font-kr text-muted-foreground select-none flex items-center gap-1"
                  aria-hidden
                >
                  {circle && <span className="font-mono text-[12px]">{circle}</span>}
                  {formLabel}
                </span>
                <div className="flex-1 grid grid-cols-2 sm:grid-cols-3 gap-1">
                  {buttons.map((b, idx) => {
                    const sel =
                      noun.form === form &&
                      ((b.element != null && noun.element === b.element && noun.role === b.role) ||
                        (b.element == null && noun.role === b.role));
                    const ok = sel && done;
                    const ng = sel && (roleStatus === "wrong" || elementStatus === "wrong");
                    return (
                      <button
                        key={`${form}-${idx}-${b.display}`}
                        type="button"
                        onClick={() => handlePick(form, b)}
                        disabled={false}
                        className={cn(
                          "px-2 py-1 rounded-md text-[11px] font-bold font-kr transition-all disabled:opacity-30 text-left",
                          ok && "bg-primary/15 text-primary",
                          ng && "bg-destructive/10 text-destructive animate-pulse",
                          !sel && "bg-secondary/60 text-foreground hover:bg-primary/10",
                        )}
                      >
                        {b.display}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      {showReferent && referent && (
        <RelationSection
          variant="referent"
          isPending={referent.isPendingReferent}
          hasTarget={referent.hasReferentTarget}
          currentTargetLabel={referent.currentReferentTargetLabel}
          onAssign={referent.onAssignReferentTarget}
          onClear={referent.onClearReferentTarget}
          onCancel={referent.onCancelPendingReferent}
        />
      )}
      {done && <CompletionBlock label={noun.role ?? noun.form ?? "완료"} />}
    </>
  );
};

// ============================================================
// 명사 form이 to V/V-ing/접SV 일 때도 M(수식어) 옵션을 즉시 선택할 수 있게 하는
// 보조 단축 행 — 결함 #3 보강.
// ============================================================
const NounMShortcut = ({
  selectedRole,
  roleStatus,
  onPick,
}: {
  selectedRole: string | null;
  roleStatus: StepStatus;
  onPick: () => void;
}) => {
  const mask = useMaskStatus();
  const status = mask(roleStatus);
  const sel = selectedRole === "수식어";
  const ok = sel && status === "correct";
  return (
    <div className="flex items-start gap-2 py-1 mt-1 border-t border-border/40">
      <span className="shrink-0 w-[58px] pt-1 text-[11px] font-bold font-kr text-muted-foreground select-none flex items-center gap-1">
        <span className="font-mono text-[12px]">M</span>
        수식어
      </span>
      <div className="flex-1">
        <button
          type="button"
          onClick={onPick}
          className={cn(
            "px-2 py-1 rounded-md text-[11px] font-bold font-kr transition-all",
            ok && "bg-element-m-bg text-element-m border border-element-m/40",
            !sel && "bg-secondary/60 text-foreground hover:bg-primary/10",
          )}
        >
          수식어 (즉시 완료)
        </button>
      </div>
    </div>
  );
};

// ============================================================
// 전치사구 (전N) form 전용 단축 행 — 부사/형용사가 동일한 시각 패턴을 공유.
// 결함 #4: 형용사 전명구를 부사 전명구와 동일한 표기로 통일.
// ============================================================
const PrepPhraseShortcut = ({
  label,
  element,
  elementLabel,
  colorClass,
  selectedRole,
  roleStatus,
  onPick,
}: {
  label: string;
  element: "M";
  elementLabel: string;
  colorClass: string;
  selectedRole: string | null;
  roleStatus: StepStatus;
  onPick: () => void;
}) => {
  const mask = useMaskStatus();
  const status = mask(roleStatus);
  const sel = selectedRole === label;
  const ok = sel && status === "correct";
  const ng = sel && status === "wrong";
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between">
        <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground font-kr">
          Layer 03 · 성분 / 세부역할
        </p>
        <StatusPill status={status} />
      </div>
      <div className="space-y-0.5">
        <div className="flex items-start gap-2 py-1 border-b border-border/40 last:border-0">
          <span className="shrink-0 w-[58px] pt-1 text-[11px] font-bold font-kr text-muted-foreground select-none flex items-center gap-1">
            <span className="font-mono text-[12px]">{element}</span>
            {elementLabel}
          </span>
          <div className="flex-1">
            <button
              type="button"
              onClick={onPick}
              className={cn(
                "px-2 py-1 rounded-md text-[11px] font-bold font-kr transition-all border",
                ok && colorClass,
                ng && "bg-destructive/10 text-destructive border-destructive animate-pulse",
                !sel && "bg-secondary/60 text-foreground border-transparent hover:bg-primary/10",
              )}
            >
              {label}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// ============================================================
// 형용사 패널
// ============================================================
interface AdjPanelProps {
  answer?: AdjAnswer;
  adj: AdjProgress;
  onAdjFormChange: (f: AdjForm) => void;
  onAdjElementChange: (e: "C" | "M") => void;
  onAdjRoleChange: (r: string) => void;
  onAdjElementRole: (e: "C" | "M", r: string | null) => void;
  onClauseDepthChange?: (d: ClauseDepth) => void;
  modifier?: ModifierSectionInput;
}

const AdjPanel = ({
  answer,
  adj,
  onAdjFormChange,
  onAdjRoleChange,
  onAdjElementRole,
  onClauseDepthChange,
  modifier,
}: AdjPanelProps) => {
  const mask = useMaskStatus();
  const roleStatus = mask(adj.roleStatus);
  const elementStatus = mask(adj.elementStatus);
  const done = roleStatus === "correct";
  const showModifier = !!modifier;

  type Btn = { element: "C" | "M" | null; role: string; display: string };

  const handlePick = (form: AdjForm, btn: Btn) => {
    if (adj.form !== form) onAdjFormChange(form);
    if (btn.element) {
      setTimeout(() => onAdjElementRole(btn.element!, btn.role), 0);
    } else {
      setTimeout(() => onAdjRoleChange(btn.role), 0);
    }
  };

  const inferElementForAdj = (label: string): "C" | "M" => (/보어/.test(label) ? "C" : "M");

  return (
    <>
      {adj.form === "접SV" && onClauseDepthChange && (
        <ClauseDepthRow value={adj.clauseDepth ?? 1} onChange={onClauseDepthChange} />
      )}
      <div className="space-y-1">
        <div className="flex items-center justify-between">
          <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground font-kr">
            Layer 02·03 · 형태 / 성분·세부역할
          </p>
          <StatusPill status={done ? "correct" : roleStatus === "wrong" || elementStatus === "wrong" ? "wrong" : "idle"} />
        </div>
        <div className="space-y-0.5 max-h-[60vh] overflow-y-auto pr-1">
          {ADJ_FORMS.map(({ key: form, circle, label: formLabel }) => {
            const opts = ADJ_ROLES_BY_FORM[form] ?? [];
            const skipsEl = !!ADJ_FORM_SKIPS_ELEMENT[form];
            const buttons: Btn[] = [];
            opts.forEach((opt) => {
              if (typeof opt === "string") {
                buttons.push({
                  element: skipsEl ? null : inferElementForAdj(opt),
                  role: opt,
                  display: opt,
                });
              } else {
                // grouped { header, items } — flatten with "header·item" display
                opt.items.forEach((item) => {
                  const role = `${opt.header} ${item}`;
                  buttons.push({
                    element: skipsEl ? null : inferElementForAdj(item),
                    role,
                    display: `${opt.header}·${item}`,
                  });
                });
              }
            });

            return (
              <div
                key={form}
                className="flex items-start gap-2 py-1 border-b border-border/40 last:border-0"
              >
                <span
                  className="shrink-0 w-[64px] pt-1 text-[11px] font-bold font-kr text-muted-foreground select-none flex items-center gap-1"
                  aria-hidden
                >
                  {circle && <span className="font-mono text-[12px]">{circle}</span>}
                  {formLabel}
                </span>
                <div className="flex-1 grid grid-cols-2 sm:grid-cols-3 gap-1">
                  {buttons.map((b, idx) => {
                    const sel =
                      adj.form === form &&
                      ((b.element != null && adj.element === b.element && adj.role === b.role) ||
                        (b.element == null && currentAdjRoleName(adj.role) === b.role));
                    const ok = sel && done;
                    const ng = sel && (roleStatus === "wrong" || elementStatus === "wrong");
                    return (
                      <button
                        key={`${form}-${idx}-${b.display}`}
                        type="button"
                        onClick={() => handlePick(form, b)}
                        className={cn(
                          "px-2 py-1 rounded-md text-[11px] font-bold font-kr transition-all disabled:opacity-30 text-left",
                          ok && "bg-primary/15 text-primary",
                          ng && "bg-destructive/10 text-destructive animate-pulse",
                          !sel && "bg-secondary/60 text-foreground hover:bg-primary/10",
                        )}
                      >
                        {b.display}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      {/* 형용사 전N 단축 — Layer02에서 제거되어 [수식 대상 지정] 옆으로 이동 */}
      {showModifier && modifier && (
        <div className="flex items-center gap-2 mt-2 flex-wrap">
          <button
            type="button"
            onClick={() => {
              if (adj.form !== "전N") onAdjFormChange("전N");
              setTimeout(() => onAdjRoleChange("형용사 전치사구"), 0);
            }}
            className={cn(
              "px-2.5 py-1 rounded-md text-[11px] font-bold font-kr border transition-colors",
              adj.form === "전N" && adj.role === "형용사 전치사구"
                ? "bg-primary/15 text-primary border-primary/40"
                : "bg-secondary/60 text-foreground border-transparent hover:bg-primary/10",
            )}
            title="전치사구가 명사를 수식 (형용사 전N)"
          >
            ⑭ 전N (형용사 전치사구)
          </button>
        </div>
      )}
      {showModifier && modifier && (
        <RelationSection
          variant="modifier"
          isPending={modifier.isPendingModifier}
          hasTarget={modifier.hasModifierTarget}
          currentTargetLabel={modifier.currentModifierTargetLabel}
          onAssign={modifier.onAssignModifierTarget}
          onClear={modifier.onClearModifierTarget}
          onCancel={modifier.onCancelPendingModifier}
        />
      )}
      {done && <CompletionBlock label={adj.role ?? adj.form ?? "완료"} />}
    </>
  );
};

// ============================================================
// 평탄 Element-Role 그리드 (Layer 03 통합)
// 좌측: element 라벨 (헤더, 클릭 불가)
// 우측: 해당 element의 role 버튼들 — 한 번 클릭으로 element+role 동시 저장
// M (수식어): role 후보가 없으면 라벨 자체가 클릭 가능 → 즉시 완료
// ============================================================
const ElementRoleGrid = ({
  unlocked,
  element,
  elementStatus: rawElementStatus,
  role,
  roleStatus: rawRoleStatus,
  groups,
  onPick,
}: {
  unlocked: boolean;
  element: string | null;
  elementStatus: StepStatus;
  role: string | null;
  roleStatus: StepStatus;
  groups: { element: string; label: string; colorClass: string; options: RoleOption[] }[];
  onPick: (element: string, role: string | null) => void;
}) => {
  const mask = useMaskStatus();
  const elementStatus = mask(rawElementStatus);
  const roleStatus = mask(rawRoleStatus);
  const done = roleStatus === "correct";

  if (!unlocked) {
    return (
      <div className="space-y-1.5">
        <p className="text-[10px] font-bold uppercase tracking-widest flex items-center gap-1 font-kr text-muted-foreground/40">
          <Lock className="size-2.5" />
          Layer 03 · 성분 / 세부역할
        </p>
        <p className="text-[11px] text-muted-foreground/60 italic font-kr px-1">
          형태 정답 후 열립니다.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between">
        <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground font-kr">
          Layer 03 · 성분 / 세부역할
        </p>
        <StatusPill status={done ? "correct" : roleStatus === "wrong" || elementStatus === "wrong" ? "wrong" : "idle"} />
      </div>
      <div className="space-y-0.5 max-h-[60vh] overflow-y-auto pr-1">
        {groups.map((g) => {
          const isM = g.element === "M";

          // M with no role options → single button
          if (isM && g.options.length === 0) {
            const sel = element === g.element;
            const ok = sel && elementStatus === "correct";
            const ng = sel && elementStatus === "wrong";
            return (
              <div
                key={g.element}
                className="flex items-start gap-2 py-1 border-b border-border/40 last:border-0"
              >
                <span className="shrink-0 w-[58px] pt-1 text-[11px] font-bold font-kr text-muted-foreground select-none flex items-center gap-1">
                  <span className="font-mono text-[12px]">{g.element}</span>
                  {g.label}
                </span>
                <div className="flex-1">
                  <button
                    type="button"
                    onClick={() => onPick(g.element, null)}
                    disabled={false}
                    className={cn(
                      "px-2 py-1 rounded-md text-[11px] font-bold font-kr transition-all disabled:opacity-30",
                      ok && g.colorClass,
                      ng && "bg-destructive/10 text-destructive border-destructive animate-pulse",
                      !sel && "bg-secondary/60 text-foreground hover:bg-primary/10",
                    )}
                  >
                    수식어 (즉시 완료)
                  </button>
                </div>
              </div>
            );
          }

          // 옵션 평탄화: '/'로 split
          const buttons: { value: string; display: string }[] = [];
          g.options.forEach((opt) => {
            if (typeof opt === "string") {
              const parts = opt.split("/").map((p) => p.trim()).filter(Boolean);
              if (parts.length <= 1) buttons.push({ value: opt, display: opt });
              else parts.forEach((p) => buttons.push({ value: p, display: p }));
            } else {
              opt.items.forEach((item) => {
                item
                  .split("/")
                  .map((p) => p.trim())
                  .filter(Boolean)
                  .forEach((p) =>
                    buttons.push({ value: `${opt.header} ${p}`, display: `${opt.header} ${p}` }),
                  );
              });
            }
          });

          if (buttons.length === 0) return null;

          return (
            <div
              key={g.element}
              className="flex items-start gap-2 py-1 border-b border-border/40 last:border-0"
            >
              <span className="shrink-0 w-[58px] pt-1 text-[11px] font-bold font-kr text-muted-foreground select-none flex items-center gap-1">
                <span className="font-mono text-[12px]">{g.element}</span>
                {g.label}
              </span>
              <div className="flex-1 grid grid-cols-2 sm:grid-cols-3 gap-1">
                {buttons.map((b) => {
                  const sel = element === g.element && role === b.value;
                  const ok = sel && done;
                  const ng = sel && (roleStatus === "wrong" || elementStatus === "wrong");
                  return (
                    <button
                      key={`${g.element}-${b.value}`}
                      type="button"
                      onClick={() => onPick(g.element, b.value)}
                      disabled={false}
                      className={cn(
                        "px-2 py-1 rounded-md text-[11px] font-bold font-kr transition-all disabled:opacity-30 text-left",
                        ok && "bg-primary/15 text-primary",
                        ng && "bg-destructive/10 text-destructive animate-pulse",
                        !sel && "bg-secondary/60 text-foreground hover:bg-primary/10",
                      )}
                    >
                      {b.display}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

// ============================================================
// 부사 패널 (LAYER 02 → 03 / 03a 없음)
// ============================================================
interface AdvPanelProps {
  answer?: AdvAnswer;
  adv: AdvProgress;
  onAdvFormChange: (f: AdvForm) => void;
  onAdvSubtypeChange: (s: AdvSubtype) => void;
  onAdvRoleChange: (r: string) => void;
  onClauseDepthChange?: (d: ClauseDepth) => void;
}

const AdvPanel = ({
  answer,
  adv,
  onAdvFormChange,
  onAdvSubtypeChange,
  onAdvRoleChange,
  onClauseDepthChange,
}: AdvPanelProps) => {
  const mask = useMaskStatus();
  const advRoleStatus = mask(adv.roleStatus);
  const done = advRoleStatus === "correct";

  // form 클릭 → 자동으로 form + (필요시 subtype은 별도 클릭) + role 한번에
  const handlePick = (form: AdvForm, value: string, subtype?: AdvSubtype) => {
    if (adv.form !== form) onAdvFormChange(form);
    if (subtype && adv.subtype !== subtype) {
      setTimeout(() => onAdvSubtypeChange(subtype), 0);
    }
    setTimeout(() => onAdvRoleChange(value), 0);
  };

  return (
    <>
      {adv.form === "접SV" && onClauseDepthChange && (
        <ClauseDepthRow value={adv.clauseDepth ?? 1} onChange={onClauseDepthChange} />
      )}
      <div className="space-y-1">
        <div className="flex items-center justify-between">
          <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground font-kr">
            Layer 02·03 · 형태 / 세부역할
          </p>
          <StatusPill status={advRoleStatus} />
        </div>
        <div className="space-y-0.5 max-h-[60vh] overflow-y-auto pr-1">
          {ADV_FORMS.map(({ key: form, circle, label: formLabel }) => {
            const options = ADV_ROLES_BY_FORM[form] ?? [];
            const isPlainAdverb = form === "부사";

            const buttons: { value: string; display: string; subtype?: AdvSubtype }[] = [];
            if (isPlainAdverb) {
              // 일반부사 / 접속부사를 직접 두 개 버튼으로
              ADV_SUBTYPES.forEach((s) => {
                buttons.push({ value: s.label, display: s.label, subtype: s.key });
              });
            } else {
              options.forEach((opt) => {
                if (typeof opt === "string") {
                  opt
                    .split("/")
                    .map((p) => p.trim())
                    .filter(Boolean)
                    .forEach((p) => buttons.push({ value: p, display: p }));
                } else {
                  opt.items.forEach((item) =>
                    item
                      .split("/")
                      .map((p) => p.trim())
                      .filter(Boolean)
                      .forEach((p) =>
                        buttons.push({ value: `${opt.header} ${p}`, display: p }),
                      ),
                  );
                }
              });
            }

            return (
              <div
                key={form}
                className="flex items-start gap-2 py-1 border-b border-border/40 last:border-0"
              >
                <span
                  className="shrink-0 w-[64px] pt-1 text-[11px] font-bold font-kr text-muted-foreground select-none flex items-center gap-1"
                  aria-hidden
                >
                  {circle && <span className="font-mono text-[12px]">{circle}</span>}
                  {formLabel}
                </span>
                <div className="flex-1 grid grid-cols-2 sm:grid-cols-3 gap-1">
                  {buttons.map((b) => {
                    const sel = adv.form === form && adv.role === b.value;
                    const ok = sel && done;
                    const ng = sel && advRoleStatus === "wrong";
                    return (
                      <button
                        key={`${form}-${b.value}`}
                        type="button"
                        onClick={() => handlePick(form, b.value, b.subtype)}
                        disabled={false}
                        className={cn(
                          "px-2 py-1 rounded-md text-[11px] font-bold font-kr transition-all disabled:opacity-30 text-left",
                          ok && "bg-primary/15 text-primary",
                          ng && "bg-destructive/10 text-destructive animate-pulse",
                          !sel && "bg-secondary/60 text-foreground hover:bg-primary/10",
                        )}
                      >
                        {b.display}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      {done && <CompletionBlock label={adv.role ?? adv.form ?? "완료"} />}
    </>
  );
};

// ============================================================
// 기타 패널 (LAYER 02 종류 → LAYER 03 세부)
// ============================================================
interface EtcPanelProps {
  answer?: EtcAnswer;
  etc: EtcProgress;
  onEtcKindChange: (k: EtcKind) => void;
  onEtcRoleChange: (r: string) => void;
  onEtcCommit?: (kind: EtcKind, role: string) => void;
  // 관용구 통합
  idiomEnabled: boolean;
  idiomSurface: string;
  idiomExistingMeaning?: string;
  onIdiomSave?: (meaning: string) => void;
  onIdiomRemove?: () => void;
  answerInputMode: boolean;
}

const EtcPanel = ({
  answer,
  etc,
  onEtcKindChange,
  onEtcRoleChange,
  onEtcCommit,
  idiomEnabled,
  idiomSurface,
  idiomExistingMeaning,
  onIdiomSave,
  onIdiomRemove,
  answerInputMode,
}: EtcPanelProps) => {
  const mask = useMaskStatus();
  const etcRoleStatus = mask(etc.roleStatus);
  const done = etcRoleStatus === "correct";

  // 한 번 클릭으로 kind + role 동시 설정
  const handlePick = (kind: EtcKind, value: string) => {
    if (onEtcCommit) { onEtcCommit(kind, value); return; }
    if (etc.kind !== kind) onEtcKindChange(kind);
    // kind change가 비동기일 수 있어, 다음 tick에 role 설정
    setTimeout(() => onEtcRoleChange(value), 0);
  };

  return (
    <>
      {/* 관용구 등록 — 기타 패널 상단 */}
      <IdiomSection
        surface={idiomSurface}
        existingMeaning={idiomExistingMeaning}
        answerInputMode={answerInputMode}
        onSave={onIdiomSave}
        onRemove={onIdiomRemove}
        enabled={idiomEnabled}
      />
      <div className="space-y-1 mt-2">
        <div className="flex items-center justify-between">
          <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground font-kr">
            Layer 02·03 · 종류 / 세부역할
          </p>
          <StatusPill status={etcRoleStatus} />
        </div>
        <div className="space-y-0.5 max-h-[60vh] overflow-y-auto pr-1">
          {ETC_KINDS.map(({ key: kind, label: kindLabel }) => {
            const options = ETC_ROLES_BY_KIND[kind] ?? [];
            // 평탄화: 모든 옵션을 { value, display } 버튼 목록으로
            const buttons: { value: string; display: string; group?: string }[] = [];
            options.forEach((opt) => {
              if (typeof opt === "string") {
                opt
                  .split("/")
                  .map((p) => p.trim())
                  .filter(Boolean)
                  .forEach((p) => buttons.push({ value: p, display: p }));
              } else {
                opt.items.forEach((item) => {
                  item
                    .split("/")
                    .map((p) => p.trim())
                    .filter(Boolean)
                    .forEach((p) =>
                      buttons.push({
                        value: `${opt.header} ${p}`,
                        display: p,
                        group: opt.header,
                      }),
                    );
                });
              }
            });

            // group이 있는 경우 group별로 묶기
            const grouped = new Map<string | undefined, typeof buttons>();
            buttons.forEach((b) => {
              const arr = grouped.get(b.group) ?? [];
              arr.push(b);
              grouped.set(b.group, arr);
            });

            return (
              <div
                key={kind}
                className="flex items-start gap-2 py-1 border-b border-border/40 last:border-0"
              >
                {/* 좌측 고정 헤더 (클릭 불가) */}
                <span
                  className="shrink-0 w-[58px] pt-1 text-[11px] font-bold font-kr text-muted-foreground select-none"
                  aria-hidden
                >
                  {kindLabel}
                </span>
                {/* 우측 버튼 그리드 */}
                <div className="flex-1 space-y-1">
                  {Array.from(grouped.entries()).map(([groupHeader, items]) => (
                    <div key={groupHeader ?? "_flat"} className="flex items-start gap-1.5">
                      {groupHeader && (
                        <span className="shrink-0 w-[52px] pt-1 text-[10px] font-semibold font-kr text-muted-foreground/70 select-none">
                          {groupHeader}
                        </span>
                      )}
                      <div className="flex-1 grid grid-cols-2 sm:grid-cols-3 gap-1">
                        {items.map((b) => {
                          const sel = etc.kind === kind && etc.role === b.value;
                          const ok = sel && done;
                          const ng = sel && etcRoleStatus === "wrong";
                          return (
                            <button
                              key={`${kind}-${b.value}`}
                              type="button"
                              onClick={() => handlePick(kind, b.value)}
                              disabled={false}
                              className={cn(
                                "px-2 py-1 rounded-md text-[11px] font-bold font-kr transition-all disabled:opacity-30 text-left",
                                ok && "bg-primary/15 text-primary",
                                ng && "bg-destructive/10 text-destructive animate-pulse",
                                !sel && "bg-secondary/60 text-foreground hover:bg-primary/10",
                              )}
                            >
                              {b.display}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      {done && <CompletionBlock label={etc.role ?? etc.kind ?? "완료"} />}
    </>
  );
};

// ============================================================
// 공통 Row 컴포넌트
// ============================================================
// 절 깊이 토글 — 접SV form일 때만 노출. 깊이별 색상 자동 배정.
// ============================================================
const CLAUSE_DEPTH_CLASSES: Record<ClauseDepth, string> = {
  1: "bg-element-s-bg text-element-s border-element-s/40",
  2: "bg-element-o-bg text-element-o border-element-o/40",
  3: "bg-element-c-bg text-element-c border-element-c/40",
};

const ClauseDepthRow = ({
  value,
  onChange,
}: {
  value: ClauseDepth;
  onChange: (d: ClauseDepth) => void;
}) => (
  <div className="space-y-1">
    <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground font-kr">
      절 깊이 (중첩 단계)
    </p>
    <div className="flex gap-1">
      {([1, 2, 3] as ClauseDepth[]).map((d) => {
        const sel = value === d;
        return (
          <button
            key={d}
            type="button"
            onClick={() => onChange(d)}
            className={cn(
              "px-2.5 py-1 rounded-md text-[11px] font-bold font-kr border transition-all",
              sel
                ? CLAUSE_DEPTH_CLASSES[d]
                : "bg-card text-muted-foreground border-border hover:border-primary/40",
            )}
            title={d === 1 ? "종속절" : d === 2 ? "절 안의 절" : "3중 중첩"}
          >
            깊이 {d}
          </button>
        );
      })}
    </div>
  </div>
);

// ============================================================
interface FormItem {
  key: string;
  circle?: string;
  label: string;
}

const FormRow = ({
  label,
  status: rawStatus,
  items,
  selected,
  locked,
  onSelect,
}: {
  label: string;
  status: StepStatus;
  items: FormItem[];
  selected: string | null;
  locked: boolean;
  onSelect: (k: string) => void;
}) => {
  const mask = useMaskStatus();
  const status = mask(rawStatus);
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground font-kr">
          {label}
        </p>
        <StatusPill status={status} />
      </div>
      <div className="flex flex-wrap gap-1.5">
        {items.map(({ key, circle, label: l }) => {
          const sel = selected === key;
          const ok = sel && status === "correct";
          const ng = sel && status === "wrong";
          return (
            <button
              key={key}
              type="button"
              onClick={() => onSelect(key)}
              disabled={locked && !sel}
              className={cn(
                "inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold font-kr transition-all border disabled:opacity-30",
                ok && "bg-primary/15 text-primary border-primary/40",
                ng && "bg-destructive/10 text-destructive border-destructive animate-pulse",
                !sel && "bg-secondary text-foreground border-transparent hover:bg-secondary/70",
              )}
            >
              {circle && <span className="font-mono text-[12px] leading-none">{circle}</span>}
              <span>{l}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

const ElementRow = ({
  items,
  selected,
  status: rawStatus,
  unlocked,
  formCorrect,
  skipMessage,
  elementCorrect,
  onSelect,
}: {
  items: { key: string; label: string; colorClass: string }[];
  selected: string | null;
  status: StepStatus;
  unlocked: boolean;
  formCorrect: boolean;
  skipMessage?: string;
  elementCorrect: boolean;
  onSelect: (k: string) => void;
}) => {
  const mask = useMaskStatus();
  const status = mask(rawStatus);
  return (
  <div className="space-y-1.5">
    <div className="flex items-center justify-between">
      <p
        className={cn(
          "text-[10px] font-bold uppercase tracking-widest flex items-center gap-1 font-kr",
          unlocked ? "text-muted-foreground" : "text-muted-foreground/40",
        )}
      >
        {!unlocked && <Lock className="size-2.5" />}
        Layer 03a · 문장성분
      </p>
      <StatusPill status={status} />
    </div>
    {!formCorrect ? (
      <p className="text-[11px] text-muted-foreground/60 italic font-kr px-1">
        형태 정답 후 열립니다.
      </p>
    ) : skipMessage ? (
      <p className="text-[11px] text-muted-foreground/70 italic font-kr px-1">
        {skipMessage}
      </p>
    ) : (
      <div className="flex flex-wrap gap-1.5">
        {items.map(({ key, label, colorClass }) => {
          const sel = selected === key;
          const ok = sel && status === "correct";
          const ng = sel && status === "wrong";
          return (
            <button
              key={key}
              type="button"
              onClick={() => onSelect(key)}
              disabled={false}
              className={cn(
                "inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-all disabled:opacity-30",
                ok && colorClass,
                ng && "border-destructive bg-destructive/10 text-destructive animate-pulse",
                !sel && "border-border bg-card text-foreground hover:border-primary/40",
              )}
            >
              <span className="font-mono">{key}</span>
              <span className="font-kr">{label}</span>
            </button>
          );
        })}
      </div>
    )}
  </div>
  );
};

const RoleRow = ({
  unlocked,
  status: rawStatus,
  options,
  selected,
  onSelect,
}: {
  unlocked: boolean;
  status: StepStatus;
  options: RoleOption[];
  selected: string | null;
  onSelect: (r: string) => void;
}) => {
  const mask = useMaskStatus();
  const status = mask(rawStatus);
  const renderButton = (value: string, displayLabel: string) => {
    const sel = selected === value;
    const ok = sel && status === "correct";
    const ng = sel && status === "wrong";
    return (
      <button
        key={value}
        type="button"
        onClick={() => onSelect(value)}
        disabled={false}
        className={cn(
          "px-2 py-1 rounded-md text-[11px] font-bold font-kr transition-all disabled:opacity-30 text-left",
          ok && "bg-primary/15 text-primary",
          ng && "bg-destructive/10 text-destructive animate-pulse",
          !sel && "bg-secondary/60 text-foreground hover:bg-primary/10",
        )}
      >
        {displayLabel}
      </button>
    );
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <p
          className={cn(
            "text-[10px] font-bold uppercase tracking-widest flex items-center gap-1 font-kr",
            unlocked ? "text-muted-foreground" : "text-muted-foreground/40",
          )}
        >
          {!unlocked && <Lock className="size-2.5" />}
          Layer 03b · 세부역할
        </p>
        <StatusPill status={status} />
      </div>
      {!unlocked ? (
        <p className="text-[11px] text-muted-foreground/60 italic font-kr px-1">
          이전 단계 정답 후 열립니다.
        </p>
      ) : (
        <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1 animate-in fade-in duration-200">
          {/* Flat (ungrouped) values — slash로 구분된 문자열은 개별 버튼으로 분리 */}
          {(() => {
            const flat = options.filter((o): o is string => typeof o === "string");
            if (flat.length === 0) return null;
            // 각 flat 문자열을 '/'로 split → 개별 버튼
            const buttons: { value: string; label: string }[] = [];
            flat.forEach((s) => {
              const parts = s.split("/").map((p) => p.trim()).filter(Boolean);
              if (parts.length <= 1) {
                buttons.push({ value: s, label: s });
              } else {
                parts.forEach((p) => buttons.push({ value: p, label: p }));
              }
            });
            return (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {buttons.map((b) => renderButton(b.value, b.label))}
              </div>
            );
          })()}

          {/* Grouped sections: non-clickable header + grid of items */}
          {options
            .filter(
              (o): o is { header: string; items: string[] } => typeof o !== "string",
            )
            .map((group) => (
              <div
                key={group.header}
                className="flex items-start gap-2 py-0.5"
              >
                <span
                  className="shrink-0 min-w-[44px] pt-1 text-[11px] font-bold font-kr text-muted-foreground select-none"
                  aria-hidden
                >
                  {group.header}
                </span>
                <div className="flex-1 grid grid-cols-2 sm:grid-cols-3 gap-1">
                  {group.items.flatMap((item) => {
                    // 그룹 아이템도 '/' 분리 지원
                    const parts = item.split("/").map((p) => p.trim()).filter(Boolean);
                    const list = parts.length <= 1 ? [item] : parts;
                    return list.map((p) => {
                      const value = `${group.header} ${p}`;
                      return renderButton(value, p);
                    });
                  })}
                </div>
              </div>
            ))}
        </div>
      )}
    </div>
  );
};

const CompletionBlock = ({ label }: { label: string }) => (
  <div className="rounded-xl bg-element-o-bg border border-element-o/30 p-2.5 text-center">
    <p className="text-[10px] font-bold text-element-o uppercase tracking-widest mb-0.5">
      Analysis Complete
    </p>
    <p className="text-xs font-bold text-foreground font-kr">{label}</p>
  </div>
);

// ============================================================
// 동사 패널
// ============================================================
interface VerbPanelProps {
  verb: VerbProgress;
  onVerbTogglePattern?: (pattern: VerbPattern) => void;
  onVerbToggleNumber: (n: VerbNumber) => void;
  onVerbToggleTense: (t: VerbTense) => void;
  onVerbToggleAspect: (a: VerbAspect) => void;
  onVerbToggleVoice: () => void;
  onVerbToggleProVerb: () => void;
  onVerbConfirm: () => void;
  /** Compact rows under the grammar chart, with four clearly separated steps. */
  compact?: boolean;
}

const VERB_NUMBERS: VerbNumber[] = ["단수", "복수", "기타"];
const VERB_TENSES: VerbTense[] = ["현재", "과거", "미래"];
const VERB_ASPECTS: VerbAspect[] = ["진행", "완료"];

// VerbPanel 내부에서 정의되어 있던 Row/Chip 컴포넌트를 외부로 분리.
// (내부 정의 시 매 렌더마다 새 함수 reference로 인식되어 unmount/remount 가
//  반복되며 onClick 이벤트가 손실되는 문제가 있었음 — 결함 #2 원인.)
const VerbRow = ({
  label,
  step,
  compact,
  children,
}: {
  label: string;
  step?: number;
  compact?: boolean;
  children: React.ReactNode;
}) => (
  <div role="group" aria-label={label} className={cn("min-w-0 space-y-1 border-border", compact ? "p-1.5" : "p-2", step === 2 && "border-l", step === 3 && "border-t sm:border-t-0 sm:border-l", step === 4 && "border-l border-t sm:border-t-0")}>
    <span className="flex items-center gap-1.5 text-xs font-bold text-foreground font-kr">
      {step && <span aria-hidden="true" className="flex size-4 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[10px] text-primary">{step}</span>}
      {label}
    </span>
    <div className={cn("flex min-w-0 flex-wrap items-center gap-1", step === 4 && "[&_button]:px-1 sm:[&_button]:px-2")}>{children}</div>
  </div>
);

const VerbChip = ({
  selected,
  confirmed,
  compact,
  onClick,
  children,
}: {
  selected: boolean;
  confirmed: boolean;
  compact?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) => (
  <Button
    type="button"
    variant="outline"
    size="sm"
    aria-pressed={selected}
    onClick={onClick}
    className={cn(
      "rounded-md text-xs font-bold font-kr border transition-all",
      compact ? "h-7 px-2" : "h-8 px-3 min-w-[44px]",
      selected
        ? "bg-primary/15 text-primary border-primary/40 hover:bg-primary/20 hover:text-primary"
        : "bg-card text-foreground border-border hover:border-primary/40 active:bg-primary/10",
      confirmed && !selected && "opacity-80",
    )}
  >
    {children}
  </Button>
);

const VerbPanel = ({
  verb,
  onVerbTogglePattern,
  onVerbToggleNumber,
  onVerbToggleTense,
  onVerbToggleAspect,
  onVerbToggleVoice,
  onVerbToggleProVerb,
  onVerbConfirm,
  compact,
}: VerbPanelProps) => {
  const mask = useMaskStatus();
  const verbConfirmStatus = mask(verb.confirmStatus);
  const confirmed = verbConfirmStatus === "correct";
  const wrong = verbConfirmStatus === "wrong";

  return (
    <>
      {!compact && <div className="flex items-center justify-between">
        <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground font-kr">
          동사 분석 · 다중 선택
        </p>
        <StatusPill status={verbConfirmStatus} />
      </div>}

      <div className="grid grid-cols-2 sm:grid-cols-[1fr_1.7fr_0.65fr_1.45fr] border-y border-border">
        <VerbRow compact={compact} step={1} label="수">
          {VERB_NUMBERS.map((n) => (
            <VerbChip compact={compact}
              key={n}
              selected={verb.number === n}
              confirmed={confirmed}
              onClick={() => onVerbToggleNumber(n)}
            >
              {n}
            </VerbChip>
          ))}
        </VerbRow>
        <VerbRow compact={compact} step={2} label="시제">
          {VERB_TENSES.map((t) => (
            <VerbChip compact={compact}
              key={t}
              selected={verb.tense === t}
              confirmed={confirmed}
              onClick={() => onVerbToggleTense(t)}
            >
              {t}
            </VerbChip>
          ))}
          <span aria-hidden="true" className="mx-0.5 h-4 border-l border-border" />
          {VERB_ASPECTS.map((a) => (
            <VerbChip compact={compact}
              key={a}
              selected={verb.aspect.includes(a)}
              confirmed={confirmed}
              onClick={() => onVerbToggleAspect(a)}
            >
              {a}
            </VerbChip>
          ))}
        </VerbRow>
        <VerbRow compact={compact} step={3} label="태">
          <VerbChip compact={compact} selected={verb.voice} confirmed={confirmed} onClick={onVerbToggleVoice}>
            수동
          </VerbChip>
        </VerbRow>
        <VerbRow compact={compact} step={4} label="형식">
          {VERB_PATTERNS.map(pattern => (
            <VerbChip key={pattern} compact={compact} selected={verb.pattern === pattern} confirmed={confirmed}
              onClick={() => onVerbTogglePattern?.(pattern)}>{pattern}</VerbChip>
          ))}
        </VerbRow>
      </div>

      {wrong && (
        <p className="text-[10px] text-destructive font-bold font-kr text-center animate-pulse">
          선택을 다시 확인해 주세요.
        </p>
      )}

      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
        <div role="group" aria-label="기타" className="flex items-center gap-1.5">
          <span className="text-xs font-bold text-muted-foreground font-kr">기타</span>
          <VerbChip compact={compact} selected={verb.proVerb} confirmed={confirmed} onClick={onVerbToggleProVerb}>
            대동사
          </VerbChip>
        </div>
      <Button
        type="button"
        onClick={onVerbConfirm}
        className={cn(
          "rounded-lg text-[11px] font-bold font-kr transition-all border",
          "h-8 px-4",
          confirmed
            ? "bg-element-o-bg text-element-o border-element-o/40 hover:opacity-90"
            : "bg-primary text-primary-foreground border-primary hover:opacity-90",
        )}
      >
        {confirmed ? (compact ? "✓ 완료 (다시 확정)" : "✓ 동사 분석 완료 (다시 확정)") : "✱ 동사 확정"}
      </Button>
      </div>
    </>
  );
};
