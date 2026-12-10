import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";
import { Check, Eye, EyeOff } from "lucide-react";
import { fetchTranslation, upsertTranslation } from "@/integrations/supabase/storage";
import { toast } from "@/hooks/use-toast";
import { stripKoreanFromEnglishSource } from "@/lib/sentenceSource";
import { UnknownWordActivity } from "@/components/learning/UnknownWordActivity";
import { PronounReferentInput } from "@/components/learning/PronounReferentInput";
import { describeAnswer, missingReferents, shouldBlockForWrongReferents, splitWords, type ReferentAnswer } from "@/lib/pronounReferents";
import { fetchReferents, fetchRequiredReferentIndices, precheckReferents, saveReferents } from "@/lib/pronounReferentStore";
import { supabase } from "@/integrations/supabase/client";

interface Props {
  sentenceId: string;
  englishSentence: string;
  onSubmitted: (submittedText: string) => void;
  /** 재학습(다시하기) 진입 시 true — 이전에 제출한 해석을 불러와 그대로 고쳐 쓸 수 있게 한다. */
  redoMode?: boolean;
}

/**
 * 한글 해석 단계.
 * 정책: 학생이 화면에 들어왔을 때 이전 제출한 한글이 자동으로 보이지 않는다.
 *  - 이전 제출이 있으면 "제출됨" 뱃지만 표시하고, [이전 제출 보기/숨기기] 버튼으로만 노출.
 *  - textarea 는 항상 빈 상태로 시작 → 학생이 새로 작성.
 */
