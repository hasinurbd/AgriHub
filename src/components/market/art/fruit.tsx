import { Body, C, Cuts, Leaf, Round, Stem, crescent, cut, kernel, rng, type Skin } from './kit';

const ring = (n: number, cx: number, cy: number, rx: number, ry: number, l: number, w: number, off = 0, face = 0) =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 + off;
    return kernel(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, l, w, a + face);
  }).join('');

const pores = (seed: number, cx: number, cy: number, r: number, n: number) => {
  const q = rng(seed);
  return Array.from({ length: n }, () => {
    const a = q() * Math.PI * 2, k = Math.sqrt(q()) * r * 0.86;
    return kernel(cx + Math.cos(a) * k, cy + Math.sin(a) * k, 4.5, 2, a);
  }).join('');
};

const FRESH: Skin = [C.leafL, C.leaf, C.lime];

export function Guava() {
  const skin: Skin = [C.guava, C.guavaD, C.guavaL];
  return (
    <>
      <Stem d="M250 -10Q262 46 214 92" w={10} fill={C.soil} />
      <Leaf x={246} y={40} len={210} w={48} rot={6} bend={26} />
      <Leaf x={236} y={48} len={170} w={42} rot={196} bend={-26} skin={FRESH} />
      <Round x={96} y={236} rx={142} ry={132} rot={-18} skin={skin} lines={6} />
      <Round x={262} y={150} rx={84} ry={76} rot={20} skin={[C.lime, C.limeD, C.guavaL]} lines={5} />
      {/* The half, cut face to us */}
      <Round x={352} y={262} rx={122} ry={114} rot={-12} skin={[C.lime, C.limeD, C.lime]} lines={0} />
      <ellipse cx={350} cy={260} rx={108} ry={100} transform="rotate(-12 350 260)" fill={C.cream} stroke={C.ink} strokeWidth={1.6} />
      <ellipse cx={350} cy={260} rx={76} ry={69} transform="rotate(-12 350 260)" fill={C.pink} />
      <path d={crescent(350, 260, 76, 69, -12, 1, 80, 16)} fill={C.pinkD} opacity={0.55} />
      <path d={ring(20, 350, 260, 90, 82, 15, 1.4)} fill={C.pinkD} />
      <path d={ring(17, 350, 260, 56, 50, 13, 5.5, 0.2, 0.5) + ring(11, 350, 260, 33, 29, 12, 5, 0, 0.8)} fill={C.tanL} stroke={C.ink} strokeWidth={1.4} />
      <Cuts d={[crescent(350, 260, 108, 100, -12, 0.95, 60, 2.4), crescent(350, 260, 108, 100, -12, 0.87, 40, 2)]} o={0.45} />
    </>
  );
}

export function Banana() {
  const finger = (x: number, y: number, rot: number, s = 1, ripe = true) => (
    <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}>
      <path d="M0 -8C64 6 132 60 158 150C163 170 159 184 150 187C140 188 134 180 129 168C104 106 58 66 -6 46C-16 30 -14 0 0 -8Z" fill={ripe ? C.yellow : C.lime} stroke={C.ink} strokeWidth={2.4} strokeLinejoin="round" />
      <path d="M-6 46C58 66 104 106 129 168C134 180 140 188 150 187C146 150 104 74 6 28C0 32 -6 38 -6 46Z" fill={ripe ? C.yellowD : C.limeD} />
      <Cuts d={[cut(4, 26, 96, 62, 146, 168, 3), cut(26, 44, 84, 74, 122, 138, 1.8), cut(16, 9, 92, 40, 146, 128, 1.6)]} />
      <Cuts d={[cut(26, 6, 84, 28, 126, 84, 3.6)]} fill={C.yellowL} o={1} />
      <path d="M150 187C158 185 163 172 159 158L142 172C142 181 145 187 150 187Z" fill={C.bark} stroke={C.ink} strokeWidth={2} strokeLinejoin="round" />
      <path d={kernel(70, 34, 15, 3, 0.7) + kernel(96, 62, 9, 3, 0.9) + kernel(112, 92, 13, 2.6, 1.1) + kernel(48, 24, 8, 2.4, 0.4)} fill={C.bark} />
    </g>
  );
  return (
    <>
      <Stem d="M130 -20Q150 20 138 74" w={34} fill={C.limeD} />
      {finger(96, 62, 62, 1.35)}
      {finger(330, -30, 30, 1.2, false)}
      {finger(120, 62, 38, 1.5)}
      {finger(140, 58, 14, 1.55)}
      {finger(152, 46, -8, 1.6)}
      <path d="M78 58Q92 26 140 30Q182 26 196 58Q190 98 146 104Q92 108 78 58Z" fill={C.limeD} stroke={C.ink} strokeWidth={2.4} />
      <Cuts d={[cut(92, 60, 134, 92, 184, 64, 2.6), cut(100, 48, 136, 72, 176, 50, 2)]} />
      <Cuts d={[cut(96, 44, 126, 32, 150, 40, 3)]} fill={C.lime} o={1} />
    </>
  );
}

