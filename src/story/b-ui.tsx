/* Small parts shared by the second half of the story. */
import type { InputHTMLAttributes, ReactNode } from 'react';

/** Native range input drawn as an instrument: a ruled track and a grain-coloured bead. */
export function Slide({ className = '', ...p }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      type="range"
      {...p}
      className={`h-11 w-full cursor-grab touch-pan-y appearance-none bg-transparent active:cursor-grabbing
        [&::-webkit-slider-runnable-track]:h-0.5 [&::-webkit-slider-runnable-track]:bg-ink/35
        [&::-webkit-slider-thumb]:-mt-[11px] [&::-webkit-slider-thumb]:size-6 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-ink [&::-webkit-slider-thumb]:bg-mustard
        [&::-moz-range-track]:h-0.5 [&::-moz-range-track]:bg-ink/35
        [&::-moz-range-thumb]:size-5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-ink [&::-moz-range-thumb]:bg-mustard ${className}`}
    />
  );
}

/** Chapter opening: the statement on the left, one short paragraph on the right. */
export function Opening({ children, lead }: { children: ReactNode; lead: ReactNode }) {
  return (
    <div className="grid gap-x-12 gap-y-6 lg:grid-cols-[1.7fr_1fr] lg:items-end">
      <h2 className="display text-balance text-[clamp(2.7rem,7vw,6.4rem)]">{children}</h2>
      <p className="max-w-md text-pretty text-[1.05rem] leading-relaxed text-ink-2">{lead}</p>
    </div>
  );
}

export const TOMATO_BODY = 'M12 6.1C10.2 4.6 3 4.9 3 12.2 3 17.7 7 21 12 21s9-3.3 9-8.8c0-7.3-7.2-7.6-9-6.1Z';
export const TOMATO_CALYX = 'M12 8.9 9.3 10.6l.4-2.7-3.2-.5 3-1.4-.9-2.2 2.6 1 .5-2.6h.7l.5 2.6 2.5-1-.8 2.2 3 1.4-3.3.5.5 2.7Z';
