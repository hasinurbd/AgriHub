import { Body, C, Cuts, Ear, Heap, Leaf, Scatter, Stem, cut, disc, hatch, kernel, type Skin } from './kit';

const arch = (h: number, base: number, x0: number, x1: number, p = 1) => (x: number) => {
  const t = Math.max(0, Math.min(1, (x - x0) / (x1 - x0)));
  return base - Math.pow(Math.sin(t * Math.PI), p) * h;
};

export function Chinigura() {
  const top = arch(110, 352, -80, 560, 0.8);
  return (
    <>
      <Leaf x={-30} y={320} len={420} w={20} rot={-50} bend={36} veins={0} skin={[C.leafL, C.leaf, C.lime]} />
      <Leaf x={380} y={360} len={380} w={18} rot={-118} bend={-40} veins={0} />
      <Ear x0={40} y0={380} cx={90} cy={-20} x1={318} y1={96} n={16} l={24} w={7} tones={[C.gold, C.straw]} />
      <Ear x0={200} y0={380} cx={250} cy={-60} x1={468} y1={170} n={17} l={25} w={7} tones={[C.yellow, C.amber]} />
      <Ear x0={10} y0={380} cx={10} cy={70} x1={170} y1={176} n={13} l={23} w={7} tones={[C.gold, C.straw]} />
      <path d={`M-10 370${Array.from({ length: 26 }, (_, i) => `L${i * 20 - 10} ${top(i * 20 - 10).toFixed(0)}`).join('')}L500 370Z`} fill={C.husk} stroke={C.ink} strokeWidth={2.4} />
      <Heap seed={3} dx={17} dy={9} x0={-6} x1={486} top={top} bottom={() => 366} l={15} w={6} tones={[C.white, C.cream, C.husk]} line={1.1} />
    </>
  );
}

export function Miniket() {
  const top = arch(44, 122, 92, 392);
  return (
    <>
      <path d="M0 322Q240 296 480 322V360H0Z" fill={C.soil} />
      <Cuts d={hatch(4, 0, 330, 240, 306, 480, 330, 0, 9, 1.6)} fill={C.soilD} />
      <Body id="sack" d="M74 128C40 200 32 290 62 346C160 372 330 372 424 344C450 280 444 196 408 128C330 160 160 160 74 128Z" fill={C.tan}>
        <path d="M330 150C390 220 390 300 350 366L460 366L450 120Z" fill={C.soil} />
        <Cuts d={[...hatch(9, 70, 176, 240, 206, 430, 176, 0, 20, 1.5), ...Array.from({ length: 15 }, (_, i) => cut(70 + i * 25, 150, 58 + i * 26, 260, 66 + i * 26, 362, 1.3))]} fill={C.soilD} o={0.55} />
        <Cuts d={[cut(100, 160, 74, 240, 92, 330, 5), cut(400, 160, 432, 240, 408, 336, 6), cut(380, 180, 404, 250, 388, 330, 3)]} o={0.7} />
        <path d="M196 226h100v70h-100z" fill={C.leaf} opacity={0.9} />
        <Ear x0={246} y0={290} cx={236} cy={250} x1={262} y1={236} n={6} l={12} w={4} tones={[C.cream, C.husk]} from={0.3} />
      </Body>
      <path d="M92 124Q240 40 392 124L392 140Q240 176 92 140Z" fill={C.husk} />
      <Heap seed={8} dx={17} dy={8} x0={96} x1={388} top={top} bottom={(x) => 134 + Math.sin(((x - 92) / 300) * Math.PI) * 26} l={21} w={4.4} tones={[C.cream, C.husk, C.straw]} line={1.1} />
      {/* Rolled rim */}
      <path d="M62 120C70 104 92 106 100 118C160 156 326 158 384 118C394 104 418 106 422 122C424 140 410 148 396 154C320 186 160 186 88 154C72 148 60 136 62 120Z" fill={C.tanL} stroke={C.ink} strokeWidth={2.4} strokeLinejoin="round" />
      <Cuts d={[cut(76, 126, 240, 194, 408, 126, 2.6), cut(86, 142, 240, 200, 400, 142, 2), ...Array.from({ length: 12 }, (_, i) => cut(104 + i * 25, 140 + Math.sin(((i + 0.5) / 12) * Math.PI) * 18, 100 + i * 25, 150 + Math.sin(((i + 0.5) / 12) * Math.PI) * 20, 108 + i * 25, 160 + Math.sin(((i + 0.5) / 12) * Math.PI) * 20, 1.6))]} fill={C.soilD} />
      {/* Scoop */}
      <g transform="rotate(-24 330 84)">
        <path d="M250 66C250 44 350 44 372 58L372 104C350 118 250 116 250 92Z" fill={C.steel} stroke={C.ink} strokeWidth={2.4} />
        <path d="M372 70L470 68C482 70 482 94 470 96L372 94Z" fill={C.soil} stroke={C.ink} strokeWidth={2.4} />
        <Cuts d={[cut(262, 100, 310, 114, 366, 98, 3), cut(264, 92, 312, 102, 366, 88, 2), cut(384, 90, 430, 92, 468, 90, 2.4)]} />
        <Cuts d={[cut(262, 62, 300, 52, 356, 60, 3)]} fill={C.white} o={1} />
      </g>
    </>
  );
}

