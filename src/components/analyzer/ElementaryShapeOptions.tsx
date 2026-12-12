import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { SHAPE_OPTION_GROUPS, type ElementaryShape, type ShapeOptions, type ShapeOptionKey } from '@/lib/elementaryShapeOptions';

export function ElementaryShapeOptions({ shape, options, onChange }: {
  shape: ElementaryShape;
  options: ShapeOptions;
  onChange: (key: ShapeOptionKey, value: string) => void;
}) {
  const groups = SHAPE_OPTION_GROUPS[shape];
  if (!groups.length) return null;
  return <div className="flex flex-wrap gap-x-5 gap-y-2 border-t border-border pt-2" aria-label="도형 필수 선택">
    {groups.map(group => <div key={group.key} role="group" aria-label={group.label} className="space-y-1">
      <span className="text-xs font-semibold text-foreground">{group.label} <span className="text-destructive">*</span></span>
      <div className="flex flex-wrap gap-1">
        {group.values.map(value => <Button key={value} type="button" variant={options[group.key] === value ? 'default' : 'outline'}
          className="h-8 min-w-8 px-2 text-sm" aria-pressed={options[group.key] === value} aria-label={`${group.label} ${value}`}
          onClick={() => onChange(group.key, value)}>{value}</Button>)}
      </div>
    </div>)}
  </div>;
}

export function ElementaryShapeWord({ shape, options = {}, children, first = true, last = true }: {
  shape: ElementaryShape; options?: ShapeOptions; children: ReactNode; first?: boolean; last?: boolean;
}) {
  const left = shape === 'S' ? options.person : shape === 'O' ? options.article : undefined;
  const right = shape === 'C' ? options.complement : shape === 'M' ? undefined : options.ending;
  return <span className={cn('relative inline-flex min-w-12 justify-center mx-0.5 mt-4 text-foreground', shape === 'O' ? 'min-h-14 items-end px-7 pt-7 pb-1' : shape === 'C' ? 'min-h-14 items-start px-7 pt-1 pb-7' : 'items-center px-3 py-2')} aria-label={`${shape} ${[left, right].filter(Boolean).join(' ')}`}>
    <svg aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full text-primary" viewBox="0 0 100 44" preserveAspectRatio="none" fill="none" stroke="currentColor" strokeWidth="1.5">
      {shape === 'S' && <rect x="1" y="1" width="98" height="42" />}
      {shape === 'V' && <ellipse cx="50" cy="22" rx="49" ry="21" />}
      {shape === 'O' && <polygon points="50,1 99,43 1,43" />}
      {shape === 'C' && <polygon points="1,1 99,1 50,43" />}
      {shape === 'M' && <path d="M8 1 Q1 22 8 43 M92 1 Q99 22 92 43" />}
    </svg>
    {first && left && <span className="absolute -top-3 left-0 bg-card px-0.5 text-xs font-bold leading-none text-primary">{left}</span>}
    {last && right && <span className="absolute -top-3 right-0 bg-card px-0.5 text-xs font-bold leading-none text-primary">{right}</span>}
    {children}
  </span>;
}