export const TranslationStep = ({ sentenceId, englishSentence, onSubmitted, redoMode = false }: Props) => {
  const [text, setText] = useState("");
  const [previousText, setPreviousText] = useState<string | null>(null);
  const [showPrevious, setShowPrevious] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const safeEnglishSentence = stripKoreanFromEnglishSource(englishSentence);
  const [referents, setReferents] = useState<ReferentAnswer[]>([]);
  // 지시어는 분석 단계에서 고른다. 여기서는 빠진 항목이 있을 때(분석을 건너뛴 과제 등)만 입력칸을 연다.
  const [requiredRefs, setRequiredRefs] = useState<number[]>([]);
  const [needReferentInput, setNeedReferentInput] = useState(false);
  const missing = missingReferents(safeEnglishSentence, referents, requiredRefs);
  const [wrongRefs, setWrongRefs] = useState<number[]>([]);
  const [refRetries, setRefRetries] = useState(0);

  useEffect(() => {
    // 정책: 새 학습 진입 시 이전 제출 내용을 불러오지 않는다.
    // (예전 attempt 해석이 붙어 있거나 "제출됨"으로 보이는 문제 방지)
    // 예외: 재학습(다시하기)에서는 이전 해석을 불러와 고쳐 쓸 수 있게 한다.
    setText("");
    setShowPrevious(false);
    setPreviousText(null);
    setSubmitted(false);
    setReferents([]);
    setWrongRefs([]);
    setRefRetries(0);
    setRequiredRefs([]);
    setNeedReferentInput(false);
    let alive = true;
    // 분석 단계에서 고른 지시어를 불러온다. 빠진 것이 있거나 불러오지 못하면 여기서 입력하게 한다.
    supabase.auth.getUser().then(async ({ data }) => {
      const uid = data.user?.id;
      if (!uid) return;
      const required = await fetchRequiredReferentIndices(sentenceId);
      if (!alive) return;
      setRequiredRefs(required);
      try {
        const rows = await fetchReferents(uid, sentenceId);
        if (!alive) return;
        setReferents((cur) => (cur.length ? cur : rows));
        if (missingReferents(stripKoreanFromEnglishSource(englishSentence), rows, required).length) setNeedReferentInput(true);
      } catch {
        if (alive) setNeedReferentInput(true);
      }
    });
    if (!redoMode) {
      setLoading(false);
      return () => { alive = false; };
    }
    // 이전 제출본 조회가 늦거나 실패해도 학생이 새 답안을 입력하는 작업은 막지 않는다.
    setLoading(false);
    fetchTranslation(sentenceId)
      .then((prev) => {
        if (!alive) return;
        const t = (prev ?? "").trim();
        if (t) {
          setPreviousText(t);
          // 조회 중 학생이 이미 입력했다면 그 내용을 덮어쓰지 않는다.
          setText((current) => current.trim() || t);
          setShowPrevious(false);
        }
      })
      .catch(() => {
        /* 이전 해석을 못 불러와도 빈 칸으로 작성 가능 */
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [sentenceId, redoMode]);


  const handleSubmit = async () => {
    if (!text.trim()) {
      toast({ title: "해석을 입력하세요", variant: "destructive" });
      return;
    }
    if (missing.length) {
      setNeedReferentInput(true);
      toast({ title: "대명사 지시어를 모두 처리하세요", description: missing.map((m) => m.word).join(", "), variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) throw new Error("로그인이 필요해요");
      const wrong = await precheckReferents(sentenceId, referents);
      if (shouldBlockForWrongReferents(wrong, refRetries)) {
        setWrongRefs(wrong);
        setNeedReferentInput(true);
        setRefRetries((n) => n + 1);
        const names = referents.filter((r) => wrong.includes(r.wordIndex)).map((r) => r.word).join(", ");
        toast({ title: "대명사 지시어를 다시 골라 보세요", description: `틀린 것 같은 대명사: ${names}`, variant: "destructive" });
        return;
      }
      setWrongRefs([]);
      await saveReferents(auth.user.id, sentenceId, referents);
      await upsertTranslation(sentenceId, text.trim());
      setPreviousText(text.trim());
      setSubmitted(true);
      toast({ title: "해석 저장 완료" });
      onSubmitted(text.trim());
    } catch (e) {
      toast({ title: "저장 실패", description: String(e), variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="p-4 space-y-3">
      <div className="space-y-1">
        <div className="text-xs text-muted-foreground">원문</div>
        <div className="text-base font-medium leading-relaxed">{safeEnglishSentence}</div>
      </div>
      <UnknownWordActivity key={sentenceId} sentenceId={sentenceId} englishSentence={safeEnglishSentence} />
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <label className="text-sm font-semibold">정독 기준 한글 해석</label>
          {previousText && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-6 px-2 text-[11px]"
              onClick={() => setShowPrevious((v) => !v)}
            >
              {showPrevious ? (
                <>
                  <EyeOff className="w-3 h-3 mr-1" /> 이전 제출 숨기기
                </>
              ) : (
                <>
                  <Eye className="w-3 h-3 mr-1" /> 이전 제출 보기
                </>
              )}
            </Button>
          )}
        </div>
        {showPrevious && previousText && (
          <div className="text-xs p-2 rounded-md bg-muted/40 border border-border whitespace-pre-wrap">
            <span className="text-muted-foreground font-bold">이전 제출:</span> {previousText}
          </div>
        )}
        <Textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={
            submitted
              ? "새로 작성한 뒤 [다시 제출]을 누르세요. (이전에 쓴 내용은 위 버튼으로 볼 수 있어요)"
              : "문장의 의미를 한국어로 정확하게 적어주세요."
          }
          rows={3}
          aria-label="한글해석 입력"
        />
        {needReferentInput
          ? <PronounReferentInput english={safeEnglishSentence} answers={referents} onChange={setReferents} required={requiredRefs} />
          : referents.length > 0 && (
            <p className="text-xs text-muted-foreground">
              분석 단계에서 고른 지시어: {referents.map((r) => describeAnswer(r, splitWords(safeEnglishSentence))).join(" · ")}
            </p>
          )}
        {wrongRefs.length > 0 && (
          <p className="text-[11px] text-destructive text-right">
            다시 골라야 할 대명사: {referents.filter((r) => wrongRefs.includes(r.wordIndex)).map((r) => r.word).join(", ")}
          </p>
        )}
        {missing.length > 0 && text.trim() && (
          <p className="text-[11px] text-destructive text-right">
            남은 대명사: {missing.map((m) => m.word).join(", ")}
          </p>
        )}
        {submitted && !text.trim() && !loading && (
          <p className="text-[11px] text-amber-700 dark:text-amber-300 text-right">
            칸에 해석을 입력해야 [다시 제출] 버튼이 켜집니다.
          </p>
        )}
        <div className="flex items-center gap-2 justify-end flex-wrap">
          {submitted && (
            <span className="inline-flex items-center gap-1 text-sm text-emerald-600 dark:text-emerald-400">
              <Check className="w-4 h-4" /> 제출됨
            </span>
          )}
          {previousText && !text.trim() && !loading && (
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={() => {
                setText(previousText);
                setShowPrevious(true);
              }}
            >
              이전 내용 불러오기
            </Button>
          )}
          <Button onClick={handleSubmit} disabled={saving || loading || !text.trim() || missing.length > 0}>
            {submitted ? "다시 제출" : "해석 제출"}
          </Button>
        </div>
      </div>
    </Card>
  );
};
