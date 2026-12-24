import type { ReactNode } from 'react';

/** The top of a screen: its name, one line on what is in it, and its main buttons. */
export function Head({ title, lead, children }: { title: ReactNode; lead?: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0">
        <h1 className="display text-[2.35rem] sm:text-[2.9rem]">{title}</h1>
        {lead && <p className="mt-2 max-w-2xl text-pretty text-ink-2">{lead}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}
