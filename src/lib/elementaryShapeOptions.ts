export type ElementaryShape = 'S' | 'V' | 'O' | 'C' | 'M';
export type ShapeOptionKey = 'person' | 'ending' | 'article' | 'complement';
export type ShapeOptions = Partial<Record<ShapeOptionKey, string>>;

export const SHAPE_OPTION_GROUPS: Record<ElementaryShape, { key: ShapeOptionKey; label: string; values: readonly string[] }[]> = {
  S: [{ key: 'person', label: '네모 왼쪽 위', values: ['1', '2', '3'] }, { key: 'ending', label: '네모 오른쪽 위', values: ['s', 'x'] }],
  V: [{ key: 'ending', label: '동그라미 오른쪽 위', values: ['s', 'x'] }],
  O: [{ key: 'article', label: '세모 왼쪽 위', values: ['a', 'an', 'the', 'x'] }, { key: 'ending', label: '세모 오른쪽 위', values: ['s', 'x'] }],
  C: [{ key: 'complement', label: '역삼각형', values: ['=', '💙'] }],
  M: [],
};

export function readShapeOptions(raw: unknown): ShapeOptions {
  if (!raw || typeof raw !== 'object') return {};
  const options: ShapeOptions = {};
  for (const key of ['person', 'ending', 'article', 'complement'] as const) {
    const value = (raw as Record<string, unknown>)[key];
    if (typeof value === 'string') options[key] = value;
  }
  return options;
}

export function shapeOptionsComplete(shape: ElementaryShape | undefined, options: ShapeOptions = {}): boolean {
  return !shape || SHAPE_OPTION_GROUPS[shape].every(group => group.values.includes(options[group.key] ?? ''));
}

export function elementaryOptionsRequired(level: string): boolean {
  return level === 'L01';
}