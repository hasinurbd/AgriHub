import { describe, expect, it } from 'vitest';
import { parseFlow, wrapText } from './flowchart';

const ids = (f: ReturnType<typeof parseFlow>) => Object.fromEntries(f.nodes.map((n) => [n.id, n.layer]));

describe('parseFlow', () => {
  it('reads boxes, decisions, labels and dotted links', () => {
    const f = parseFlow('flowchart LR\n  a["First box"] -->|then| b{"Ready?"}\n  b -.-> c(Last)');
    expect(f.nodes.map((n) => [n.id, n.text, n.kind])).toEqual([['a', 'First box', 'box'], ['b', 'Ready?', 'choice'], ['c', 'Last', 'box']]);
    expect(f.edges).toEqual([
      { from: 'a', to: 'b', text: 'then', dotted: false, via: [] },
      { from: 'b', to: 'c', text: '', dotted: true, via: [] }
    ]);
    expect(f.bad).toEqual([]);
  });
  it('reads chains, bare names and ids holding a hyphen', () => {
    const f = parseFlow('cold-room --> truck-->shop');
    expect(ids(f)).toEqual({ 'cold-room': 0, truck: 1, shop: 2 });
  });
  it('puts a box after everything that leads to it', () => {
    expect(ids(parseFlow('a --> d\na --> b\nb --> c\nc --> d'))).toEqual({ a: 0, b: 1, c: 2, d: 3 });
  });
  it('survives a loop and a box that points at itself', () => {
    expect(ids(parseFlow('a --> b\nb --> c\nc --> a\nb --> b'))).toEqual({ a: 0, b: 1, c: 2 });
  });
  it('sets boxes of one row side by side, the first under its parent', () => {
    const f = parseFlow('a --> b\na --> c');
    const [a, b, c] = f.nodes.map((n) => n.x);
    expect(b).toBe(a);
    expect(c - b).toBeGreaterThan(1);
    expect(f.span).toBeCloseTo(c + 0.5);
  });
  it('leads a long link past the boxes between', () => {
    const f = parseFlow('a --> b\nb --> c\na --> c');
    const lane = f.edges[2].via;
    expect(lane.map((v) => v.layer)).toEqual([1]);
    expect(lane[0].x - f.nodes[1].x).toBeGreaterThan(0.5);
  });
  it('keeps notes and Bangla text', () => {
    const f = parseFlow('ক["কৃষক লট দেন"] --> খ["বাজার"]\n%% ক: ওজন ও দাম।');
    expect(f.nodes[0]).toMatchObject({ text: 'কৃষক লট দেন', note: 'ওজন ও দাম।' });
  });
  it('names the lines it cannot read and keeps the rest', () => {
    const f = parseFlow('flowchart\na --> b\n=> what\na -->');
    expect(f.bad).toEqual([3, 4]);
    expect(f.edges).toHaveLength(1);
  });
  it('is empty for empty text', () => {
    expect(parseFlow('')).toMatchObject({ nodes: [], layers: 0, span: 0 });
  });
});

it('wraps long labels', () => expect(wrapText('Records on this device', 12)).toEqual(['Records on', 'this device']));
