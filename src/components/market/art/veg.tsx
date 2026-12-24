import { Body, C, Cuts, Leaf, Round, Stem, crescent, cut, kernel, rng, type Skin } from './kit';

const FRESH: Skin = [C.leafL, C.leaf, C.lime];

function Calyx({ x, y, r, s = 1 }: { x: number; y: number; r: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <g key={i} transform={`rotate(${i * 60 + 8}) scale(1 ${i % 2 ? 0.9 : 1.05})`}>
          <path d="M0 0C14 -13 34 -12 56 6C36 4 18 12 0 0Z" fill={i % 2 ? C.leafD : C.leaf} stroke={C.ink} strokeWidth={2} strokeLinejoin="round" />
        </g>
      ))}
      <path d="M-6 2C-10 -16 -4 -32 8 -44L20 -38C10 -26 8 -14 10 2Z" fill={C.leaf} stroke={C.ink} strokeWidth={2} strokeLinejoin="round" />
    </g>
  );
}

export function Tomato() {
  const skin: Skin = [C.red, C.redD, C.redL];
  const r = rng(11);
  const seeds = (cx: number, cy: number, rx: number, ry: number, n: number) =>
    Array.from({ length: n }, () => {
      const a = r() * 6.28, k = Math.sqrt(r()) * 0.8;
      return kernel(cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k, 9, 4.2, r() * 3);
    }).join('');
  return (
    <>
      <Stem d="M300 -20Q296 20 330 60" w={9} />
      <Leaf x={300} y={6} len={170} w={36} rot={172} bend={-18} skin={FRESH} />
      <Round x={372} y={132} rx={116} ry={102} rot={8} skin={skin} lines={6} />
      <Calyx x={352} y={58} r={10} s={0.95} />
      <Round x={128} y={184} rx={150} ry={130} rot={-10} skin={skin} lines={7}>
        <Cuts d={[cut(108, 76, 60, 110, 40, 180, 2.4), cut(140, 76, 160, 120, 156, 176, 2.2), cut(168, 82, 220, 116, 236, 170, 2.4)]} o={0.55} />
      </Round>
      <Calyx x={124} y={82} r={-14} s={1.25} />
      {/* Cut half */}
      <Round x={336} y={272} rx={132} ry={110} rot={-6} skin={[C.red, C.redD, C.red]} lines={0} />
      <ellipse cx={334} cy={270} rx={116} ry={95} transform="rotate(-6 334 270)" fill={C.redL} stroke={C.redD} strokeWidth={1.6} />
      {[[268, 262, 34, 42, -16], [330, 218, 42, 26, 0], [398, 250, 32, 40, 22], [366, 322, 40, 26, -12], [296, 326, 36, 25, 20]].map(([x, y, rx, ry, a], i) => (
        <g key={i}>
          <ellipse cx={x} cy={y} rx={rx} ry={ry} transform={`rotate(${a} ${x} ${y})`} fill={C.red} stroke={C.redD} strokeWidth={2} />
          <path d={crescent(x, y, rx, ry, a, 0.9, 60, 6)} fill={C.redD} opacity={0.6} />
          <path d={seeds(x, y, rx, ry, 9)} fill={C.yellowL} stroke={C.ink} strokeWidth={1} />
        </g>
      ))}
      <Cuts d={[cut(334, 252, 330, 272, 336, 296, 4), cut(300, 236, 312, 256, 322, 264, 2), cut(368, 236, 356, 254, 346, 264, 2), cut(334, 312, 334, 300, 334, 290, 2)]} fill={C.cream} o={0.85} />
      <Cuts d={[crescent(334, 270, 116, 95, -6, 0.96, 66, 2.6)]} o={0.5} />
    </>
  );
}

