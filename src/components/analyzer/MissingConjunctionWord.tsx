/** An opaque cue on the text itself stays visible over an enclosing analysis range. */
export const MissingConjunctionWord = ({ word }: { word: string }) => (
  <span
    data-testid="missing-conjunction-word"
    title="접속사 분석이 빠졌어요. 이 단어를 눌러 접속사를 골라 주세요."
    className="relative z-10 inline-flex items-center gap-0.5 rounded-sm bg-background px-0.5 font-bold text-destructive ring-2 ring-destructive underline decoration-2 underline-offset-2"
  >
    {word}<span aria-label="접속사 분석 빠짐" className="text-[10px] no-underline">!</span>
  </span>
);