export function Kataribhog() {
  const top = arch(100, 214, 40, 440, 0.75);
  return (
    <>
      <Ear x0={420} y0={380} cx={470} cy={60} x1={300} y1={30} n={15} l={28} w={5.4} tones={[C.gold, C.amber]} awn={34} />
      <Ear x0={470} y0={390} cx={500} cy={140} x1={404} y1={78} n={12} l={28} w={5.4} tones={[C.yellow, C.straw]} awn={34} />
      <Ear x0={50} y0={380} cx={0} cy={60} x1={150} y1={24} n={15} l={28} w={5.4} tones={[C.gold, C.straw]} awn={34} />
      <path d="M40 216Q240 70 440 216Q240 250 40 216Z" fill={C.husk} />
      <Heap seed={21} dx={20} dy={9} x0={40} x1={440} top={top} bottom={(x) => 214 + Math.sin(((x - 40) / 400) * Math.PI) * 24} l={27} w={3.8} tones={[C.white, C.cream, C.husk]} line={1} flat={0.75} />
      <Body id="katbowl" d="M22 210C24 300 110 352 240 352C370 352 456 300 458 210C400 236 80 236 22 210Z" fill={C.orangeD}>
        <path d="M330 220C400 270 340 340 250 360L470 360L470 200Z" fill={C.redD} opacity={0.7} />
        <Cuts d={[...hatch(5, 34, 246, 240, 290, 446, 246, 0, 17, 1.8), cut(80, 290, 160, 346, 300, 344, 3)]} />
        <path d={Array.from({ length: 17 }, (_, i) => kernel(48 + i * 24, 262 + Math.sin((i / 16) * Math.PI) * 24, 20, 6, i % 2 ? 0.9 : -0.9)).join('')} fill={C.cream} />
        <Cuts d={[cut(42, 240, 60, 290, 120, 326, 5)]} fill={C.orangeL} o={1} />
      </Body>
      <path d="M22 210C80 236 400 236 458 210C464 220 462 228 452 232C380 256 100 256 28 232C18 228 16 220 22 210Z" fill={C.orange} stroke={C.ink} strokeWidth={2.2} strokeLinejoin="round" />
      <path d={kernel(70, 340, 27, 4, 0.3) + kernel(110, 352, 27, 4, -0.2) + kernel(396, 344, 27, 4, -0.4) + kernel(430, 330, 27, 4, 0.5) + kernel(360, 354, 27, 4, 0.1)} fill={C.white} stroke={C.ink} strokeWidth={1.2} />
    </>
  );
}