function Segments({ x, y, r, n, flesh, dark, rind, off = 0 }: { x: number; y: number; r: number; n: number; flesh: string; dark: string; rind: string; off?: number }) {
  const rand = rng(n + r);
  let seg = '', cells = '';
  for (let i = 0; i < n; i++) {
    const a0 = off + (i / n) * Math.PI * 2 + 0.05, a1 = off + ((i + 1) / n) * Math.PI * 2 - 0.05, R = r * 0.83, q = r * 0.1;
    const P = (a: number, k: number) => `${(x + Math.cos(a) * k).toFixed(1)} ${(y + Math.sin(a) * k).toFixed(1)}`;
    const m = (a0 + a1) / 2;
    seg += `M${P(m, q)}L${P(a0, R * 0.9)}Q${P(a0 + 0.04, R)} ${P(a0 + 0.12, R)}A${R} ${R} 0 0 1 ${P(a1 - 0.12, R)}Q${P(a1 - 0.04, R)} ${P(a1, R * 0.9)}Z`;
    for (let j = 0; j < 9; j++) {
      const a = m + (rand() - 0.5) * (a1 - a0) * 0.62, k = R * (0.42 + rand() * 0.46);
      cells += kernel(x + Math.cos(a) * k, y + Math.sin(a) * k, r * 0.16, r * 0.022, a);
    }
  }
  return (
    <g>
      <circle cx={x} cy={y} r={r} fill={rind} stroke={C.ink} strokeWidth={2.4} />
      <circle cx={x} cy={y} r={r * 0.91} fill={C.cream} />
      <path d={seg} fill={flesh} stroke={dark} strokeWidth={1.6} strokeLinejoin="round" />
      <path d={cells} fill={dark} opacity={0.75} />
      <path d={crescent(x, y, r, r, 0, 0.985, 70, r * 0.05)} fill={C.ink} opacity={0.6} />
    </g>
  );
}

export function Kamala() {
  const skin: Skin = [C.orange, C.orangeD, C.orangeL];
  return (
    <>
      <Leaf x={170} y={64} len={190} w={46} rot={-14} bend={-18} />
      <Leaf x={160} y={60} len={170} w={40} rot={204} bend={20} skin={FRESH} />
      <Round x={126} y={196} rx={150} ry={134} rot={-6} skin={skin} lines={7}>
        <path d={pores(3, 126, 196, 132, 60)} fill={C.orangeD} opacity={0.75} />
        <Cuts d={[cut(150, 74, 140, 92, 112, 100, 2.6), cut(152, 74, 162, 96, 192, 102, 2.6), cut(150, 74, 150, 98, 146, 112, 2.4), cut(152, 72, 176, 78, 196, 76, 2)]} />
      </Round>
      <path d="M138 74Q142 60 154 58Q168 62 166 76Q152 84 138 74Z" fill={C.leafD} stroke={C.ink} strokeWidth={2} />
      {/* Peel, turned back */}
      <Body id="kam-peel" d="M232 372C196 306 226 250 268 240C250 284 262 322 300 348C340 372 420 360 452 304C470 330 462 372 440 392Z" fill={C.orange}>
        <path d="M268 240C250 284 262 322 300 348C340 372 420 360 452 304L456 318C424 374 336 388 290 358C254 330 246 284 262 242Z" fill={C.cream} />
        <path d={pores(9, 330, 380, 110, 40)} fill={C.orangeD} />
      </Body>
      {/* Peeled segments */}
      {[-64, -36, -10, 16, 44].map((a, i) => (
        <g key={a} transform={`rotate(${a} 356 340)`}>
          <Body id={`kam-${i}`} d="M356 344C316 326 304 262 326 216C338 196 374 196 386 216C408 262 396 326 356 344Z" fill={C.orangeL}>
            <path d="M356 344C402 330 410 262 384 210C392 262 380 316 356 344Z" fill={C.orange} />
            <Cuts d={[cut(338, 214, 330, 270, 352, 330, 2.4), cut(354, 206, 352, 260, 356, 322, 1.8), cut(370, 212, 378, 268, 362, 324, 2.6)]} fill={C.cream} o={0.95} />
          </Body>
        </g>
      ))}
    </>
  );
}

