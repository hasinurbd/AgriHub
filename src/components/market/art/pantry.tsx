/* Milk, oil and the other lots that arrive in a vessel. */
import type { ReactNode } from 'react';
import { Body, C, Cuts, Leaf, Round, Scatter, Stem, crescent, cut, disc, hatch, kernel, type Skin } from './kit';

const FRESH: Skin = [C.leafL, C.leaf, C.lime];
const wood = (y: number) => (
  <>
    <path d={`M0 ${y}H480V360H0Z`} fill={C.soil} />
    <Cuts d={[cut(0, y + 16, 200, y + 8, 480, y + 18, 2), cut(40, y + 34, 260, y + 26, 480, y + 38, 1.8), cut(0, y + 50, 160, y + 46, 330, y + 52, 1.6)]} fill={C.soilD} />
    <path d={`M0 ${y}H480`} stroke={C.ink} strokeWidth={2.4} />
  </>
);

export function MilkCan() {
  return (
    <>
      {wood(296)}
      <Body id="can" d="M52 400L46 196C46 160 76 144 92 128L92 84L234 84L234 128C250 144 280 160 280 196L274 400Z" fill={C.steel}>
        <path d="M206 60L206 130C230 150 236 170 236 200L232 420L300 420L300 60Z" fill={C.steelD} />
        <path d="M72 200C74 168 96 156 108 138L108 90L124 90L124 140C108 160 96 172 94 204L98 400L76 400Z" fill={C.steelL} />
        <Cuts d={[...hatch(5, 268, 180, 274, 260, 264, 380, -11, 6, 2.4), cut(46, 204, 160, 224, 280, 204, 3), cut(48, 216, 160, 236, 280, 216, 2), cut(48, 330, 160, 350, 278, 330, 3), cut(92, 128, 163, 142, 234, 128, 3)]} />
      </Body>
      <path d="M78 74C78 62 248 62 248 74L248 92C248 104 78 104 78 92Z" fill={C.steelL} stroke={C.ink} strokeWidth={2.4} />
      <path d="M96 66C96 40 230 40 230 66C230 76 96 76 96 66Z" fill={C.steel} stroke={C.ink} strokeWidth={2.4} />
      <path d="M146 46C146 22 180 22 180 46" fill="none" stroke={C.ink} strokeWidth={9} /><path d="M146 46C146 22 180 22 180 46" fill="none" stroke={C.steelL} strokeWidth={4.5} />
      <Cuts d={[cut(84, 90, 163, 104, 244, 88, 2.4), cut(210, 60, 226, 62, 226, 70, 2)]} />
      <path d="M46 176C4 176 6 262 48 264" fill="none" stroke={C.ink} strokeWidth={15} /><path d="M46 176C4 176 6 262 48 264" fill="none" stroke={C.steel} strokeWidth={10} />
      {/* Glass */}
      <Body id="glass" d="M306 152L322 342C324 352 436 352 438 342L454 152Z" fill={C.glass}>
        <path d="M309 190L323 338C330 348 430 348 437 338L451 190Z" fill={C.white} />
        <path d="M404 190L398 360L470 360L470 190Z" fill={C.steelL} />
        <Cuts d={[...hatch(4, 440, 206, 434, 270, 428, 336, -9, 0, 2)]} o={0.55} />
        <Cuts d={[cut(322, 206, 326, 270, 334, 326, 4)]} fill={C.glass} o={1} />
      </Body>
      <ellipse cx={380} cy={190} rx={71} ry={13} fill={C.cream} stroke={C.ink} strokeWidth={2} />
      <path d={disc(350, 191, 7, 3.4) + disc(366, 196, 4.5, 2.4) + disc(412, 186, 6, 3)} fill={C.white} stroke={C.ink} strokeWidth={1.3} />
      <ellipse cx={380} cy={152} rx={74} ry={14} fill="none" stroke={C.ink} strokeWidth={2.6} />
      {/* Pour */}
      <path d="M480 20C440 24 404 60 396 118C394 150 394 170 396 190L368 190C366 160 368 130 374 104C388 44 430 0 480 -8Z" fill={C.white} stroke={C.ink} strokeWidth={2.4} />
      <Cuts d={[cut(470, 14, 400, 40, 388, 184, 2.4), cut(440, 6, 390, 40, 376, 150, 1.6)]} fill={C.steelD} o={0.7} />
    </>
  );
}