export function Maize() {
  const cob = (id: string, x: number, y: number, rot: number, s: number, tone: Skin) => {
    const rows: { u: number; v: number; w: number; k: boolean }[] = [];
    for (let c = -4; c <= 4; c++) for (let r = 0; r < 17; r++) {
      const v = -150 + r * 18 + (c % 2 ? 9 : 0), t = (v + 150) / 300, half = 52 * Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(t - 0.62) / 0.66, 2.6)));
      const u = Math.sin((c / 4.6) * 1.35) * half * 1.02, w = Math.max(2.5, Math.cos((c / 4.6) * 1.35) * half * 0.155 + 1.6);
      if (half > 12) rows.push({ u, v, w, k: c > 1 || (c + r) % 5 === 0 });
    }
    const d = (sel: boolean) => rows.filter((q) => q.k === sel).map((q) => `M${(q.u - q.w).toFixed(1)} ${q.v}q0 -8 ${q.w.toFixed(1)} -8q${q.w.toFixed(1)} 0 ${q.w.toFixed(1)} 8q0 8.5 ${(-q.w).toFixed(1)} 8.5q${(-q.w).toFixed(1)} 0 ${(-q.w).toFixed(1)} -8.5Z`).join('');
    return (
      <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}>
        <path d="M-50 120C-84 60 -92 -10 -120 -70C-60 -40 -34 20 -20 120Z" fill={C.lime} stroke={C.ink} strokeWidth={2.2} strokeLinejoin="round" />
        <Body id={`cob-${id}`} d="M0 -166C34 -160 56 -90 56 0C56 70 44 126 22 150L-22 150C-44 126 -56 70 -56 0C-56 -90 -34 -160 0 -166Z" fill={C.amber}>
          <path d={d(false)} fill={tone[0]} stroke={C.ink} strokeWidth={1.1} />
          <path d={d(true)} fill={tone[1]} stroke={C.ink} strokeWidth={1.1} />
          <Cuts d={[cut(-40, 60, -46, -20, -24, -120, 4)]} fill={tone[2]} o={0.9} />
          <Cuts d={[cut(46, 100, 58, 0, 30, -130, 7)]} o={0.5} />
        </Body>
        <path d="M-10 176C-80 160 -84 90 -76 20C-50 60 -14 110 6 176Z" fill={C.leafL} stroke={C.ink} strokeWidth={2.2} strokeLinejoin="round" />
        <path d="M10 176C84 150 100 70 130 14C90 40 30 90 -8 176Z" fill={C.lime} stroke={C.ink} strokeWidth={2.2} strokeLinejoin="round" />
        <Cuts d={[cut(-60, 44, -52, 110, -10, 168, 2), cut(-68, 60, -64, 120, -22, 166, 1.6), cut(112, 38, 56, 90, 14, 168, 2), cut(104, 60, 74, 120, 26, 166, 1.8), cut(-96, -40, -56, 30, -40, 100, 1.8)]} />
      </g>
    );
  };
  return (
    <>
      {cob('a', 128, 170, -28, 1.12, [C.gold, C.amber, C.yellowL])}
      {cob('b', 318, 176, 18, 1.24, [C.yellow, C.gold, C.yellowL])}
      <Heap seed={14} dx={26} dy={13} x0={6} x1={236} top={(x) => 318 + x * 0.06} bottom={() => 356} l={20} w={13} tones={[C.yellow, C.gold, C.amber]} line={1.6} flat={1} />
    </>
  );
}

export function Lentil() {
  const discs = (seed: number, x0: number, x1: number, top: (x: number) => number, bottom: (x: number) => number) => (
    <Scatter seed={seed} x0={x0} x1={x1} top={top} bottom={bottom} dx={18} dy={9} tones={[C.orangeL, C.orange, C.redL]} draw={(x, y, r) => disc(x, y, 9 + r() * 2, 5.5 + r() * 3.5)} />
  );
  const top = arch(96, 196, 70, 410, 0.8);
  return (
    <>
      <Stem d="M470 -10Q420 60 330 70" w={5} />
      {[[420, 40, 190], [380, 58, 214], [440, 24, 150], [350, 66, 176]].map(([x, y, a]) => <Leaf key={a} x={x} y={y} len={72} w={14} rot={a} veins={4} skin={[C.leafL, C.leaf, C.lime]} />)}
      <Leaf x={400} y={52} len={80} w={14} rot={80} veins={4} />
      <Leaf x={440} y={28} len={76} w={14} rot={62} veins={4} />
      <path d="M60 200Q240 60 420 200Q240 236 60 200Z" fill={C.orange} />
      {discs(31, 70, 410, top, (x) => 196 + Math.sin(((x - 40) / 400) * Math.PI) * 24)}
      <Body id="lenbowl" d="M40 194C44 272 130 322 240 322C350 322 436 272 440 194C390 218 90 218 40 194Z" fill={C.straw}>
        <path d="M320 206C390 250 340 310 260 330L450 330L450 190Z" fill={C.amber} />
        <Cuts d={[...hatch(6, 50, 228, 240, 268, 430, 228, 0, 14, 1.8), cut(100, 284, 180, 326, 320, 306, 3)]} />
        <Cuts d={[cut(60, 224, 78, 270, 134, 298, 6), cut(88, 226, 100, 260, 140, 284, 3)]} fill={C.yellowL} o={1} />
      </Body>
      <path d="M40 194C90 218 390 218 440 194C448 202 446 212 436 216C370 240 110 240 44 216C34 212 32 202 40 194Z" fill={C.gold} stroke={C.ink} strokeWidth={2.2} strokeLinejoin="round" />
      <path d="M188 322L292 322L304 346L176 346Z" fill={C.amber} stroke={C.ink} strokeWidth={2.2} strokeLinejoin="round" />
      {discs(4, 4, 150, (x) => 322 + x * 0.05, () => 354)}
      {discs(9, 336, 476, (x) => 336 - (x - 336) * 0.1, () => 354)}
    </>
  );
}

