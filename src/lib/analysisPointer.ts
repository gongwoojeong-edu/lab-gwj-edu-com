/** Pointer capture keeps events on the starting word; resolve the word under the finger instead. */
export function analysisWordAtPoint(container: HTMLElement | null, x: number, y: number): number | null {
  if (!container) return null;
  const target = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-analysis-word-index]");
  if (!target || !container.contains(target)) return null;
  const value = target.dataset.analysisWordIndex;
  if (!value || !/^\d+$/.test(value)) return null;
  return Number(value);
}