export function Malta() {
  const skin: Skin = [C.malta, C.maltaD, C.maltaL];
  return (
    <>
      <Leaf x={250} y={72} len={200} w={48} rot={10} bend={24} />
      <Leaf x={262} y={86} len={150} w={38} rot={48} bend={-14} skin={FRESH} />
      <Round x={186} y={124} rx={124} ry={120} skin={skin} lines={6}>
        <path d={pores(5, 186, 124, 112, 70)} fill={C.maltaPore} />
      </Round>
      <path transform="translate(226 38) rotate(20)" d="M-17 2Q-9 -3 -11 -11Q-3 -7 1 -14Q5 -6 13 -9Q10 -1 17 4Q8 6 8 13Q0 8 -7 13Q-7 5 -17 2Z" fill={C.leafD} stroke={C.ink} strokeWidth={2} strokeLinejoin="round" />
      <Round x={452} y={196} rx={92} skin={skin} lines={5}><path d={pores(8, 452, 196, 84, 34)} fill={C.maltaPore} /></Round>
      <Segments x={92} y={272} r={122} n={11} flesh={C.yellow} dark={C.orange} rind={C.malta} off={0.2} />
      <Segments x={314} y={286} r={104} n={10} flesh={C.orangeL} dark={C.orangeD} rind={C.malta} off={0.5} />
    </>
  );
}

export function Papaya() {
  const shape = 'M20 246C10 176 70 118 168 96C262 74 370 62 430 104C478 142 462 216 396 256C310 306 176 334 92 316C48 306 26 284 20 246Z';
  const r = rng(4);
  let dots = '', glint = '';
  for (let i = 0; i < 74; i++) {
    const t = r(), v = r() - 0.5, x = Math.round(120 + t * 246), y = Math.round(238 - t * 62 + v * Math.sin(t * Math.PI * 0.94 + 0.12) * 78);
    dots += `M${x - 9} ${y}a9 8 0 1 0 18 0a9 8 0 1 0 -18 0Z`;
    glint += kernel(x - 3, y - 3, 6, 2.2, -0.6);
  }
  return (
    <>
      <g transform="translate(-36 -96) rotate(-7 240 180)">
        <Body id="pap-back" d={shape} fill={C.gold}>
          <path d="M20 250C120 330 330 300 462 150L470 330L20 340Z" fill={C.orange} />
          <path d="M60 170C150 120 270 96 380 96C300 118 190 140 110 196Z" fill={C.lime} />
          <Cuts d={[cut(60, 262, 220, 280, 420, 170, 3), cut(90, 246, 230, 256, 400, 158, 2.4), cut(130, 226, 240, 230, 380, 150, 1.8), cut(80, 200, 190, 130, 330, 110, 2)]} />
        </Body>
      </g>
      <g transform="translate(16 44)">
        <Body id="pap" d={shape} fill={C.lime}>
          <path d="M34 244C28 184 84 132 174 110C264 88 362 78 418 112C458 146 446 206 388 242C304 292 180 318 98 302C60 292 40 276 34 244Z" fill={C.orange} stroke={C.orangeD} strokeWidth={2} />
          <path d="M46 238C46 190 96 146 180 124C262 104 354 96 406 122C436 148 428 194 376 228C300 274 180 300 104 286C72 278 50 264 46 238Z" fill={C.orangeL} opacity={0.6} />
          <path d="M94 246C104 210 166 180 232 164C300 148 370 144 390 162C398 184 350 212 286 236C214 262 116 280 94 246Z" fill={C.orangeD} stroke={C.ink} strokeWidth={1.8} />
        </Body>
        <path d={dots} fill={C.ink} />
        <path d={glint} fill={C.steel} />
        <Cuts d={[cut(70, 268, 190, 304, 392, 224, 3), cut(60, 246, 70, 200, 130, 164, 2.2), cut(150, 144, 260, 104, 380, 110, 2)]} fill={C.redD} o={0.6} />
      </g>
    </>
  );
}