export function Wheat() {
  const t: [string, string] = [C.gold, C.amber], u: [string, string] = [C.yellow, C.straw];
  return (
    <>
      <Leaf x={150} y={380} len={330} w={18} rot={-116} bend={-40} veins={0} />
      <Leaf x={330} y={380} len={330} w={18} rot={-62} bend={46} veins={0} skin={[C.leafL, C.leaf, C.lime]} />
      <Ear x0={210} y0={400} cx={150} cy={140} x1={40} y1={40} n={12} l={34} w={10} tones={t} awn={64} />
      <Ear x0={280} y0={400} cx={330} cy={140} x1={442} y1={44} n={12} l={34} w={10} tones={t} awn={64} />
      <Ear x0={230} y0={400} cx={200} cy={150} x1={152} y1={-6} n={13} l={36} w={10} tones={u} awn={64} />
      <Ear x0={262} y0={400} cx={290} cy={150} x1={336} y1={2} n={13} l={36} w={10} tones={u} awn={64} />
      <Ear x0={246} y0={400} cx={244} cy={160} x1={246} y1={16} n={13} l={38} w={11} tones={[C.yellowL, C.gold]} awn={66} />
      <path d="M176 318Q246 296 316 318L312 346Q246 326 180 346Z" fill={C.soil} stroke={C.ink} strokeWidth={2.4} />
      <Cuts d={[cut(182, 328, 246, 308, 312, 328, 2), cut(184, 338, 246, 318, 310, 338, 1.8)]} />
    </>
  );
}

