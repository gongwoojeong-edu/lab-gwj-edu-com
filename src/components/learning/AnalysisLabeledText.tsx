import { useMemo, type ClipboardEvent } from "react";
import type { SentenceToken } from "@/data/sentences";
import { buildTokensFromEnglish, stripKoreanFromEnglishSource, tokensMatchEnglish } from "@/lib/sentenceSource";
import { buildTranslationAnalysisLabels, type TranslationAnalysisAnswers } from "@/lib/translationAnalysis";
import { cn } from "@/lib/utils";

interface Props {
  english: string;
  tokens?: SentenceToken[] | null;
  answers?: TranslationAnalysisAnswers;
  className?: string;
  labelClassName?: string;
}

/** 승인 화면 원문 위에 뼈대 성분과 나머지 분석의 어법테이블 번호를 표시한다. */
export const AnalysisLabeledText = ({ english, tokens, answers, className, labelClassName }: Props) => {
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

  const copyOriginal = (event: ClipboardEvent<HTMLDivElement>) => {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || selection.rangeCount !== 1) return;
    const range = selection.getRangeAt(0);
    if (!event.currentTarget.contains(range.startContainer) || !event.currentTarget.contains(range.endContainer)) return;
    const fragment = range.cloneContents();
    fragment.querySelectorAll("[data-analysis-labels]").forEach((node) => node.remove());
    const text = fragment.textContent?.replace(/\s+/g, " ").trim();
    if (!text) return;
    event.clipboardData.setData("text/plain", text);
    event.preventDefault();
  };

  return (
    <div role="group" onCopy={copyOriginal} className={cn("flex flex-wrap gap-x-1.5 gap-y-1 font-medium leading-relaxed", className)} aria-label="원문 및 학생 분석">
      {words.map((word, index) => {
        const wordLabels = labels[index] ?? [];
        return (
          <span
            key={`${index}-${word}`}
            className="inline-flex flex-col items-center"
            title={wordLabels.length ? `학생 분석: ${wordLabels.join(", ")}` : undefined}
          >
            <span aria-hidden="true" data-analysis-labels className={cn("select-none flex h-3 items-center gap-0.5 text-[9px] font-bold leading-3 text-primary/70", labelClassName)}>
              {wordLabels.map((label) => <span key={label} data-testid="student-analysis-label">{label}</span>)}
            </span>
            <span>{word}{index < words.length - 1 ? " " : ""}</span>
          </span>
        );
      })}
    </div>
  );
};
