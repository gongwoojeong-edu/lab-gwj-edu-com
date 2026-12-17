import { useMemo } from "react";
import type { SentenceToken } from "@/data/sentences";
import { buildTokensFromEnglish, stripKoreanFromEnglishSource, tokensMatchEnglish } from "@/lib/sentenceSource";
import { buildTranslationAnalysisLabels, type TranslationAnalysisAnswers } from "@/lib/translationAnalysis";
import { cn } from "@/lib/utils";

interface Props {
  english: string;
  tokens?: SentenceToken[] | null;
  answers?: TranslationAnalysisAnswers;
  className?: string;
}

/** 승인 화면 원문 위에 뼈대 성분과 나머지 분석의 어법테이블 번호를 표시한다. */
export const AnalysisLabeledText = ({ english, tokens, answers, className }: Props) => {
  const safeEnglish = useMemo(() => stripKoreanFromEnglishSource(english), [english]);
  const words = useMemo(() => safeEnglish.trim().split(/\s+/).filter(Boolean), [safeEnglish]);
  const resolvedTokens = useMemo(
    () => tokens && tokensMatchEnglish(tokens, safeEnglish) ? tokens : buildTokensFromEnglish(safeEnglish),
    [tokens, safeEnglish],
  );
  const labels = useMemo(
    () => buildTranslationAnalysisLabels(answers ?? {}, resolvedTokens, words, true),
    [answers, resolvedTokens, words],
  );

  return (
    <div role="group" className={cn("flex flex-wrap gap-x-1.5 gap-y-1 font-medium leading-relaxed", className)} aria-label="원문 및 학생 분석">
      {words.map((word, index) => {
        const wordLabels = labels[index] ?? [];
        return (
          <span
            key={`${index}-${word}`}
            className="inline-flex flex-col items-center"
            title={wordLabels.length ? `학생 분석: ${wordLabels.join(", ")}` : undefined}
          >
            <span aria-hidden="true" className="flex h-3 items-center gap-0.5 text-[9px] font-bold leading-3 text-primary/70">
              {wordLabels.map((label) => <span key={label} data-testid="student-analysis-label">{label}</span>)}
            </span>
            <span>{word}</span>
          </span>
        );
      })}
    </div>
  );
};