export function Potato() {
  const one = (id: string, x: number, y: number, rot: number, s: number, d: string, eyes: [number, number, number][]) => (
    <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}>
      <Body id={`pot-${id}`} d={d} fill={C.tan}>
        <path d="M-130 40C-60 96 80 84 134 -34L160 120L-140 130Z" fill={C.soil} />
        <Cuts d={[cut(-96, 58, 20, 96, 112, 4, 3), cut(-76, 50, 22, 78, 102, -8, 2.5), cut(-56, 44, 24, 62, 92, -18, 2), cut(-34, 38, 26, 48, 82, -26, 1.6), cut(-10, 32, 30, 34, 72, -30, 1.2)]} />
        <Cuts d={[cut(-92, -14, -64, -58, -8, -66, 7), cut(-70, -14, -48, -44, -10, -50, 3)]} fill={C.tanL} o={1} />
        {eyes.map(([ex, ey, a], i) => <path key={i} d={cut(ex - 13, ey, ex, ey - 9, ex + 13, ey + a, 3) + cut(ex - 7, ey + 7, ex, ey + 2, ex + 8, ey + 7 + a, 1.6)} fill={C.soilD} />)}
        <path d={kernel(-30, -44, 5, 2, 0) + kernel(44, -50, 6, 2, 1) + kernel(-70, 10, 5, 2, 0.6) + kernel(0, 0, 5, 2, 0.4) + kernel(60, -10, 5, 2, 1.2)} fill={C.soilD} />
      </Body>
    </g>
  );
  const A = 'M-118 6C-122 -44 -70 -84 -6 -82C62 -80 122 -54 122 -2C122 50 72 82 6 80C-60 78 -114 58 -118 6Z';
  const B = 'M-104 -14C-96 -66 -36 -80 18 -72C78 -62 116 -36 108 14C100 62 44 78 -14 72C-70 66 -112 36 -104 -14Z';
  return (
    <>
      <path d="M0 330Q120 300 240 322T480 306V360H0Z" fill={C.soilD} />
      <Cuts d={[cut(0, 338, 100, 318, 210, 334, 2), cut(230, 344, 320, 326, 470, 330, 2)]} fill={C.soil} o={1} />
      {one('a', 350, 96, 14, 1.05, B, [[-40, -20, 4], [30, 10, -2]])}
      {one('b', 92, 122, -24, 1.16, A, [[-20, -36, 2], [36, 16, 3], [-60, 18, 0]])}
      {one('c', 232, 236, 8, 1.24, A, [[-50, -26, 2], [20, -38, 4], [56, 14, -3], [-14, 26, 2]])}
      {/* Cut half */}
      <Round x={412} y={272} rx={98} ry={80} rot={-14} skin={[C.tan, C.soil, C.tan]} lines={0} />
      <ellipse cx={409} cy={269} rx={88} ry={70} transform="rotate(-14 409 269)" fill={C.yellowL} stroke={C.soilD} strokeWidth={1.4} />
      <ellipse cx={409} cy={269} rx={72} ry={54} transform="rotate(-14 409 269)" fill={C.cream} />
      <Cuts d={[crescent(409, 269, 88, 70, -14, 0.92, 60, 2.6), crescent(409, 269, 88, 70, -14, 0.82, 44, 2)]} o={0.45} />
      <Cuts d={[cut(366, 276, 398, 258, 446, 252, 2), cut(380, 292, 410, 278, 440, 272, 1.6)]} fill={C.straw} o={1} />
      <path d={kernel(40, 262, 13, 6, 0.3) + kernel(64, 296, 9, 4, 0.9) + kernel(20, 292, 8, 4, 0) + kernel(302, 340, 12, 5, 0.2)} fill={C.soil} stroke={C.ink} strokeWidth={1.4} />
    </>
  );
}

