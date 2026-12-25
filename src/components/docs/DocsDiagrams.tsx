import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { parseFlow, wrapText } from '../../lib/flowchart';

const ROW_GAP = 46;
const LINE = 19;

/** Draws the flowchart text of a section. Choosing a box shows its note and lights up its links. */
export default function DocsDiagram({ source, title, still = false }: { source: string; title: string; still?: boolean }) {
  const { tr } = useLanguage();
  const flow = useMemo(() => parseFlow(source), [source]);
  const [picked, setPicked] = useState<string | null>(null);
  const [room, setRoom] = useState(still ? 460 : 0);
  const box = useRef<HTMLDivElement>(null);
  const tip = useId().replace(/\W/g, '');

  useEffect(() => {
    if (still || !box.current) return;
    const seen = new ResizeObserver(([e]) => setRoom(e.contentRect.width));
    seen.observe(box.current);
    return () => seen.disconnect();
  }, [still]);

  const noted = flow.nodes.filter((n) => n.note);
  const chosen = flow.nodes.find((n) => n.id === picked) ?? noted[0];

  const unit = Math.min(196, room / Math.max(1, flow.span));
  const width = unit * flow.span;
  const boxW = unit;
  const rowH = Array.from({ length: flow.layers }, (_, l) => {
    const lines = flow.nodes.filter((n) => n.layer === l).map((n) => wrapText(n.text, Math.max(7, Math.floor((boxW - 22) / 7.2))).length);
    return Math.max(48, Math.max(1, ...lines) * LINE + 22);
  });
  const rowY = rowH.map((_, l) => rowH.slice(0, l).reduce((a, b) => a + b + ROW_GAP, 0));
  const height = flow.layers ? rowY[flow.layers - 1] + rowH[flow.layers - 1] : 0;

  const links = flow.edges.map((e, i) => {
    const a = flow.nodes.find((n) => n.id === e.from)!, b = flow.nodes.find((n) => n.id === e.to)!;
    const back = b.layer <= a.layer;
    const [ax, bx] = [a.x * unit, b.x * unit];
    const y0 = rowY[a.layer] + rowH[a.layer], y1 = rowY[b.layer];
    let d: string;
    if (back) {
      const x = Math.max(ax, bx) + boxW / 2;
      const side = Math.min(width, x + 14);
      d = `M${ax + boxW / 2 - 12},${rowY[a.layer] + rowH[a.layer]} C${side},${rowY[a.layer] + rowH[a.layer] + 30} ${side},${y1 - 30} ${bx + boxW / 2 - 12},${y1 - 6}`;
    } else {
      // Leave and arrive a little to one side when several links share a box.
      const out = flow.edges.filter((x) => x.from === e.from), into = flow.edges.filter((x) => x.to === e.to);
      const spread = (list: typeof out) => (list.length > 1 ? (list.indexOf(e) - (list.length - 1) / 2) * Math.min(22, (boxW - 24) / list.length) : 0);
      const stops: [number, number][] = [[ax + spread(out), y0]];
      for (const v of e.via) stops.push([v.x * unit, rowY[v.layer]], [v.x * unit, rowY[v.layer] + rowH[v.layer]]);
      stops.push([bx + spread(into), y1 - 7]);
      d = `M${stops[0]}`;
      for (let s = 1; s < stops.length; s++) {
        const [px, py] = stops[s - 1], [x, y] = stops[s];
        d += px === x ? ` L${x},${y}` : ` C${px},${(py + y) / 2} ${x},${(py + y) / 2} ${x},${y}`;
      }
    }
    const lit = chosen && (e.from === chosen.id || e.to === chosen.id);
    return { key: i, d, e, lit: Boolean(lit) && !still, tx: (ax + (e.via[0]?.x ?? b.x) * unit) / 2, ty: y0 + ROW_GAP / 2 - 3 };
  });

  if (!flow.nodes.length) return null;
  return (
    <figure className="my-7" aria-label={tr(`Diagram: ${title}`, `চিত্র: ${title}`)}>
      <div className={`rounded-xl grid gap-x-10 gap-y-6 border border-line bg-surface p-4 sm:p-6 ${noted.length && !still ? 'lg:grid-cols-[minmax(0,1fr)_15rem]' : ''}`}>
        <div ref={box} className="min-w-0">
          {room > 0 && (
            <div className="relative mx-auto" style={{ width, height }}>
              <svg width={width} height={height} className="absolute inset-0 overflow-visible" aria-hidden="true">
                <defs>
                  <marker id={`${tip}a`} viewBox="0 0 8 8" refX="4" refY="4" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto"><path d="M0,0L8,4L0,8z" className="fill-ink-3" /></marker>
                  <marker id={`${tip}b`} viewBox="0 0 8 8" refX="4" refY="4" markerWidth="9" markerHeight="9" markerUnits="userSpaceOnUse" orient="auto"><path d="M0,0L8,4L0,8z" className="fill-leaf" /></marker>
                </defs>
                {[...links].sort((a, b) => Number(a.lit) - Number(b.lit)).map((l) => (
                  <g key={l.key} fill="none">
                    <path d={l.d} className={l.lit ? 'stroke-leaf' : 'stroke-ink-3/60'} strokeWidth={l.lit ? 1.75 : 1.25} strokeDasharray={l.e.dotted ? '4 4' : undefined} markerEnd={`url(#${tip}${l.lit ? 'b' : 'a'})`} />
                    {l.lit && <path d={l.d} className="flow stroke-leaf" strokeWidth={3} strokeLinecap="round" />}
                  </g>
                ))}
              </svg>
              {links.filter((l) => l.e.text).map((l) => (
                <span key={l.key} className={`absolute w-max max-w-40 -translate-x-1/2 -translate-y-1/2 bg-surface px-1 text-center text-xs leading-tight ${l.lit ? 'font-semibold text-leaf' : 'text-ink-3'}`} style={{ left: l.tx, top: l.ty }}>{l.e.text}</span>
              ))}
              {flow.nodes.map((n) => {
                const on = !still && chosen?.id === n.id;
                const look = `absolute flex items-center justify-center px-2.5 text-center text-sm leading-[19px] transition-colors ${on ? 'border-2 border-leaf bg-leaf-soft font-semibold text-ink' : `border ${n.kind === 'choice' ? 'border-dashed border-grain bg-grain-soft' : 'border-ink-3/50 bg-canvas'} text-ink`}`;
                const place = { left: n.x * unit - boxW / 2, top: rowY[n.layer], width: boxW, height: rowH[n.layer] };
                return still || !flow.edges.length
                  ? <span key={n.id} className={look} style={place}>{n.text}</span>
                  : <button key={n.id} type="button" onClick={() => setPicked(n.id)} aria-pressed={on} className={`${look} hover:border-leaf`} style={place}>{n.text}</button>;
              })}
            </div>
          )}
        </div>
        {!still && noted.length > 0 && chosen && (
          <figcaption aria-live="polite" className="border-t border-line pt-4 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
            <p className="display text-lg">{chosen.text}</p>
            <p className="mt-2 text-[0.9375rem] leading-relaxed text-ink-2">{chosen.note ?? tr('Nothing more is written about this step.', 'এই ধাপ নিয়ে আর কিছু লেখা নেই।')}</p>
          </figcaption>
        )}
      </div>
      <ul className="sr-only">
        {flow.edges.map((e, i) => (
          <li key={i}>{`${flow.nodes.find((n) => n.id === e.from)!.text} → ${flow.nodes.find((n) => n.id === e.to)!.text}${e.text ? ` (${e.text})` : ''}`}</li>
        ))}
      </ul>
    </figure>
  );
}