function Bottle({ id, x, oil, shade, light, cap, children }: { id: string; x: number; oil: string; shade: string; light: string; cap: string; children?: ReactNode }) {
  return (
    <g transform={`translate(${x} 0)`}>
      <Body id={id} d="M-22 26L-22 84C-24 112 -66 118 -70 164L-70 334C-70 352 70 352 70 334L70 164C66 118 24 112 22 84L22 26Z" fill={C.glass}>
        <path d="M-80 132C-40 138 40 138 80 132L80 360L-80 360Z" fill={oil} />
        <path d="M34 60L34 120C52 134 52 160 52 180L50 360L90 360L90 60Z" fill={shade} opacity={0.9} />
        <path d="M-57 166C-54 142 -34 134 -26 122L-18 122C-28 142 -42 148 -44 172L-44 330L-56 330Z" fill={light} />
        <Cuts d={[...hatch(4, 64, 170, 66, 250, 60, 330, -9, 4, 2.4), cut(-72, 134, 0, 148, 72, 134, 2.4)]} />
        <Cuts d={[cut(-14, 36, -16, 70, -16, 96, 3)]} fill={C.white} o={1} />
      </Body>
      <path d="M-27 24C-27 16 27 16 27 24L27 38C27 46 -27 46 -27 38Z" fill={C.glass} stroke={C.ink} strokeWidth={2.4} />
      <path d="M-19 22L-16 -14L16 -14L19 22Q0 28 -19 22Z" fill={cap} stroke={C.ink} strokeWidth={2.4} strokeLinejoin="round" />
      <Cuts d={[cut(8, -10, 11, 6, 13, 22, 2.4), cut(1, -10, 3, 6, 4, 24, 1.6)]} />
      {children}
    </g>
  );
}