export function Chilli() {
  const pod = (id: string, x: number, y: number, rot: number, s: number, skin: Skin) => (
    <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}>
      <path d="M-4 0C-30 -10 -52 -8 -74 -26L-68 -38C-46 -24 -26 -22 4 -14Z" fill={C.limeD} stroke={C.ink} strokeWidth={2} strokeLinejoin="round" />
      <Body id={`chi-${id}`} d="M0 -22C40 -34 110 -26 170 4C220 30 262 40 300 26C268 64 216 66 166 48C104 26 50 34 6 22C-10 14 -12 -14 0 -22Z" fill={skin[0]}>
        <path d="M0 14C60 24 120 14 180 44C230 62 270 52 300 26L300 90L0 80Z" fill={skin[1]} />
        <Cuts d={[cut(16, 16, 110, 12, 180, 44, 2.4), cut(60, 12, 140, 14, 220, 48, 2)]} />
        <Cuts d={[cut(26, -16, 100, -26, 168, 12, 4.2), cut(182, 20, 206, 32, 236, 38, 2.6)]} fill={skin[2]} o={1} />
      </Body>
      <path d="M-16 -13C-8 -24 6 -28 22 -26C17 -19 24 -12 30 -9C22 -4 23 4 27 10C18 13 16 20 14 26C-2 26 -14 18 -18 5C-21 0 -20 -8 -16 -13Z" fill={C.leafD} stroke={C.ink} strokeWidth={2} strokeLinejoin="round" />
    </g>
  );
  const a: Skin = [C.leaf, C.leafD, C.lime], b: Skin = [C.leafL, C.leaf, C.cream];
  return (
    <>
      {pod('a', 60, 34, 34, 1.24, a)}
      {pod('b', 404, 30, 124, 1.2, b)}
      {pod('c', 78, 118, 6, 1.36, a)}
      {pod('d', 30, 246, -24, 1.3, b)}
      {pod('e', 452, 318, 202, 1.22, [C.red, C.redD, C.redL])}
      {pod('f', 104, 306, -4, 1.26, a)}
    </>
  );
}

export function Spinach() {
  const blade = (x: number, y: number, rot: number, s: number, skin: Skin) => (
    <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}>
      <path d="M-7 150Q-4 70 -5 20L5 20Q6 80 8 150Z" fill={C.limeD} stroke={C.ink} strokeWidth={2} />
      <path d="M0 40C-26 52 -58 44 -60 16C-74 -2 -72 -40 -56 -62C-52 -100 -24 -128 0 -132C28 -126 52 -100 56 -62C74 -40 74 0 60 18C56 46 26 52 0 40Z" fill={skin[0]} />
      <path d="M0 40C-6 0 -4 -80 0 -132C28 -126 52 -100 56 -62C74 -40 74 0 60 18C56 46 26 52 0 40Z" fill={skin[1]} />
      <Cuts d={[14, -14, -44, -74].flatMap((v, i) => {
        const w = 52 - i * 8;
        return [cut(0, v, -w * 0.5, v - 8, -w, v - 34, 2.2), cut(0, v, w * 0.5, v - 8, w, v - 34, 2.2), cut(-w * 0.5, v - 11, -w * 0.75, v - 6, -w - 4, v - 8, 1.2), cut(w * 0.5, v - 11, w * 0.75, v - 6, w + 4, v - 8, 1.2)];
      })} o={0.7} />
      <Cuts d={[cut(0, 60, -3, -40, 0, -122, 4)]} fill={skin[2]} o={1} />
      <Cuts d={[cut(-52, -20, -50, -66, -26, -98, 4)]} fill={skin[2]} o={0.7} />
      <path d="M0 40C-26 52 -58 44 -60 16C-74 -2 -72 -40 -56 -62C-52 -100 -24 -128 0 -132C28 -126 52 -100 56 -62C74 -40 74 0 60 18C56 46 26 52 0 40Z" fill="none" stroke={C.ink} strokeWidth={2.2} strokeLinejoin="round" />
    </g>
  );
  const a: Skin = [C.leaf, C.leafD, C.lime], b: Skin = [C.leafL, C.leaf, C.cream];
  return (
    <>
      {blade(60, 150, -46, 1.2, a)}
      {blade(424, 150, 48, 1.2, a)}
      {blade(150, 118, -20, 1.25, b)}
      {blade(334, 112, 20, 1.25, b)}
      {blade(240, 128, 2, 1.36, a)}
      {blade(86, 268, -58, 1.12, b)}
      {blade(398, 268, 58, 1.12, a)}
      {blade(178, 238, -16, 1.06, a)}
      {blade(300, 240, 15, 1.12, b)}
      <path d="M196 322Q240 306 292 322L298 344Q240 328 190 344Z" fill={C.straw} stroke={C.ink} strokeWidth={2.2} />
      <Cuts d={[cut(204, 330, 240, 318, 286, 330, 1.8)]} />
    </>
  );
}

