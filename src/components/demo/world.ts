/* The demo in 3D: the same story as scene.ts, on a country you can turn. Everything is built from simple
   shapes here, so there are no models to download. Loaded only when the device can draw it. */
import {
  AdditiveBlending, AmbientLight, BoxGeometry, BufferGeometry, CanvasTexture, Color, ConeGeometry, CylinderGeometry, DirectionalLight, DoubleSide,
  ExtrudeGeometry, Float32BufferAttribute, Group, HemisphereLight, IcosahedronGeometry, InstancedBufferAttribute, InstancedBufferGeometry, InstancedMesh,
  LineBasicMaterial, LineLoop, Mesh, MeshBasicMaterial, MeshLambertMaterial, Object3D, PerspectiveCamera, Plane, PlaneGeometry, Points, PointsMaterial,
  Raycaster, Scene as World, ShaderMaterial, Shape, SphereGeometry, Vector2, Vector3, WebGLRenderer, type Material
} from 'three';
import { MAP_RINGS } from '../../data/bangladeshMap';
import { STOPS, along, at, type Pt, type StopId } from '../network/geo';
import { CHAPTERS, FEEDERS, RIVER_PTS, ROAD, ROUTE, pillarHeight, plant, smoothstep, type Live, type Pin, type Scene } from './scene';

const X = (u: number) => (u - 350) / 100;
const Z = (v: number) => (v - 487) / 100;
const FOV = 32, HALF = Math.tan((FOV * Math.PI) / 360);
const FARM = ROAD[0], SHOP = ROAD[ROAD.length - 1];
const LABELS: [StopId, 'l' | 'r' | 'b'][] = [['bogura', 'b'], ['jamuna', 'l'], ['tangail', 'r'], ['dhaka', 'b']];
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Where the camera looks for a chapter, from which side, and how much it has to fit in. */
interface Shot { x: number; y: number; z: number; az: number; pol: number; w: number; h: number }
const SHOTS: Shot[] = [
  { x: 0.35, y: 0, z: 0.35, az: -0.16, pol: 0.74, w: 8.1, h: 8.6 },
  { x: X(FARM[0]) - 0.62, y: 0.33, z: Z(FARM[1]) + 0.02, az: -0.42, pol: 1.08, w: 2.2, h: 1.75 },
  { x: X(SHOP[0]) + 0.62, y: 0.3, z: Z(SHOP[1]) + 0.1, az: 0.38, pol: 1.12, w: 2.2, h: 1.6 },
  { x: (X(FARM[0]) + X(SHOP[0])) / 2 + 0.12, y: 0, z: (Z(FARM[1]) + Z(SHOP[1])) / 2, az: -0.3, pol: 0.82, w: 3.1, h: 2.3 },
  { x: (X(FARM[0]) + X(SHOP[0])) / 2 + 0.12, y: 0, z: (Z(FARM[1]) + Z(SHOP[1])) / 2, az: 0.24, pol: 0.88, w: 3.1, h: 2.3 },
  { x: 0.2, y: 0, z: 0.5, az: 0.4, pol: 0.82, w: 8.8, h: 8.8 }
];

export interface Extra {
  /** The browser took the graphics away. */
  onLost?: () => void;
  /** The device cannot keep up; the page should go back to the flat map. */
  onSlow?: () => void;
  /** The first picture is up. */
  onReady?: () => void;
}

