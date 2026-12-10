import type { ReactNode } from 'react';
import * as PopoverPrimitive from '@radix-ui/react-popover';
import { X } from 'lucide-react';

/** Floats choices next to the clicked word or punctuation mark (the span is a virtual anchor, not a trigger). */
export function WordReferentPopover({ anchor, onClose, children, label = '지시어 선택' }: { anchor: HTMLElement | null; onClose: () => void; children: ReactNode; label?: string }) {
  if (!anchor) return null;
  return <PopoverPrimitive.Root open onOpenChange={open => { if (!open) onClose(); }}>
    <PopoverPrimitive.Anchor virtualRef={{ current: anchor }} />
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Content side="bottom" align="start" sideOffset={10} collisionPadding={12} onOpenAutoFocus={e => e.preventDefault()}
        aria-label={label} className="z-[55] w-[min(92vw,340px)] rounded-md border border-border bg-popover p-3 text-popover-foreground shadow-md outline-none">
        <PopoverPrimitive.Close aria-label={`${label} 닫기`} className="absolute right-2 top-2 rounded-sm p-1 text-muted-foreground hover:bg-muted"><X className="h-3.5 w-3.5" /></PopoverPrimitive.Close>
        <div className="pr-6">{children}</div>
      </PopoverPrimitive.Content>
    </PopoverPrimitive.Portal>
  </PopoverPrimitive.Root>;
}