export function FlatBean() {
  const pod = (id: string, x: number, y: number, rot: number, s: number, skin: Skin) => (
    <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}>
      <Body id={`shim-${id}`} d="M-150 -6C-120 -44 -40 -50 40 -46C100 -42 146 -26 166 4C140 30 80 40 10 40C-60 40 -120 30 -150 -6Z" fill={skin[0]}>
        <path d="M-150 -6C-100 26 40 34 166 4L166 60L-150 60Z" fill={skin[1]} />
        {[-96, -44, 10, 64, 112].map((bx, i) => <path key={bx} d={crescent(bx, -4, 24 - Math.abs(i - 2) * 2, 26 - Math.abs(i - 2) * 3, 0, 1, 70, 4) + crescent(bx, -4, 24, 24, 0, 0.8, 34, 2.4)} fill={C.ink} opacity={0.65} />)}
        {[-96, -44, 10, 64].map((bx) => <path key={bx} d={crescent(bx, -4, 22, 22, 0, 0.9, 34, 5, 228)} fill={skin[2]} />)}
        <path d="M-150 -6C-120 -44 -40 -50 40 -46C100 -42 146 -26 166 4C130 -20 60 -36 0 -38C-60 -40 -120 -30 -150 -6Z" fill={C.plum} opacity={0.85} />
      </Body>
      <path d="M-150 -6C-162 -14 -172 -12 -184 -22" stroke={C.ink} strokeWidth={8} strokeLinecap="round" fill="none" />
      <path d="M-150 -6C-162 -14 -172 -12 -184 -22" stroke={C.limeD} strokeWidth={4} strokeLinecap="round" fill="none" />
    </g>
  );
  const flower = (x: number, y: number, r: number, s = 1) => (
    <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`} stroke={C.ink} strokeWidth={1.8} strokeLinejoin="round">
      <path d="M0 0C-26 -8 -30 -36 -8 -42C4 -46 10 -40 12 -34C22 -44 40 -32 32 -14C26 0 12 6 0 0Z" fill={C.plumL} />
      <path d="M2 0C-6 -14 2 -26 12 -24C22 -20 20 -4 2 0Z" fill={C.plum} />
    </g>
  );
  const g: Skin = [C.leafL, C.leaf, C.lime], l: Skin = [C.lime, C.limeD, C.cream];
  return (
    <>
      <Leaf x={420} y={30} len={210} w={62} rot={164} bend={-16} />
      <Stem d="M480 10Q360 30 250 -10" w={6} />
      {pod('a', 120, 84, 22, 1.1, l)}
      {pod('b', 356, 132, -16, 1.12, g)}
      {pod('c', 150, 190, -10, 1.2, g)}
      {pod('d', 342, 236, 12, 1.16, l)}
      {/* Opened pod */}
      <g transform="translate(176 300) rotate(-6) scale(1.24)">
        <path d="M-150 0C-110 -42 -20 -46 60 -38C110 -32 150 -14 164 8C130 36 60 44 -10 42C-80 40 -130 28 -150 0Z" fill={C.lime} stroke={C.ink} strokeWidth={2.2} />
        <path d="M-134 0C-100 -30 -20 -34 60 -27C104 -22 134 -8 146 7C114 26 60 32 -8 31C-74 30 -116 20 -134 0Z" fill={C.cream} stroke={C.limeD} strokeWidth={1.6} />
        {[-88, -36, 18, 70, 112].map((x, i) => <Round key={x} x={x} y={1 + i} rx={24 - i} ry={17 - i * 0.6} rot={-6} skin={[C.leafL, C.leaf, C.cream]} lines={2} />)}
      </g>
      {flower(436, 312, -10, 1.35)}
      {flower(402, 336, 30, 1.05)}
      {flower(450, 350, 14, 0.9)}
    </>
  );
}

export function Cabbage() {
  const wrap = (d: string, fill: string, veins: string[], id: string, rim = C.cream) => (
    <Body id={`cab-${id}`} d={d} fill={fill}>
      <Cuts d={veins} fill={rim} o={0.9} />
    </Body>
  );
  return (
    <>
      {wrap('M-40 190C-50 80 30 10 110 20C120 -30 210 -40 250 -10C320 -50 430 -10 450 60C540 90 540 220 490 280C470 380 60 400 10 330C-30 300 -40 250 -40 190Z', C.leafD, [cut(60, 330, 20, 220, 60, 60, 6), cut(50, 200, 20, 180, -10, 190, 3), cut(46, 140, 20, 110, 6, 80, 3), cut(420, 330, 480, 220, 430, 60, 6), cut(452, 220, 480, 190, 500, 200, 3), cut(454, 150, 480, 120, 490, 110, 3)], 'o', C.leafL)}
      {wrap('M20 230C0 120 60 50 150 44C200 10 300 10 330 50C430 60 470 150 446 250C430 340 340 380 240 376C130 380 40 340 20 230Z', C.leaf, [cut(60, 300, 40, 180, 110, 80, 5), cut(54, 210, 40, 180, 40, 160, 2.6), cut(74, 140, 60, 116, 70, 90, 2.6), cut(410, 300, 440, 180, 360, 80, 5), cut(424, 214, 440, 180, 440, 170, 2.6)], 'm', C.lime)}
      {wrap('M70 226C64 130 130 66 236 68C344 66 412 132 406 228C400 320 330 372 238 372C144 372 78 320 70 226Z', C.leafL, [], 'h')}
      {wrap('M72 210C100 96 200 60 300 84C240 110 196 190 208 372C130 360 60 310 72 210Z', C.lime, [cut(180, 366, 100, 240, 236, 92, 6), cut(142, 270, 108, 262, 78, 270, 3.4), cut(136, 220, 106, 200, 82, 196, 3.4), cut(152, 170, 130, 140, 112, 128, 3.2), cut(152, 256, 170, 236, 194, 232, 2.6), cut(162, 190, 184, 172, 206, 168, 2.4)], 'l', C.white)}
      {wrap('M404 206C388 100 296 58 214 90C290 104 346 190 306 368C370 352 420 300 404 206Z', C.leafL, [cut(318, 362, 396, 250, 262, 96, 6), cut(352, 270, 376, 254, 400, 256, 3.2), cut(350, 210, 376, 184, 392, 184, 3.2), cut(326, 160, 344, 134, 356, 128, 3), cut(344, 240, 326, 228, 314, 230, 2.4)], 'r', C.cream)}
      {wrap('M208 372C190 230 220 130 290 92C344 150 344 270 306 370C270 378 240 378 208 372Z', C.lime, [cut(262, 374, 250, 230, 288, 108, 6), cut(258, 300, 232, 280, 214, 284, 3), cut(260, 300, 290, 276, 318, 280, 3), cut(258, 240, 236, 214, 222, 214, 3), cut(260, 238, 292, 210, 324, 212, 3), cut(268, 180, 252, 160, 244, 158, 2.6), cut(270, 180, 296, 156, 314, 158, 2.6)], 'c', C.white)}
      <Cuts d={[crescent(238, 220, 168, 152, 0, 0.98, 40, 7)]} o={0.4} />
    </>
  );
}

export function Brinjal() {
  const skin: Skin = [C.plum, C.plumD, C.plumL];
  const cap = (x: number, y: number, r: number, s: number) => (
    <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`} stroke={C.ink} strokeWidth={2.2} strokeLinejoin="round">
      <path d="M-10 -30C-8 -56 -20 -66 -26 -82L-6 -88C2 -70 12 -56 12 -30Z" fill={C.limeD} />
      <path d="M-58 14C-44 -26 -20 -40 2 -40C26 -40 50 -24 60 16C44 6 34 14 26 34C18 14 8 14 -2 38C-10 14 -22 12 -32 32C-36 12 -46 6 -58 14Z" fill={C.leaf} />
      <path d={cut(-34, -8, -26, -24, -8, -32, 3)} fill={C.lime} stroke="none" />
    </g>
  );
  return (
    <>
      <Leaf x={210} y={44} len={260} w={66} rot={-4} bend={30} />
      <Round x={352} y={206} rx={96} ry={128} rot={-24} skin={skin} lines={3} />
      {cap(300, 92, -24, 1)}
      <Round x={138} y={214} rx={126} ry={150} rot={16} skin={skin} lines={4} />
      {cap(180, 76, 16, 1.25)}
      <Round x={424} y={318} rx={110} ry={58} rot={-10} skin={[C.lime, C.limeD, C.cream]} lines={5}>
        <Cuts d={[cut(330, 320, 420, 300, 520, 290, 3), cut(334, 338, 430, 322, 520, 306, 2.4)]} fill={C.leafD} />
      </Round>
    </>
  );
}