export function runWorld(canvas: HTMLCanvasElement, box: HTMLElement, live: Live, pins: Set<Pin>, still: boolean, { onLost, onSlow, onReady }: Extra = {}): Scene {
  const token = (name: string) => new Color(getComputedStyle(box).getPropertyValue(name).trim());
  const ink = token('--ink'), leaf = token('--leaf'), grain = token('--grain'), chili = token('--chili'), river = token('--river'), land = token('--land'), shore = token('--shore');
  const small = box.clientWidth < 700;
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = !small;
  const world = new World(), camera = new PerspectiveCamera(FOV, 1, 0.1, 80);
  const trash: { dispose(): void }[] = [renderer];
  const keep = <T extends { dispose(): void }>(x: T) => { trash.push(x); return x; };
  const paint = (c: Color | string, more: ConstructorParameters<typeof MeshLambertMaterial>[0] = {}) => keep(new MeshLambertMaterial({ color: c, flatShading: true, ...more }));

  /* ---------- Light ---------- */
  world.add(new AmbientLight(0xffffff, 0.55), new HemisphereLight(0xd8fff0, 0x06281b, 1.1));
  const sun = new DirectionalLight(0xfff3d6, 2.1);
  sun.castShadow = !small;
  sun.shadow.mapSize.set(1536, 1536);
  sun.shadow.bias = -0.0012;
  sun.shadow.normalBias = 0.01;
  world.add(sun, sun.target);

  /* ---------- Small helpers for building things ---------- */
  const unit = keep(new BoxGeometry(1, 1, 1));
  const block = (to: Object3D, m: Material, w: number, h: number, d: number, x: number, y: number, z: number) => {
    const b = new Mesh(unit, m);
    b.scale.set(w, h, d);
    b.position.set(x, y, z);
    b.castShadow = b.receiveShadow = true;
    to.add(b);
    return b;
  };
  const solid = (to: Object3D, g: BufferGeometry, m: Material, x: number, y: number, z: number) => {
    const b = new Mesh(keep(g), m);
    b.position.set(x, y, z);
    b.castShadow = true;
    to.add(b);
    return b;
  };
  /** A flat band along a line on the ground; uv.x runs from 0 at its start to 1 at its end. */
  const band = (pts: Pt[], width: number, y: number, m: Material) => {
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    let run = 0;
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const nx = (-(b[1] - a[1]) / l) * width * 0.5, nz = ((b[0] - a[0]) / l) * width * 0.5;
      if (i) run += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]);
      pos.push(X(p[0]) + nx, y, Z(p[1]) + nz, X(p[0]) - nx, y, Z(p[1]) - nz);
      uv.push(run, 0, run, 1);
      if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
    });
    for (let i = 0; i < uv.length; i += 2) uv[i] /= run;
    const g = keep(new BufferGeometry());
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    const mesh = new Mesh(g, m);
    world.add(mesh);
    return mesh;
  };

  /* ---------- The country ---------- */
  const earth = new Group();
  world.add(earth);
  const top = keep(new MeshLambertMaterial({ color: land.clone().multiplyScalar(1.15) })), side = keep(new MeshLambertMaterial({ color: leaf.clone().multiplyScalar(0.42), emissive: leaf, emissiveIntensity: 0.1 }));
  const rim = keep(new LineBasicMaterial({ color: leaf, transparent: true }));
  for (const ring of MAP_RINGS) {
    const shape = new Shape(ring.map(([u, v]) => new Vector2(X(u), -Z(v))));
    const g = keep(new ExtrudeGeometry(shape, { depth: 0.2, bevelEnabled: false }));
    g.rotateX(-Math.PI / 2).translate(0, -0.2, 0);
    const m = new Mesh(g, [top, side]);
    m.receiveShadow = true;
    earth.add(m);
    const line = keep(new BufferGeometry());
    line.setAttribute('position', new Float32BufferAttribute(ring.flatMap(([u, v]) => [X(u), 0.004, Z(v)]), 3));
    earth.add(new LineLoop(line, rim));
  }
  /** A round, soft spot of light. */
  const spot = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d')!, r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, 'rgba(255,255,255,1)');
    r.addColorStop(0.4, 'rgba(255,255,255,.35)');
    r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 128, 128);
    return keep(new CanvasTexture(c));
  })();
  const glowMat = keep(new MeshBasicMaterial({ map: spot, color: leaf, transparent: true, opacity: 0.3, depthWrite: false, blending: AdditiveBlending }));
  const flat = keep(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
  const glow = new Mesh(flat, glowMat);
  glow.scale.set(15, 1, 17);
  glow.position.y = -0.5;
  world.add(glow);

  const water = keep(new MeshBasicMaterial({ color: river.clone().multiplyScalar(0.55), transparent: true, opacity: 0.75, side: DoubleSide }));
  RIVER_PTS.forEach((r) => band(r, 0.055, 0.006, water));
  const lane = keep(new MeshBasicMaterial({ color: ink, transparent: true, opacity: 0.25, side: DoubleSide }));
  FEEDERS.forEach((f) => band(f.route.pts, 0.014, 0.009, lane));

  const road = keep(new ShaderMaterial({
    transparent: true, side: DoubleSide,
    uniforms: { done: { value: 0 }, on: { value: 0 }, tone: { value: leaf.clone() }, ink: { value: ink }, dashes: { value: 38 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 vUv; uniform float done, on, dashes; uniform vec3 tone, ink;
      void main(){
        float mid = abs(vUv.y - .5) * 2., dash = step(.45, fract(vUv.x * dashes)) * step(mid, .22);
        vec3 tar = vec3(.10, .15, .14);
        vec4 idle = vec4(mix(tar, ink, dash * .75), .95 * smoothstep(1., .88, mid));
        vec4 lit = vec4(tone, smoothstep(1., .5, mid));
        gl_FragColor = mix(idle, lit, step(vUv.x, done) * on);
        #include <colorspace_fragment>
      }`
  }));
  band(ROAD, 0.075, 0.012, road);

  /* ---------- The crop: thousands of blades that fly in, sway, and lean away from the pointer ---------- */
  const sown = plant(small ? 2600 : 6000).filter((g) => !ROAD.some(([u, v]) => (u - g.u) ** 2 + (v - g.v) ** 2 < 36));
  // Every second one first, so that drawing only half still covers the whole country.
  const grains = [...sown.filter((_, i) => i % 2 === 0), ...sown.filter((_, i) => i % 2)];
  const blade = keep(new ConeGeometry(0.0135, 0.1, 4, 2).translate(0, 0.05, 0));
  const field = keep(new InstancedBufferGeometry());
  field.index = blade.index;
  field.setAttribute('position', blade.getAttribute('position'));
  const fill = (n: number, f: (g: (typeof grains)[number]) => number[]) => new InstancedBufferAttribute(new Float32Array(grains.flatMap(f)), n);
  field.setAttribute('home', fill(2, (g) => [X(g.u), Z(g.v)]));
  field.setAttribute('from', fill(3, () => [(Math.random() - 0.5) * 17, 0.6 + Math.random() * 5, (Math.random() - 0.5) * 12]));
  const pale = new Color(0xcbe9da), gold = grain;
  field.setAttribute('tone', fill(3, (g) => (g.colour === 0 ? leaf : g.colour === 1 ? pale : gold).toArray()));
  field.setAttribute('nature', fill(4, (g) => [g.seed, g.size * (g.edge ? 1.25 : 1), g.delay, g.edge ? 1 : 0]));
  const crop = keep(new ShaderMaterial({
    transparent: true,
    uniforms: { time: { value: 0 }, poke: { value: new Vector3() }, push: { value: 0 }, tap: { value: new Vector3() }, age: { value: 9 }, still: { value: still ? 1 : 0 }, slim: { value: 0 }, clear: { value: [new Vector3(), new Vector3()] } },
    vertexShader: `attribute vec2 home; attribute vec3 from, tone; attribute vec4 nature;
      uniform float time, push, age, still, slim; uniform vec3 clear[2]; uniform vec3 poke, tap; varying vec3 vTone;
      void main(){
        float a = mix(smoothstep(0., 1., (time - .25 - nature.z) / 1.5), 1., still), y = position.y * 10.;
        vec3 p = position * vec3(nature.y, nature.y * (.75 + .5 * fract(nature.x * 7.3)), nature.y);
        float spin = (1. - a) * (nature.x + time * 2.);
        p.xy = mat2(cos(spin), -sin(spin), sin(spin), cos(spin)) * p.xy;
        p *= mix(vec3(1.), vec3(.62, .58, .62), slim) * smoothstep(clear[0].z, clear[0].z + .06, distance(home, clear[0].xy)) * smoothstep(clear[1].z, clear[1].z + .06, distance(home, clear[1].xy));
        vec2 lean = vec2(sin(time * 1.1 + home.x * 1.7 + home.y), cos(time * .8 + home.y * 1.9)) * .018 * (1. - still);
        vec2 off = home - poke.xz; float d = length(off) + .001;
        lean += off / d * push * mix(.13, .05, slim) * exp(-d * d * 3.2);
        float wave = age < 4. ? exp(-pow((distance(home, tap.xz) - age * 2.6) * 3.4, 2.)) * exp(-age * 1.1) : 0.;
        p.xz += lean * y * y * a;
        vec3 at = mix(from + vec3(sin(time * .6 + nature.x), cos(time * .5 + nature.x * 2.), 0.) * .35, vec3(home.x, 0., home.y), a);
        at.y += wave * .24;
        float gust = (1. - still) * smoothstep(.35, 0., abs(home.x + home.y * .35 - (mod(time * 1.15, 13.) - 5.5)));
        vTone = tone * (.32 + .75 * y) * (1. + nature.w * .35 + gust * .75 + wave * 1.6);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(at + p, 1.);
      }`,
    fragmentShader: `varying vec3 vTone; void main(){ gl_FragColor = vec4(vTone, 1.);
      #include <colorspace_fragment>
    }`
  }));
  const blades = new Mesh(field, crop);
  blades.frustumCulled = false;
  world.add(blades);

  /* ---------- People, plants, buildings ---------- */
  const skin = paint('#8d5a3b'), white = paint(ink), wood = paint('#b45309'), darkWood = paint('#78350f'), green = paint(leaf), red = paint('#dc2626', { flatShading: false }), slate = paint('#33524a'), soil = paint('#4a3222'), tin = paint('#94a3b8'), glass = paint('#0b2a20'), goldM = paint('#f5b301', { emissive: '#7a4d00', emissiveIntensity: 0.6 });
  const person = (to: Object3D, shirt: Material, x: number, z: number, turn: number, hat = false) => {
    const g = new Group();
    solid(g, new CylinderGeometry(0.026, 0.044, 0.15, 7), shirt, 0, 0.12, 0);
    block(g, darkWood, 0.022, 0.06, 0.022, -0.017, 0.03, 0);
    block(g, darkWood, 0.022, 0.06, 0.022, 0.017, 0.03, 0);
    solid(g, new SphereGeometry(0.03, 10, 8), skin, 0, 0.222, 0);
    const arm = block(g, skin, 0.1, 0.018, 0.018, 0.06, 0.165, 0.01);
    if (hat) solid(g, new ConeGeometry(0.066, 0.042, 9), paint('#eab308'), 0, 0.254, 0);
    g.position.set(x, 0, z);
    g.rotation.y = turn;
    to.add(g);
    return arm;
  };
  const dummy = new Object3D();
  const many = (to: Object3D, g: BufferGeometry, m: Material, places: [number, number, number, number?][]) => {
    const mesh = new InstancedMesh(keep(g), m, places.length);
    places.forEach(([x, y, z, s = 1], i) => {
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, (i * 1.7) % 6, 0);
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    to.add(mesh);
    trash.push(mesh);
    return mesh;
  };

  // The field near Bogura
  const farm = new Group();
  farm.position.set(X(FARM[0]), 0.012, Z(FARM[1]));
  world.add(farm);
  block(farm, soil, 1.02, 0.03, 0.86, -0.72, 0.012, 0.02);
  const plants: [number, number, number, number?][] = [], fruit: typeof plants = [], stakes: typeof plants = [];
  for (let r = 0; r < 5; r++)
    for (let c = 0; c < 7; c++) {
      const x = -1.14 + c * 0.14, z = -0.31 + r * 0.165;
      stakes.push([x, 0.1, z]);
      plants.push([x, 0.075, z, 0.92 + ((r * 3 + c) % 4) * 0.08], [x + 0.008, 0.135, z, 0.68]);
      for (let k = 0; k < 4; k++) fruit.push([x + Math.cos(k * 1.7 + c) * 0.042, 0.06 + k * 0.027, z + Math.sin(k * 1.7 + c) * 0.042, 0.85 + (k % 2) * 0.3]);
    }
  many(farm, new CylinderGeometry(0.004, 0.004, 0.2, 5), wood, stakes);
  many(farm, new IcosahedronGeometry(0.048, 0), paint('#16a34a'), plants);
  many(farm, new SphereGeometry(0.017, 9, 7), red, fruit);
  const arm = person(farm, white, -0.13, 0.3, 0.5, true);
  block(farm, paint('#a16207'), 0.27, 0.17, 0.2, -1.05, 0.09, -0.56);
  block(farm, darkWood, 0.06, 0.11, 0.01, -1.02, 0.062, -0.456);
  for (const s of [-1, 1]) block(farm, tin, 0.31, 0.012, 0.16, -1.05, 0.212, -0.56 + s * 0.062).rotation.x = s * 0.62;
  const treeAt = (to: Object3D, x: number, z: number, s: number) => {
    solid(to, new CylinderGeometry(0.012 * s, 0.018 * s, 0.17 * s, 6), darkWood, x, 0.085 * s, z);
    solid(to, new IcosahedronGeometry(0.1 * s, 1), green, x, 0.23 * s, z);
    solid(to, new IcosahedronGeometry(0.07 * s, 1), paint('#15803d'), x + 0.06 * s, 0.17 * s, z + 0.03 * s);
  };
  treeAt(farm, -0.72, -0.58, 1);
  treeAt(farm, -0.45, -0.6, 0.75);
  treeAt(farm, -1.33, -0.2, 0.85);
  const coinShape = new CylinderGeometry(0.038, 0.038, 0.0125, 18);
  const pile = many(farm, coinShape.clone(), goldM, Array.from({ length: 20 }, (_, i) => [-0.05 + Math.sin(i * 2.1) * 0.003, 0.012 + i * 0.0145, 0.42] as [number, number, number]));

  // The shop in Dhaka
  const shop = new Group();
  shop.position.set(X(SHOP[0]), 0.012, Z(SHOP[1]));
  world.add(shop);
  block(shop, paint('#1d3b32'), 1.24, 0.016, 0.98, 0.66, 0.004, 0.06);
  block(shop, wood, 0.6, 0.13, 0.15, 0.5, 0.076, -0.06);
  block(shop, darkWood, 0.64, 0.016, 0.19, 0.5, 0.147, -0.06);
  block(shop, slate, 0.66, 0.42, 0.03, 0.5, 0.21, -0.34);
  for (const x of [0.19, 0.81]) block(shop, darkWood, 0.018, 0.4, 0.018, x, 0.2, 0.05);
  for (let i = 0; i < 7; i++) block(shop, i % 2 ? white : green, 0.1, 0.012, 0.46, 0.2 + i * 0.1, 0.435, -0.12).rotation.x = 0.2;
  block(shop, green, 0.46, 0.085, 0.02, 0.5, 0.535, -0.3);
  many(shop, new SphereGeometry(0.021, 9, 7), red, Array.from({ length: 18 }, (_, i) => [0.27 + (i % 9) * 0.055, 0.172, -0.095 + Math.floor(i / 9) * 0.055] as [number, number, number]));
  person(shop, paint('#0ea5e9'), 0.5, -0.2, 0.2);
  const lit = paint('#fde68a', { emissive: '#f59e0b', emissiveIntensity: 0.9 });
  [[0.02, -0.42, 0.62], [0.3, -0.56, 0.86], [0.62, -0.58, 0.52], [0.95, -0.5, 1.0], [1.2, -0.38, 0.68]].forEach(([x, z, h], i) => {
    block(shop, i % 2 ? paint('#24443a') : paint('#1c3a30'), 0.22, h, 0.18, x, h / 2, z);
    for (let k = 0; k < 6; k++) if ((k * 7 + i) % 3) block(shop, lit, 0.032, 0.04, 0.004, x - 0.05 + (k % 2) * 0.1, h - 0.1 - Math.floor(k / 2) * 0.13, z + 0.092);
  });

  // Crates: 20 kilos each, five to a row, dropped one by one
  const PLACES = Array.from({ length: 20 }, (_, i) => ({ x: 0.3 + (i % 5) * 0.165, y: 0.016 + Math.floor(i / 10) * 0.098, z: 0.42 - Math.floor((i % 10) / 5) * 0.135, up: 0, v: 0, on: false }));
  const crates = many(shop, new BoxGeometry(0.148, 0.075, 0.112), paint('#d97706'), PLACES.map(() => [0, 0, 0, 0] as [number, number, number, number]));
  const load = many(shop, new SphereGeometry(0.024, 9, 7), red, PLACES.flatMap(() => Array.from({ length: 6 }, () => [0, 0, 0, 0] as [number, number, number, number])));
  let stacked = -1;
  const stack = (dt: number) => {
    let moving = false;
    PLACES.forEach((p, i) => {
      const on = i < live.crates;
      if (on && !p.on) { p.up = still ? 0 : 0.7 + (i % 5) * 0.09; p.v = 0; }
      p.on = on;
      if (on && (p.up > 0 || p.v)) {
        p.v -= 5.2 * dt;
        p.up += p.v * dt;
        if (p.up <= 0) { p.up = 0; p.v = p.v < -0.35 ? -p.v * 0.32 : 0; }
        moving = true;
      }
    });
    if (!moving && stacked === live.crates) return;
    stacked = live.crates;
    dummy.rotation.set(0, 0, 0);
    PLACES.forEach((p, i) => {
      dummy.scale.setScalar(p.on ? 1 : 0);
      dummy.position.set(p.x, p.y + 0.037 + p.up, p.z);
      dummy.updateMatrix();
      crates.setMatrixAt(i, dummy.matrix);
      for (let k = 0; k < 6; k++) {
        dummy.position.set(p.x - 0.046 + (k % 3) * 0.046, p.y + 0.076 + p.up, p.z - 0.024 + Math.floor(k / 3) * 0.048);
        dummy.updateMatrix();
        load.setMatrixAt(i * 6 + k, dummy.matrix);
      }
    });
    crates.instanceMatrix.needsUpdate = load.instanceMatrix.needsUpdate = true;
  };

  /* ---------- Trucks ---------- */
  // One long, nose towards +x, with a side door on the right that opens.
  const truck = new Group(), cabin = paint(leaf), inside = paint('#7f1d1d', { emissive: '#ef4444', emissiveIntensity: 0 });
  world.add(truck);
  block(truck, glass, 1, 0.05, 0.34, 0, 0.12, 0);
  block(truck, white, 0.68, 0.02, 0.38, -0.16, 0.16, 0);
  block(truck, white, 0.68, 0.02, 0.4, -0.16, 0.56, 0);
  block(truck, white, 0.68, 0.4, 0.02, -0.16, 0.36, -0.19);
  block(truck, white, 0.02, 0.4, 0.38, -0.49, 0.36, 0);
  block(truck, white, 0.02, 0.4, 0.38, 0.17, 0.36, 0);
  block(truck, white, 0.16, 0.4, 0.02, -0.42, 0.36, 0.19);
  block(truck, white, 0.18, 0.4, 0.02, 0.09, 0.36, 0.19);
  block(truck, inside, 0.6, 0.36, 0.01, -0.16, 0.36, -0.17);
  for (let i = 0; i < 4; i++) block(truck, wood, 0.12, 0.09, 0.14, -0.26 + (i % 2) * 0.14, 0.22 + Math.floor(i / 2) * 0.13, 0.04);
  many(truck, new SphereGeometry(0.028, 8, 6), red, Array.from({ length: 12 }, (_, i) => [-0.3 + (i % 3) * 0.04 + (Math.floor(i / 3) % 2) * 0.14, 0.275 + Math.floor(i / 6) * 0.13, 0.04] as [number, number, number]));
  const door = new Group();
  door.position.set(-0.34, 0.36, 0.19);
  block(door, white, 0.34, 0.4, 0.02, 0.17, 0, 0);
  block(door, green, 0.34, 0.06, 0.022, 0.17, -0.08, 0);
  truck.add(door);
  block(truck, green, 0.68, 0.06, 0.022, -0.16, 0.28, -0.19);
  block(truck, tin, 0.08, 0.14, 0.24, 0.2, 0.5, 0);
  block(truck, cabin, 0.25, 0.32, 0.36, 0.36, 0.29, 0);
  block(truck, cabin, 0.06, 0.16, 0.36, 0.5, 0.21, 0);
  block(truck, glass, 0.02, 0.13, 0.31, 0.482, 0.37, 0);
  for (const s of [-1, 1]) {
    block(truck, glass, 0.13, 0.12, 0.012, 0.39, 0.37, s * 0.181);
    block(truck, lit, 0.012, 0.04, 0.06, 0.532, 0.19, s * 0.12);
    for (const x of [-0.36, -0.18, 0.36]) solid(truck, new CylinderGeometry(0.075, 0.075, 0.06, 14).rotateX(Math.PI / 2), glass, x, 0.075, s * 0.17);
  }
  const beam = new Mesh(flat, keep(new MeshBasicMaterial({ map: spot, color: 0xfff1b8, transparent: true, opacity: 0.4, depthWrite: false, blending: AdditiveBlending })));
  beam.scale.set(1, 1, 0.7);
  beam.position.set(0.95, 0.03, 0);
  truck.add(beam);
  // cold air falling out of the open door
  const MIST = 26, puffs = new Float32Array(MIST * 3), mistG = keep(new BufferGeometry());
  mistG.setAttribute('position', new Float32BufferAttribute(puffs, 3));
  const mistM = keep(new PointsMaterial({ map: spot, color: 0xdff6ff, size: 0.12, transparent: true, opacity: 0, depthWrite: false }));
  const mist = new Points(mistG, mistM);
  mist.frustumCulled = false;
  truck.add(mist);

  const others = FEEDERS.map((f) => {
    const g = new Group();
    block(g, white, 0.11, 0.07, 0.06, -0.03, 0.055, 0);
    block(g, green, 0.05, 0.05, 0.055, 0.06, 0.045, 0);
    world.add(g);
    return { g, f };
  });
  const drive = (g: Object3D, route: typeof ROUTE, t: number) => {
    const p = along(route, t), a = along(route, Math.max(0, t - 0.018)), b = along(route, Math.min(1, t + 0.018));
    g.position.set(X(p.x), 0.014, Z(p.y));
    g.rotation.y = -Math.atan2(b.y - a.y, b.x - a.x);
    return p;
  };

  // The money going home
  const COINS = 16, coins = many(world, coinShape, goldM, Array.from({ length: COINS }, () => [0, -9, 0] as [number, number, number]));

  // Light columns over the districts, as tall as what is on sale there
  let columns: Mesh[] = [];
  const pillar = keep(new CylinderGeometry(0.036, 0.05, 1, 12).translate(0, 0.5, 0)), pillarM = keep(new MeshBasicMaterial({ color: leaf, transparent: true, opacity: 0.8 })), pickedM = keep(new MeshBasicMaterial({ color: grain, transparent: true, opacity: 0.95 }));

  /* ---------- Names along the road ---------- */
  const names = LABELS.map(([id, where]) => {
    const el = document.createElement('span');
    el.setAttribute('aria-hidden', 'true');
    el.className = 'absolute left-0 top-0 whitespace-nowrap text-[13px] font-bold sm:text-base [text-shadow:0_0_6px_var(--canvas),0_0_3px_var(--canvas),0_1px_2px_var(--canvas)] will-change-transform';
    canvas.after(el);
    const [u, v] = id === 'bogura' ? FARM : id === 'dhaka' ? SHOP : at(id);
    return { el, id, where, p: new Vector3(X(u), 0.02, Z(v)) };
  });

  /* ---------- The camera ---------- */
  type Eye = { x: number; y: number; z: number; az: number; pol: number; d: number };
  let W = 1, H = 1, floor = 1, shots: Eye[] = [], eye: Eye | null = null, middle = new Vector2();
  let raf = 0, last = 0, clock = 0, seen = true, money = 0, ratio = Math.min(devicePixelRatio || 1, 1.75);
  const hand = { x: 0, y: 0, tx: 0, ty: 0, on: false, down: false, moved: 0, lx: 0, ly: 0, yaw: 0, pitch: 0, spin: 0 };

  const layout = () => {
    W = box.clientWidth || 300;
    H = box.clientHeight || 300;
    const words = box.querySelector<HTMLElement>('[data-words]')!, wide = words.offsetHeight >= H - 2;
    floor = wide ? H : H - words.offsetHeight;
    const r = wide ? { x: W * 0.46, y: 10, w: W * 0.54 - 60, h: H - 20 } : { x: 6, y: 30, w: W - 12, h: floor - 30 };
    middle = new Vector2(r.x + r.w / 2, r.y + r.h / 2);
    shots = SHOTS.map((s) => ({ x: s.x, y: s.y, z: s.z, az: s.az, pol: s.pol, d: Math.max((s.w * H) / r.w, (s.h * H) / r.h) / (2 * HALF) }));
    renderer.setPixelRatio(ratio);
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    // the picture's centre sits beside or above the words
    camera.setViewOffset(W, H, W / 2 - middle.x, H / 2 - middle.y, W, H);
    eye = null;
  };
  const wanted = (): Eye => {
    let c = shots[0];
    for (let j = 1; j < CHAPTERS; j++) {
      const w = smoothstep((live.s - j + 0.25) / 0.4);
      if (!w) break;
      const n = shots[j];
      c = { x: lerp(c.x, n.x, w), y: lerp(c.y, n.y, w), z: lerp(c.z, n.z, w), az: lerp(c.az, n.az, w), pol: lerp(c.pol, n.pol, w), d: Math.exp(lerp(Math.log(c.d), Math.log(n.d), w)) };
    }
    return c;
  };

  const spotOn = new Vector3(), ray = new Raycaster(), ground = new Plane(new Vector3(0, 1, 0), 0);
  const toScreen = (p: Vector3): Pt => {
    spotOn.copy(p).project(camera);
    return [((spotOn.x + 1) / 2) * W, ((1 - spotOn.y) / 2) * H];
  };
  /** The place on the ground under a point of the picture. */
  const under = (x: number, y: number, into: Vector3) => {
    ray.setFromCamera(new Vector2((x / W) * 2 - 1, 1 - (y / H) * 2), camera);
    return ray.ray.intersectPlane(ground, into);
  };

  /* ---------- One frame ---------- */
  let before = live.s, picked = -1;
  const lookAt = new Vector3(), v3 = new Vector3();
  const draw = (now: number) => {
    const dt = Math.min(0.12, Math.max(0.001, (now - last) / 1000)), f = dt * 60;
    last = now;
    clock += dt;
    const s = live.s, scrolled = Math.abs(s - before) > 0.0004;
    before = s;

    const to = wanted(), e = still ? 1 : 1 - Math.pow(0.88, f);
    if (!eye || still) eye = { ...to };
    else for (const k of ['x', 'y', 'z', 'az', 'pol'] as const) eye[k] += (to[k] - eye[k]) * e;
    eye.d *= Math.pow(to.d / eye.d, e);
    // turned by hand; the next scroll brings the view back
    const left = Math.pow(0.93, f); // the same swing at any frame rate
    hand.yaw += hand.spin * (1 - left) / 0.0726;
    hand.spin *= left;
    if (scrolled && !hand.down) { hand.yaw *= Math.pow(0.9, f); hand.pitch *= Math.pow(0.9, f); }
    hand.tx += ((hand.on && !small ? hand.x / W - 0.5 : 0) - hand.tx) * 0.06 * f;
    hand.ty += ((hand.on && !small ? hand.y / H - 0.5 : 0) - hand.ty) * 0.06 * f;
    const whole = 1 - smoothstep((s - 0.3) / 0.4) + smoothstep((s - 4.8) / 0.2);
    const az = eye.az + hand.yaw + hand.tx * -0.22 + (still ? 0 : Math.sin(clock * 0.22) * 0.07), pol = Math.min(1.35, Math.max(0.2, eye.pol + hand.pitch + hand.ty * -0.1));
    camera.position.set(eye.x + eye.d * Math.sin(pol) * Math.sin(az), eye.y + eye.d * Math.cos(pol), eye.z + eye.d * Math.sin(pol) * Math.cos(az));
    camera.lookAt(lookAt.set(eye.x, eye.y, eye.z));
    camera.updateMatrixWorld();

    const span = eye.d * HALF * 1.35;
    sun.position.set(eye.x - span * 1.2, span * 2.4, eye.z + span * 0.5);
    sun.target.position.copy(lookAt);
    if (sun.castShadow) {
      const c = sun.shadow.camera;
      c.left = c.bottom = -span * 1.5; c.right = c.top = span * 1.5; c.near = 0.01; c.far = span * 6;
      c.updateProjectionMatrix();
    }

    /* the country and its crop */
    const rise = still ? 1 : smoothstep((clock - 0.2) / 1.4);
    earth.position.y = (rise - 1) * 0.9;
    rim.opacity = rise;
    glowMat.opacity = rise * 0.3 * (0.35 + whole * 0.65);
    const u = crop.uniforms;
    u.time.value = clock;
    u.age.value += dt;
    u.push.value += ((hand.on && !hand.down ? 1 : 0) - u.push.value) * 0.12 * f;
    if (hand.on && under(hand.x, hand.y, v3)) u.poke.value.lerp(v3, Math.min(1, 0.25 * f));

    /* the farm and the shop grow when the story reaches them */
    const near = (j: number) => smoothstep((s - j + 0.45) / 0.4) * (1 - smoothstep((s - j - 0.6) / 0.35));
    const seen0 = rise * lerp(0.42, 1, near(1)), seen1 = rise * lerp(0.42, 1, near(2));
    farm.scale.setScalar(Math.max(0.001, seen0));
    shop.scale.setScalar(Math.max(0.001, seen1));
    u.slim.value = 1 - whole;
    // no crop grows through the field or the shop
    u.clear.value[0].set(farm.position.x - 0.66 * seen0, farm.position.z - 0.06 * seen0, 0.76 * seen0);
    u.clear.value[1].set(shop.position.x + 0.62 * seen1, shop.position.z, 0.8 * seen1);
    arm.rotation.z = still ? 0.5 : 0.5 + Math.sin(clock * 3) * 0.35 * near(1);
    pile.count = Math.max(1, Math.round(live.price / 4));
    stack(dt);

    /* roads and trucks */
    const onRoad = smoothstep((s - 2.7) / 0.3) * (1 - smoothstep((s - 4.8) / 0.2)), tone = live.hot ? chili : s >= 3.95 && live.paid ? grain : leaf;
    lane.opacity = rise * (0.08 + whole * 0.24);
    const loop = s < 0.75 || s > 4.8, t = loop ? (still ? 0.55 : (clock * 0.09) % 1) : live.t;
    road.uniforms.done.value = loop ? 0 : t;
    road.uniforms.on.value = onRoad;
    road.uniforms.tone.value.lerp(tone, still ? 1 : Math.min(1, 0.15 * f));
    cabin.color.lerp(tone, still ? 1 : Math.min(1, 0.15 * f));
    drive(truck, ROUTE, t);
    // it slips out of sight while it changes from passing traffic to the truck of this story
    const swap = Math.min(1, Math.abs(s - 0.75) / 0.12, Math.abs(s - 4.8) / 0.12);
    truck.scale.setScalar(Math.max(0.001, rise * swap * lerp(0.3, 0.36, 1 - whole)));
    door.rotation.y += ((live.open ? -2.1 : 0) - door.rotation.y) * Math.min(1, 0.12 * f);
    if (still) door.rotation.y = live.open ? -2.1 : 0;
    inside.emissiveIntensity = live.hot ? (still ? 0.9 : 0.7 + Math.sin(clock * 6) * 0.35) : 0;
    mistM.opacity += ((live.open ? 0.5 : 0) - mistM.opacity) * Math.min(1, 0.1 * f);
    mistM.size = 0.05;
    if (mistM.opacity > 0.01) {
      const pos = mistG.getAttribute('position');
      for (let i = 0; i < MIST; i++) {
        const q = (clock * 0.55 + i / MIST) % 1;
        pos.setXYZ(i, -0.18 + Math.sin(i * 5) * 0.13, 0.42 - q * q * 0.36, 0.2 + q * 0.42);
      }
      pos.needsUpdate = true;
    }
    others.forEach(({ g, f: way }) => {
      drive(g, way.route, still ? 0.55 : (clock * way.pace + way.off) % 1);
      g.scale.setScalar(Math.max(0.001, whole * rise));
    });

    money = live.paid && !loop ? (still ? 1 : Math.min(1, money + dt / 2)) : 0;
    for (let i = 0; i < COINS; i++) {
      const q = 1 - smoothstep(Math.max(0, money * 1.35 - i * 0.022));
      const p = along(ROUTE, q);
      dummy.position.set(X(p.x), money && !loop ? 0.06 + (still || q < 0.002 ? i * 0.014 : Math.abs(Math.sin(clock * 7 + i * 0.7)) * 0.13) : -9, Z(p.y));
      dummy.rotation.set(q < 0.002 ? 0 : Math.PI / 2, 0, clock * 4 + i);
      dummy.scale.setScalar(0.9);
      dummy.updateMatrix();
      coins.setMatrixAt(i, dummy.matrix);
    }
    coins.instanceMatrix.needsUpdate = true;

    /* light columns */
    if (columns.length !== live.hubs.length) {
      columns.forEach((c) => world.remove(c));
      columns = live.hubs.map(({ at: [hx, hy] }) => {
        const c = new Mesh(pillar, pillarM);
        c.position.set(X(hx), 0, Z(hy));
        world.add(c);
        return c;
      });
      picked = -1;
    }
    if (picked !== live.hub) { picked = live.hub; columns.forEach((c, i) => { c.material = i === picked ? pickedM : pillarM; }); }
    columns.forEach((c, i) => c.scale.set(1, Math.max(0.001, pillarHeight(live.hubs[i].n) * whole * (still ? 1 : smoothstep((clock - 1.5 - i * 0.05) / 0.6))), 1));

    renderer.render(world, camera);

    /* HTML pinned to the map */
    for (const pin of pins) {
      if (pin.at === 'truck') v3.set(truck.position.x, 0.08, truck.position.z);
      else if (pin.at === 'money') { const p = along(ROUTE, 1 - smoothstep(Math.min(1, money * 1.35))); v3.set(X(p.x), 0.2, Z(p.y)); }
      else v3.set(X(pin.at[0]), pin.up ?? 0, Z(pin.at[1]));
      let [x, y] = toScreen(v3);
      if (pin.card) {
        const w = pin.el.offsetWidth, h = pin.el.offsetHeight, ceiling = 34, above = y - h - 14;
        y = above >= ceiling ? above : y + 18 + h <= floor && !pin.up ? y + 18 : ceiling;
        x = Math.min(Math.max(x - w / 2, floor === H ? W * 0.46 : 10), W - w - (floor === H ? 64 : 10));
      }
      pin.el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`;
    }
    for (const n of names) {
      const show = n.id === 'bogura' ? Math.max(near(1), onRoad) : n.id === 'dhaka' ? Math.max(near(2), onRoad) : onRoad;
      n.el.style.opacity = show.toFixed(2);
      if (show < 0.02) continue;
      n.el.textContent = STOPS[n.id][live.bn ? 'bn' : 'en'];
      const [x, y] = toScreen(n.p), w = n.el.offsetWidth;
      const lx = n.where === 'l' ? x - w - 14 : n.where === 'r' ? x + 14 : x - w / 2;
      n.el.style.transform = `translate3d(${Math.max(8, Math.min(W - w - 8, lx)).toFixed(1)}px,${(n.where === 'b' ? y + 18 : y - 12).toFixed(1)}px,0)`;
    }
  };

  /* ---------- Running, and noticing when the device struggles ---------- */
  // Each step makes the picture cheaper. When none is left, or it is hopeless from the start, the flat map takes over.
  const savings = [
    () => { ratio = Math.min(ratio, 1); layout(); },
    () => { sun.castShadow = false; },
    () => { ratio = 0.7; field.instanceCount = Math.ceil(grains.length / 2); layout(); }
  ];
  if (small) savings.splice(1, 1);
  if (ratio <= 1) savings.shift();
  let frames = 0, since = 0, crawling = 0, rest = 0, up = false, over = false;
  const judge = (now: number) => {
    if (!since) since = now + 700; // the first moments belong to loading
    if (now < since) return;
    frames++;
    const time = now - since;
    if (time < 1000 || frames < 4) return;
    const mean = time / frames;
    frames = 0;
    since = now;
    crawling = mean > 110 ? crawling + 1 : 0;
    if (crawling > 1 && onSlow) return onSlow();
    if (mean < 26) return;
    if (savings.length) savings.shift()!();
    else if (mean > 48) onSlow?.();
  };
  const loop = (now: number) => {
    draw(now);
    judge(now);
    if (!raf) return; // stopped meanwhile
    // Drawing never takes more than about half the time: the page itself has to answer too.
    const cost = performance.now() - now;
    if (cost > 24) rest = window.setTimeout(() => { raf = requestAnimationFrame(loop); }, cost);
    else raf = requestAnimationFrame(loop);
  };
  const start = () => { if (up && !still && !raf && seen && !document.hidden) { last = performance.now(); since = frames = 0; raf = requestAnimationFrame(loop); } };
  const stop = () => { cancelAnimationFrame(raf); clearTimeout(rest); raf = 0; };
  const redraw = () => { if (still && up) draw(performance.now()); };

  const point = (e: PointerEvent) => {
    const r = box.getBoundingClientRect();
    hand.x = e.clientX - r.left;
    hand.y = e.clientY - r.top;
    hand.on = true;
    if (!hand.down) return;
    const dx = e.clientX - hand.lx, dy = e.clientY - hand.ly;
    hand.lx = e.clientX;
    hand.ly = e.clientY;
    hand.moved += Math.abs(dx) + Math.abs(dy);
    hand.yaw -= dx * 0.0065;
    hand.spin = Math.min(0.07, Math.max(-0.07, -dx * 0.0022)); // a slow device reports many moves as one big one
    if (e.pointerType === 'mouse') hand.pitch = Math.min(0.45, Math.max(-0.5, hand.pitch - dy * 0.003));
    redraw();
  };
  const press = (e: PointerEvent) => {
    if (e.button || (e.target as HTMLElement).closest('button,a,input,label,[data-truck]')) return;
    hand.down = true;
    hand.moved = 0;
    hand.lx = e.clientX;
    hand.ly = e.clientY;
    box.style.cursor = 'grabbing';
    point(e);
  };
  const release = (e: PointerEvent) => {
    if (hand.down && hand.moved < 8 && e.type === 'pointerup' && under(hand.x, hand.y, crop.uniforms.tap.value)) crop.uniforms.age.value = 0;
    hand.down = false;
    box.style.cursor = '';
    if (e.pointerType !== 'mouse') hand.on = false;
  };
  const leave = () => { hand.on = false; };
  box.addEventListener('pointermove', point);
  box.addEventListener('pointerdown', press);
  box.addEventListener('pointerleave', leave);
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);
  const ro = new ResizeObserver(() => { layout(); redraw(); });
  ro.observe(box);
  const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) start(); else stop(); });
  io.observe(box);
  const vis = () => (document.hidden ? stop() : start());
  document.addEventListener('visibilitychange', vis);
  const lost = (e: Event) => { e.preventDefault(); stop(); onLost?.(); };
  canvas.addEventListener('webglcontextlost', lost);
  layout();
  // The graphics card gets its programs ready in the background; the page stays free meanwhile.
  const open = () => {
    if (over) return;
    up = true;
    draw(performance.now()); // so the labels are in place before they are shown
    start();
    onReady?.();
  };
  renderer.compileAsync(world, camera).then(open, open);

  return {
    redraw,
    nearest(clientX, clientY) {
      const r = box.getBoundingClientRect(), x = clientX - r.left, y = clientY - r.top;
      let best = 0, bd = Infinity;
      for (let i = 0; i <= 200; i++) {
        const p = along(ROUTE, i / 200), [sx, sy] = toScreen(v3.set(X(p.x), 0.05, Z(p.y))), d = (sx - x) ** 2 + (sy - y) ** 2;
        if (d < bd) { bd = d; best = i / 200; }
      }
      return best;
    },
    end() {
      over = true;
      stop();
      ro.disconnect();
      io.disconnect();
      document.removeEventListener('visibilitychange', vis);
      canvas.removeEventListener('webglcontextlost', lost);
      box.removeEventListener('pointermove', point);
      box.removeEventListener('pointerdown', press);
      box.removeEventListener('pointerleave', leave);
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
      box.style.cursor = '';
      names.forEach((n) => n.el.remove());
      trash.forEach((x) => x.dispose());
      renderer.forceContextLoss();
    }
  };
}