const petalFlower = (x: number, y: number, s: number, rot = 0) => (
  <g key={`${x}-${y}`} transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`} stroke={C.ink} strokeWidth={1.8} strokeLinejoin="round">
    {[0, 90, 180, 270].map((a) => <path key={a} transform={`rotate(${a})`} d="M0 0C-16 -8 -19 -28 -5 -34Q0 -30 5 -34C19 -28 16 -8 0 0Z" fill={a % 180 ? C.yellow : C.yellowL} />)}
    <path d={cut(0, -8, 0, -16, 0, -24, 1) + cut(8, 0, 16, 0, 24, 0, 1) + cut(-8, 0, -16, 0, -24, 0, 1) + cut(0, 8, 0, 16, 0, 24, 1)} fill={C.amber} stroke="none" />
    <circle r={5.5} fill={C.limeD} />
  </g>
);

export function MustardOil() {
  return (
    <>
      {wood(300)}
      <Stem d="M330 380C300 240 350 120 390 40" w={9} fill={C.limeD} />
      <Stem d="M330 230C300 170 270 130 262 70" w={7} fill={C.limeD} />
      <Stem d="M340 200C390 170 430 160 456 120" w={7} fill={C.limeD} />
      <Leaf x={326} y={300} len={170} w={40} rot={-22} bend={22} />
      <Leaf x={328} y={270} len={130} w={32} rot={206} bend={-18} skin={FRESH} />
      {[[262, 60, 1.05, 12], [236, 84, 0.9, 40], [288, 86, 0.9, -10], [256, 28, 0.8, 24], [392, 34, 1.15, 0], [362, 66, 1, 30], [424, 62, 1, 10], [404, 4, 0.9, 50], [366, 14, 0.8, 0], [456, 118, 1.05, 18], [430, 146, 0.9, 40], [474, 150, 0.95, 0], [472, 88, 0.8, 30]].map(([x, y, s, r]) => petalFlower(x, y, s, r))}
      <Bottle id="mustard" x={128} oil={C.gold} shade={C.amber} light={C.yellowL} cap={C.tan}>
        <path d="M-70 214L70 214L70 300L-70 300Z" fill={C.cream} stroke={C.ink} strokeWidth={2} />
        <g transform="translate(0 256)">{petalFlower(0, 0, 0.95, 45)}</g>
        <Cuts d={[cut(-70, 221, 0, 223, 70, 221, 1.4), cut(-70, 293, 0, 295, 70, 293, 1.4)]} />
      </Bottle>
      <Scatter seed={12} x0={196} x1={320} top={(x) => 346 - Math.sin(((x - 190) / 136) * Math.PI) * 22} bottom={() => 352} dx={14} dy={9} line={1.3} tones={[C.soilD, C.bark]} draw={(x, y, r) => disc(x, y, 6.4 + r(), 6.2 + r()) + kernel(x - 2, y - 2.4, 5, 2.2, -0.7)} />
    </>
  );
}

export function SunflowerOil() {
  const petals = (n: number, r0: number, l: number, w: number, off: number, fill: string) =>
    Array.from({ length: n }, (_, i) => (
      <path key={i} transform={`rotate(${(i / n) * 360 + off})`} d={`M${r0} 0C${r0 + l * 0.3} ${-w} ${r0 + l * 0.75} ${-w * 0.8} ${r0 + l} 0C${r0 + l * 0.75} ${w * 0.8} ${r0 + l * 0.3} ${w} ${r0} 0Z`} fill={fill} stroke={C.ink} strokeWidth={2} strokeLinejoin="round" />
    ));
  let seeds = '';
  for (let i = 4; i < 190; i++) {
    const a = i * 2.39996, r = 5.7 * Math.sqrt(i);
    seeds += kernel(Math.cos(a) * r, Math.sin(a) * r, 9, 4.4, a);
  }
  return (
    <>
      {wood(306)}
      <Stem d="M190 180C200 260 180 330 176 380" w={14} fill={C.limeD} />
      <Leaf x={186} y={300} len={190} w={60} rot={150} bend={-20} />
      <g transform="translate(168 162)">
        {petals(20, 70, 104, 21, 9, C.yellowD)}
        {petals(20, 66, 100, 20, 0, C.yellow)}
        <path d={Array.from({ length: 20 }, (_, i) => { const a = (i / 20) * Math.PI * 2; return cut(Math.cos(a) * 84, Math.sin(a) * 84, Math.cos(a + 0.03) * 112, Math.sin(a + 0.03) * 112, Math.cos(a) * 146, Math.sin(a) * 146, 1.8); }).join('')} fill={C.amber} />
        <circle r={82} fill={C.bark} stroke={C.ink} strokeWidth={2.4} />
        <path d={seeds} fill={C.soil} stroke={C.ink} strokeWidth={1.2} />
        <circle r={22} fill={C.limeD} opacity={0.55} />
        <path d={crescent(0, 0, 82, 82, 0, 0.98, 74, 16)} fill={C.ink} opacity={0.5} />
      </g>
      <Bottle id="sunflower" x={392} oil={C.yellow} shade={C.gold} light={C.white} cap={C.yellowD}>
        <path d="M-70 208L70 208L70 296L-70 296Z" fill={C.leafD} stroke={C.ink} strokeWidth={2} />
        <g transform="translate(0 252) scale(0.27)">{petals(14, 52, 86, 26, 0, C.yellow)}<circle r={56} fill={C.bark} stroke={C.ink} strokeWidth={5} /></g>
        <Cuts d={[cut(-70, 216, 0, 218, 70, 216, 1.4), cut(-70, 288, 0, 290, 70, 288, 1.4)]} fill={C.lime} />
      </Bottle>
      <path d={[[262, 336, 0.3], [286, 346, -0.4], [244, 350, 1], [308, 334, 0.8]].map(([x, y, a]) => kernel(x, y, 22, 10, a)).join('')} fill={C.steelD} stroke={C.ink} strokeWidth={1.6} />
      <path d={[[262, 336, 0.3], [286, 346, -0.4], [244, 350, 1], [308, 334, 0.8]].map(([x, y, a]) => kernel(x, y, 17, 2, a)).join('')} fill={C.cream} />
    </>
  );
}

export function Ghee() {
  return (
    <>
      {wood(290)}
      <Body id="jar" d="M66 116C52 132 46 150 46 176L46 330C46 356 304 356 304 330L304 176C304 150 298 132 284 116Z" fill={C.glass}>
        <path d="M30 172C70 160 110 182 170 170C230 160 270 178 320 168L320 370L30 370Z" fill={C.gold} />
        <path d="M30 172C70 160 110 182 170 170C230 160 270 178 320 168L320 196C270 204 220 190 170 200C120 208 70 190 30 200Z" fill={C.yellowL} />
        <path d="M250 110C274 160 272 260 262 360L330 360L330 110Z" fill={C.amber} opacity={0.85} />
        <Cuts d={[...hatch(5, 296, 176, 300, 260, 288, 340, -12, 3, 2.6), cut(60, 344, 170, 362, 290, 344, 3)]} />
        <path d={[[96, 236], [118, 262], [150, 232], [176, 282], [206, 246], [132, 306], [224, 300], [90, 296], [190, 216], [162, 318], [240, 226]].map(([x, y]) => kernel(x, y, 12, 5, 0.5) + kernel(x + 16, y + 11, 8, 4, -0.4)).join('')} fill={C.yellowL} />
        <Cuts d={[cut(66, 150, 58, 230, 70, 320, 7), cut(84, 150, 78, 200, 82, 240, 3)]} fill={C.white} o={0.95} />
      </Body>
      <path d="M58 98C58 82 292 82 292 98L292 116C292 132 58 132 58 116Z" fill={C.glass} stroke={C.ink} strokeWidth={2.4} />
      <ellipse cx={175} cy={98} rx={117} ry={15} fill={C.steelL} stroke={C.ink} strokeWidth={2.4} />
      <Cuts d={[cut(70, 118, 175, 134, 284, 116, 2.4)]} />
      {/* Spoon lifting ghee */}
      <path d="M470 -14L330 142" stroke={C.ink} strokeWidth={17} strokeLinecap="round" /><path d="M470 -14L330 142" stroke={C.straw} strokeWidth={11} strokeLinecap="round" />
      <Cuts d={[cut(462, 2, 400, 70, 336, 142, 2)]} />
      <path d="M282 158C300 120 352 112 372 136C392 164 370 208 336 220C300 228 268 196 282 158Z" fill={C.straw} stroke={C.ink} strokeWidth={2.4} />
      <path d="M294 162C308 134 346 126 360 144C376 166 358 198 334 206C306 212 284 190 294 162Z" fill={C.yellowL} stroke={C.ink} strokeWidth={1.8} />
      <path d="M318 210C314 236 322 252 318 280C318 294 336 294 336 280C334 250 342 236 340 204Z" fill={C.gold} stroke={C.ink} strokeWidth={2} />
      <Cuts d={[crescent(328, 168, 34, 38, 20, 0.92, 60, 4), crescent(328, 168, 34, 38, 20, 0.72, 44, 2.4)]} fill={C.amber} o={1} />
      {/* Brass bowl */}
      <Body id="gheebowl" d="M262 286C266 336 306 366 372 366C438 366 478 336 482 286Z" fill={C.straw}>
        <path d="M430 280C450 320 430 360 380 370L490 370L490 280Z" fill={C.amber} />
        <Cuts d={[...hatch(4, 268, 306, 372, 330, 478, 306, 0, 13, 1.8)]} />
        <Cuts d={[cut(276, 300, 286, 330, 312, 346, 5)]} fill={C.yellowL} o={1} />
      </Body>
      <ellipse cx={372} cy={286} rx={110} ry={22} fill={C.gold} stroke={C.ink} strokeWidth={2.4} />
      <ellipse cx={372} cy={287} rx={94} ry={15} fill={C.yellowL} stroke={C.ink} strokeWidth={1.6} />
      <Cuts d={[cut(300, 290, 330, 298, 356, 292, 2), cut(380, 292, 410, 298, 446, 288, 2), cut(306, 284, 326, 278, 350, 280, 1.8)]} fill={C.amber} o={1} />
    </>
  );
}

export function Paneer() {
  const block = (id: string, x: number, y: number, w: number, h: number, dx: number, dy: number, seed: number) => {
    const holes: string[] = [], side: string[] = [];
    let s = seed;
    const n = () => (s = (s * 73 + 41) % 997) / 997;
    for (let i = 0; i < Math.round((w * h) / 620); i++) holes.push(kernel(x + 10 + n() * (w - 20), y + 8 + n() * (h - 16), 5 + n() * 8, 2 + n() * 2.4, n() * 2 - 1));
    for (let i = 0; i < Math.round((dx * h) / 700); i++) { const u = n(); side.push(kernel(x + w + 6 + u * (dx - 12), y - u * dy + 10 + n() * (h - 20), 6, 2.6, -0.5)); }
    return (
      <g key={id} strokeLinejoin="round">
        <path d={`M${x} ${y}L${x + dx} ${y - dy}L${x + w + dx} ${y - dy}L${x + w} ${y}Z`} fill={C.white} stroke={C.ink} strokeWidth={2.2} />
        <path d={`M${x} ${y}H${x + w}V${y + h}H${x}Z`} fill={C.cream} stroke={C.ink} strokeWidth={2.2} />
        <path d={`M${x + w} ${y}l${dx} ${-dy}v${h}l${-dx} ${dy}Z`} fill={C.tanL} stroke={C.ink} strokeWidth={2.2} />
        <path d={holes.join('')} fill={C.husk} stroke={C.ink} strokeWidth={0.8} />
        <Cuts d={side} o={0.55} />
        <Cuts d={[...hatch(4, x + w + 8, y + h - 14, x + w + dx * 0.5, y + h - dy * 0.5 - 12, x + w + dx - 4, y + h - dy - 12, 0, -9, 1.8), cut(x + 14, y + 12, x + w * 0.4, y + 7, x + w * 0.7, y + 11, 1.8), cut(x + dx * 0.6, y - dy * 0.6, x + w * 0.5 + dx * 0.6, y - dy * 0.6 - 3, x + w * 0.8 + dx * 0.6, y - dy * 0.6, 1.4)]} o={0.5} />
      </g>
    );
  };
  return (
    <>
      {/* Muslin */}
      <path d="M-10 250C60 220 120 250 190 236C280 220 380 214 490 244V370H-10Z" fill={C.steelL} stroke={C.ink} strokeWidth={2.2} />
      <Cuts d={[cut(0, 268, 60, 246, 130, 262, 3), cut(10, 330, 120, 300, 230, 346, 3), cut(300, 350, 390, 316, 480, 330, 3), cut(380, 260, 430, 250, 480, 266, 3), cut(330, 334, 400, 300, 478, 306, 2)]} fill={C.steelD} />
      {block('a', 34, 84, 236, 200, 92, 52, 7)}
      {block('b', 296, 196, 104, 100, 44, 26, 19)}
      {block('c', 200, 258, 96, 88, 40, 24, 43)}
      {block('d', 332, 296, 92, 84, 38, 22, 83)}
      <Leaf x={92} y={330} len={110} w={32} rot={-22} bend={12} veins={5} />
      <Leaf x={96} y={332} len={92} w={28} rot={-78} bend={-10} veins={5} skin={FRESH} />
      <Leaf x={92} y={334} len={96} w={28} rot={206} bend={10} veins={5} />
    </>
  );
}

export function Yogurt() {
  return (
    <>
      {wood(300)}
      <Body id="pot" d="M58 116C20 176 26 300 110 344C170 366 290 366 350 344C434 300 440 176 402 116Z" fill={C.orange}>
        <path d="M330 100C392 180 384 300 300 370L460 370L460 100Z" fill={C.orangeD} />
        <Cuts d={[...hatch(6, 34, 170, 230, 206, 428, 170, 3, 24, 2), cut(110, 336, 230, 366, 350, 336, 3), ...hatch(4, 414, 170, 420, 250, 372, 320, -12, 4, 3)]} o={0.7} />
        <path d={Array.from({ length: 21 }, (_, i) => kernel(48 + i * 18.4, 150 + Math.sin((i / 20) * Math.PI) * 18, 15, 4.5, i % 2 ? 1.1 : -1.1)).join('')} fill={C.cream} />
        <Cuts d={[cut(64, 176, 50, 250, 96, 318, 9), cut(84, 180, 74, 230, 96, 280, 4)]} fill={C.orangeL} o={1} />
      </Body>
      {/* Drips over the rim */}
      <ellipse cx={230} cy={104} rx={190} ry={46} fill={C.orangeD} stroke={C.ink} strokeWidth={2.4} />
      <ellipse cx={230} cy={100} rx={174} ry={37} fill={C.white} stroke={C.ink} strokeWidth={2} />
      <path d="M120 128C126 150 122 166 130 178C138 188 150 180 148 166C146 152 152 146 156 134Z" fill={C.white} stroke={C.ink} strokeWidth={2} strokeLinejoin="round" />
      <path d="M182 100C210 72 292 66 330 92C340 112 300 126 258 124C222 124 184 118 182 100Z" fill={C.cream} stroke={C.ink} strokeWidth={1.8} />
      <Cuts d={[cut(76, 104, 130, 126, 220, 130, 2.6), cut(200, 100, 240, 116, 316, 98, 2.4), cut(214, 92, 252, 78, 300, 86, 2), cut(330, 118, 366, 112, 392, 98, 2.4), cut(96, 92, 130, 78, 176, 76, 2)]} fill={C.steelD} />
      {/* Wooden spoon */}
      <path d="M298 92L418 -20L436 -4L318 104Z" fill={C.tan} stroke={C.ink} strokeWidth={2.4} strokeLinejoin="round" />
      <Cuts d={[cut(306, 94, 370, 34, 426, -14, 2.4)]} fill={C.soilD} />
      <path d="M232 96C246 78 286 74 318 92C322 108 296 118 264 116C240 114 228 106 232 96Z" fill={C.tan} stroke={C.ink} strokeWidth={2.2} />
      <path d="M244 94C258 82 286 82 306 94C304 104 284 108 264 106C250 104 242 100 244 94Z" fill={C.white} stroke={C.ink} strokeWidth={1.6} />
    </>
  );
}

/** Anything we have no plate for. */
export function Sprig() {
  return (
    <>
      <Stem d="M40 380C130 260 210 170 400 -20" w={9} fill={C.limeD} />
      <Leaf x={110} y={286} len={210} w={56} rot={22} bend={26} />
      <Leaf x={124} y={268} len={190} w={54} rot={-118} bend={-24} skin={FRESH} />
      <Leaf x={196} y={186} len={240} w={62} rot={14} bend={30} skin={FRESH} />
      <Leaf x={214} y={170} len={190} w={52} rot={-126} bend={-20} />
      <Leaf x={300} y={82} len={200} w={52} rot={8} bend={24} />
      <Leaf x={318} y={64} len={150} w={42} rot={-134} bend={-16} skin={FRESH} />
      <Round x={90} y={356} rx={60} skin={[C.gold, C.amber, C.yellowL]} />
      <Round x={196} y={372} rx={52} skin={[C.yellow, C.gold, C.yellowL]} />
    </>
  );
}