export function Coconut() {
  const skin: Skin = [C.coco, C.cocoD, C.cocoL];
  const fibre = (x: number, y: number, s: number) => (
    <Cuts d={[-3, -2, -1, 0, 1, 2, 3].map((i) => cut(x + i * 4 * s, y - 70 * s, x + i * 34 * s, y + 6 * s, x + i * 12 * s, y + 92 * s, 1.7))} o={0.55} />
  );
  return (
    <>
      <g transform="translate(60 26) rotate(8)">
        {Array.from({ length: 13 }, (_, i) => (
          <path key={i} d={kernel(30 + i * 26, 30, 108 - i * 3, 11, 1.05) + kernel(30 + i * 26, -30, 108 - i * 3, 11, -1.05)} fill={i % 2 ? C.leaf : C.leafD} stroke={C.ink} strokeWidth={1.6} />
        ))}
        <path d={cut(-20, 0, 180, -4, 390, 0, 6)} fill={C.lime} stroke={C.ink} strokeWidth={1.4} />
      </g>
      <Round x={96} y={150} rx={112} ry={124} rot={14} skin={skin} lines={5}>{fibre(96, 150, 1)}</Round>
      <Round x={420} y={214} rx={116} ry={130} rot={-16} skin={skin} lines={5}>{fibre(420, 214, 1)}</Round>
      <Round x={236} y={264} rx={136} ry={146} skin={skin} lines={6}>{fibre(236, 268, 1.2)}</Round>
      {/* The cut top */}
      <path d="M146 176L186 128Q238 108 290 128L328 172Q300 216 238 220Q176 218 146 176Z" fill={C.cream} stroke={C.ink} strokeWidth={2.4} strokeLinejoin="round" />
      <path d="M186 128L200 158M290 128L276 156M146 176L186 176M328 172L290 176M238 220L238 206" stroke={C.ink} strokeWidth={1.8} strokeLinecap="round" />
      <ellipse cx={238} cy={168} rx={54} ry={27} fill={C.white} stroke={C.ink} strokeWidth={2.2} />
      <ellipse cx={238} cy={172} rx={38} ry={17} fill={C.sky} stroke={C.ink} strokeWidth={1.8} />
      <Cuts d={[cut(210, 172, 238, 184, 266, 172, 1.8), cut(162, 186, 196, 214, 238, 212, 2), cut(160, 172, 176, 150, 190, 142, 1.6)]} />
      <Cuts d={[cut(214, 166, 230, 160, 248, 162, 2)]} fill={C.white} o={1} />
    </>
  );
}

export function Mango() {
  const m = 'M-104 8C-112 -52 -48 -96 24 -86C92 -76 124 -22 106 30C90 76 34 96 -22 86C-70 78 -100 52 -104 8Z';
  const one = (id: string, x: number, y: number, r: number, s: number, blush: string) => (
    <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>
      <Body id={`mgo-${id}`} d={m} fill={C.yellow}>
        <path d="M-104 -20C-60 -110 40 -100 90 -60C40 -70 -50 -60 -80 10Z" fill={blush} />
        <path d="M-90 40C-30 86 70 70 112 -10L130 100L-60 120Z" fill={C.orange} />
        <Cuts d={[cut(-70, 58, 20, 84, 98, 14, 2.8), cut(-52, 48, 22, 66, 86, 4, 2.4), cut(-34, 40, 22, 50, 74, -4, 1.8), cut(-14, 32, 24, 36, 62, -8, 1.4)]} />
        <Cuts d={[cut(-72, -14, -48, -56, 4, -64, 5)]} fill={C.yellowL} o={1} />
      </Body>
    </g>
  );
  return (
    <>
      <Stem d="M300 -20Q286 40 232 70" w={8} fill={C.soil} />
      <Leaf x={276} y={36} len={230} w={36} rot={26} bend={22} />
      <Leaf x={270} y={36} len={250} w={36} rot={172} bend={-26} skin={FRESH} />
      {one('a', 346, 150, 34, 1.1, C.redL)}
      {one('b', 128, 190, -20, 1.45, C.lime)}
      {one('c', 346, 306, 10, 1.25, C.redL)}
    </>
  );
}