export function Sesame() {
  const pod = (x: number, y: number, rot: number, s: number, open = false) => (
    <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`} strokeLinejoin="round">
      <path d="M-17 0C-24 -40 -18 -84 0 -112C18 -84 24 -40 17 0Q0 10 -17 0Z" fill={open ? C.husk : C.limeD} stroke={C.ink} strokeWidth={2.2} />
      <path d="M2 4C10 -36 10 -76 0 -112C18 -84 24 -40 17 0Q10 6 2 4Z" fill={open ? C.straw : C.leaf} />
      {open && <path d="M-6 -18C-10 -52 -6 -84 0 -108C6 -84 10 -52 6 -18Z" fill={C.bark} stroke={C.ink} strokeWidth={1.4} />}
      {open && <path d={[-26, -40, -54, -68, -82].map((v) => kernel(-1, v, 11, 5, 1.2)).join('')} fill={C.cream} stroke={C.ink} strokeWidth={1} />}
      <path d={cut(-10, -8, -14, -50, -4, -96, 2) + cut(10, -8, 15, -50, 4, -96, 2)} fill={C.ink} opacity={0.7} />
    </g>
  );
  const top = arch(92, 356, -120, 560, 0.7);
  return (
    <>
      <Leaf x={96} y={60} len={190} w={26} rot={196} bend={-20} />
      <Leaf x={330} y={40} len={190} w={28} rot={-8} bend={26} skin={[C.leafL, C.leaf, C.lime]} />
      <Stem d="M96 380C108 240 86 120 110 -20" w={12} fill={C.limeD} />
      <Stem d="M322 380C300 240 340 120 318 -20" w={12} fill={C.limeD} />
      {pod(88, 246, -34, 1.05)}{pod(114, 232, 34, 1.05, true)}
      {pod(94, 144, -36, 1)}{pod(110, 136, 32, 1)}
      {pod(104, 50, -30, 0.8)}{pod(110, 46, 30, 0.8)}
      {pod(306, 250, -34, 1.12, true)}{pod(330, 240, 34, 1.12)}
      {pod(316, 146, -36, 1.05)}{pod(334, 140, 34, 1.05, true)}
      {pod(322, 48, -30, 0.8)}{pod(328, 46, 32, 0.8)}
      <path d={`M-10 370${Array.from({ length: 26 }, (_, i) => `L${i * 20 - 10} ${top(i * 20 - 10).toFixed(0)}`).join('')}L500 370Z`} fill={C.tanL} stroke={C.ink} strokeWidth={2.4} />
      <Heap seed={6} dx={16} dy={10} x0={-4} x1={484} top={top} bottom={() => 366} l={15} w={8} tones={[C.white, C.cream, C.tanL, C.tan]} line={1.1} flat={1} />
    </>
  );
}

export function MustardSeed() {
  const balls = (seed: number, x0: number, x1: number, top: (x: number) => number, bottom: (x: number) => number) => (
    <Scatter seed={seed} x0={x0} x1={x1} top={top} bottom={bottom} dx={14} dy={9} line={1.3} tones={[C.soilD, C.bark, C.bark]} draw={(x, y, r) => disc(x, y, 6.6 + r() * 1.4, 6.4 + r() * 1.2) + kernel(x - 2, y - 2.5, 5, 2.4, -0.7)} />
  );
  const flower = (x: number, y: number, s: number, rot = 0) => (
    <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`} stroke={C.ink} strokeWidth={1.8} strokeLinejoin="round">
      {[0, 90, 180, 270].map((a) => <path key={a} transform={`rotate(${a})`} d="M0 0C-16 -8 -18 -28 0 -32C18 -28 16 -8 0 0Z" fill={C.yellow} />)}
      <circle r={5} fill={C.limeD} />
    </g>
  );
  return (
    <>
      <Stem d="M480 250Q400 120 420 -20" w={7} />
      {[[424, 60, 210], [430, 110, 220], [446, 160, 226], [420, 30, 150], [456, 196, 232]].map(([x, y, a]) => (
        <g key={y} transform={`translate(${x} ${y}) rotate(${a})`}>
          <path d="M0 0C30 -9 70 -9 112 0C70 9 30 9 0 0Z" fill={C.limeD} stroke={C.ink} strokeWidth={2} />
          <path d={[22, 40, 58, 76].map((v) => kernel(v, 0, 11, 6, 0)).join('')} fill={C.lime} stroke={C.ink} strokeWidth={1} />
        </g>
      ))}
      {flower(388, 24, 1.1)}{flower(446, 30, 1, 30)}{flower(416, -2, 1.1, 12)}
      <ellipse cx={176} cy={318} rx={230} ry={44} fill={C.bark} />
      {balls(17, -50, 400, (x) => 292 + Math.abs(x - 176) * 0.1, (x) => 362 - Math.abs(x - 176) * 0.08)}
      {/* Wooden scoop */}
      <g transform="rotate(-10 200 180)">
        <path d="M290 140L452 96C474 92 482 122 462 130L300 184Z" fill={C.tan} stroke={C.ink} strokeWidth={2.4} strokeLinejoin="round" />
        <Cuts d={[cut(306, 172, 380, 146, 460, 124, 3), cut(306, 160, 380, 134, 458, 114, 2)]} fill={C.soilD} />
        <Body id="scoop" d="M34 156C30 236 86 286 176 284C262 282 314 236 312 160C250 186 100 186 34 156Z" fill={C.tan}>
          <path d="M230 170C290 210 240 270 170 292L330 292L330 150Z" fill={C.soil} />
          <Cuts d={[...hatch(5, 44, 192, 176, 224, 304, 192, 0, 16, 1.8), cut(80, 256, 140, 290, 230, 270, 3)]} fill={C.soilD} />
          <Cuts d={[cut(50, 186, 60, 232, 104, 262, 6)]} fill={C.tanL} o={1} />
        </Body>
        <ellipse cx={173} cy={156} rx={139} ry={42} fill={C.soilD} stroke={C.ink} strokeWidth={2.4} />
        {balls(5, 46, 300, (x) => 150 - Math.sin(((x - 40) / 266) * Math.PI) * 54, (x) => 158 + Math.sin(((x - 40) / 266) * Math.PI) * 26)}
      </g>
    </>
  );
}
