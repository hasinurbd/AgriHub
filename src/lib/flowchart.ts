/* Reads the small flowchart language used in the docs and works out where each box goes.

     flowchart
       farm["Farmer posts a lot"] -->|650 kg| market["Marketplace"]
       market --> order{"Order"}
       %% farm: Shown under the drawing when the box is chosen.

   Quoted or bare text, [box], (box) and {decision} shapes, chains (a --> b --> c), dotted links (-.->). */

export interface FlowNode {
  id: string;
  text: string;
  kind: 'box' | 'choice';
  note?: string;
  /** Row, from the top. */
  layer: number;
  /** Centre of the box, in box widths from the left edge of the drawing. */
  x: number;
}

export interface FlowEdge {
  from: string;
  to: string;
  text: string;
  dotted: boolean;
  /** Where a link that passes other rows goes through them. */
  via: { layer: number; x: number }[];
}

export interface Flow {
  nodes: FlowNode[];
  edges: FlowEdge[];
  layers: number;
  /** Width of the drawing, in boxes. */
  span: number;
  /** Lines that could not be read, counted from 1. */
  bad: number[];
}

const NODE = /^([\p{L}\p{M}\p{N}_-]+?)(?=$|\s|[[({]|-->|-\.->|---)\s*(?:\[\(?"?([^"\]]*?)"?\)?\]|\(+"?([^")]*?)"?\)+|\{"?([^"}]*?)"?\})?\s*/u;
const LINK = /^(-->|-\.->|---)\s*(?:\|"?([^|"]*)"?\|)?\s*/;

const clean = (s: string) => s.replace(/<br\s*\/?>|\\n/gi, ' ').replace(/\s+/g, ' ').trim();

export function parseFlow(source: string): Flow {
  const nodes = new Map<string, FlowNode>();
  const edges: FlowEdge[] = [];
  const notes = new Map<string, string>();
  const bad: number[] = [];

  source.split('\n').forEach((raw, i) => {
    let line = raw.trim();
    const note = /^%%\s*([\p{L}\p{M}\p{N}_-]+)\s*:\s*(.+)$/u.exec(line);
    if (note) return void notes.set(note[1], note[2].trim());
    if (!line || line.startsWith('%%') || /^(flowchart|graph)\b/i.test(line)) return;

    const read = (): string | null => {
      const m = NODE.exec(line);
      if (!m) return null;
      line = line.slice(m[0].length);
      const text = m[2] ?? m[3] ?? m[4];
      const known = nodes.get(m[1]);
      if (!known) nodes.set(m[1], { id: m[1], text: clean(text ?? m[1]), kind: m[4] !== undefined ? 'choice' : 'box', layer: 0, x: 0 });
      else if (text !== undefined) Object.assign(known, { text: clean(text), kind: m[4] !== undefined ? 'choice' : 'box' });
      return m[1];
    };

    let from = read();
    if (!from) return void bad.push(i + 1);
    while (line) {
      const link = LINK.exec(line);
      if (!link) return void bad.push(i + 1);
      line = line.slice(link[0].length);
      const to = read();
      if (!to) return void bad.push(i + 1);
      edges.push({ from, to, text: clean(link[2] ?? ''), dotted: link[1] === '-.->', via: [] });
      from = to;
    }
  });

  const list = [...nodes.values()];
  for (const n of list) n.note = notes.get(n.id);

  // A link back to a box already on the path would push layers for ever, so it does not count for layering.
  const back = new Set<FlowEdge>();
  const state = new Map<string, 1 | 2>();
  const walk = (id: string) => {
    state.set(id, 1);
    for (const e of edges) {
      if (e.from !== id) continue;
      if (state.get(e.to) === 1) back.add(e);
      else if (!state.has(e.to)) walk(e.to);
    }
    state.set(id, 2);
  };
  for (const n of list) if (!state.has(n.id)) walk(n.id);
  const ahead = edges.filter((e) => !back.has(e));
  for (let pass = 0; pass < list.length; pass++) {
    let moved = false;
    for (const e of ahead) {
      const a = nodes.get(e.from)!, b = nodes.get(e.to)!;
      if (b.layer < a.layer + 1) { b.layer = a.layer + 1; moved = true; }
    }
    if (!moved) break;
  }

  // Each box sits under what leads to it, or beside its neighbour when that place is taken. Links that
  // cross a row take a narrow place in it, so they never run over a box.
  const layers = list.length ? Math.max(...list.map((n) => n.layer)) + 1 : 0;
  const GAP = 0.14, LANE = 0.2;
  let span = 0;
  for (let l = 0; l < layers; l++) {
    const row: { pull: number; lane: boolean; set: (x: number) => void }[] = list
      .filter((n) => n.layer === l)
      .map((n) => {
        const from = ahead.filter((e) => e.to === n.id).map((e) => e.via.at(-1)?.x ?? nodes.get(e.from)!.x);
        return { pull: from.length ? from.reduce((a, b) => a + b, 0) / from.length : 0.5, lane: false, set: (x) => { n.x = x; } };
      });
    for (const e of ahead) {
      const a = nodes.get(e.from)!;
      if (a.layer < l && nodes.get(e.to)!.layer > l) row.push({ pull: e.via.at(-1)?.x ?? a.x, lane: true, set: (x) => void e.via.push({ layer: l, x }) });
    }
    row.sort((a, b) => a.pull - b.pull);
    let edge = 0;
    for (const r of row) {
      const half = r.lane ? LANE / 2 : 0.5;
      const x = Math.max(r.pull, edge + half);
      r.set(x);
      edge = x + half + GAP;
    }
    span = Math.max(span, edge - GAP);
  }
  return { nodes: list, edges, layers, span, bad };
}

/** Splits text into lines of about `max` letters. */
export function wrapText(text: string, max: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    if (line && (line + ' ' + word).length > max) { lines.push(line); line = word; }
    else line = line ? `${line} ${word}` : word;
  }
  if (line) lines.push(line);
  return lines;
}
