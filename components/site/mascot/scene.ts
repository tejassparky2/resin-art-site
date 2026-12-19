/**
 * "Yo", the Yours3D mascot: a real-time WebGL figurine built from primitives
 * (no model files to download). It prints itself layer by layer on its
 * display base, wakes up, follows the visitor's finger / cursor / phone tilt,
 * and does a little action on every tap (jump, wave, spin, dance, flip),
 * throwing out a burst of freshly printed "voxels".
 *
 * Framework-free on purpose: the React wrapper (hero-mascot.tsx) imports
 * this lazily, so three.js never weighs on the first paint.
 *
 * Mobile budget: one renderer, pixel ratio capped at 2, no shadow maps
 * (contact-shadow textures instead), ~40 draw calls, and the loop stops
 * whenever the hero is off screen or the tab is hidden.
 */
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { Y_POLYGONS } from "@/components/site/print-stage";

export type MascotOptions = {
  reducedMotion?: boolean;
  /** A short line for the speech bubble; holdMs = how long to show it. */
  onSay?: (text: string, holdMs: number) => void;
  /** First frame rendered — swap the placeholder out. */
  onReady?: () => void;
  /** Brand name printed around the base (from the site settings). */
  brand?: string;
};

export type Mascot = {
  poke: () => void;
  setActive: (on: boolean) => void;
  dispose: () => void;
};

type ActionName = "jump" | "wave" | "spin" | "dance" | "flip";

type Pose = {
  y: number;
  squash: number;
  spinY: number;
  flipX: number;
  lean: number;
  sway: number;
  armL: number;
  armR: number;
  armLx: number;
  armRx: number;
  legL: number;
  legR: number;
  headYaw: number;
  headPitch: number;
  headRoll: number;
  mouth: number;
};

const C = {
  skin: 0xd99c74,
  hair: 0x1c1b1f,
  hoodie: 0x1b1c21,
  trim: 0xc9a96e,
  pants: 0x3a3b41,
  shoe: 0xf4efe6,
  eye: 0x141416,
  blush: 0xee8a80,
  mouth: 0x5a2420,
  gold: 0xc9a96e,
  base: 0x121316,
  hot: 0xffc46b,
};

const PRINT_SECONDS = 2.8;
const PRINT_FROM = 0.22;
const PRINT_TO = 2.62;
const TAU = Math.PI * 2;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => t * t * (3 - 2 * t);
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const hop = (u: number) => 4 * u * (1 - u);

const ACTIONS: Record<ActionName, { dur: number; say: string; fn: (u: number, p: Pose) => void }> = {
  jump: {
    dur: 1.0,
    say: "Whee! Tap me again.",
    fn(u, p) {
      if (u < 0.22) {
        const k = smooth(u / 0.22);
        p.squash = 1 - 0.14 * k;
        p.armLx = p.armRx = -0.5 * k;
      } else if (u < 0.8) {
        const k = (u - 0.22) / 0.58;
        p.y = 0.55 * hop(k);
        p.squash = 1 + 0.1 * Math.cos(k * Math.PI) * (1 - k);
        p.armL = p.armR = 0.18 + 2.2 * Math.sin(k * Math.PI);
        p.legL = p.legR = 0.45 * Math.sin(k * Math.PI);
        p.mouth = 1;
      } else {
        const k = (u - 0.8) / 0.2;
        p.squash = 1 - 0.12 * Math.sin(k * Math.PI);
      }
    },
  },
  wave: {
    dur: 1.9,
    say: "Send a photo — get your own mini you.",
    fn(u, p) {
      p.armR = 2.6 + 0.35 * Math.sin(u * TAU * 4);
      p.armRx = 0.25;
      p.headRoll = 0.16;
      p.headYaw *= 0.4;
      p.lean = -0.05;
      p.mouth = 0.7;
    },
  },
  spin: {
    dur: 1.2,
    say: "Printed layer by layer, just for you.",
    fn(u, p) {
      p.y = 0.3 * hop(u);
      p.spinY = TAU * easeInOut(u);
      p.armL = p.armR = 0.18 + 1.25 * Math.sin(u * Math.PI);
      p.mouth = 1;
    },
  },
  dance: {
    dur: 2.4,
    say: "The gift that makes them dance.",
    fn(u, p) {
      const w = u * TAU * 4;
      const s = Math.sin(w);
      p.sway = 0.14 * s;
      p.y = 0.07 * Math.abs(Math.sin(w));
      p.armL = 0.9 + 0.5 * s;
      p.armR = 0.9 - 0.5 * s;
      p.armLx = 0.8 * s;
      p.armRx = -0.8 * s;
      p.headRoll = 0.12 * Math.sin(w + 0.6);
      p.legL = 0.35 * Math.max(0, s);
      p.legR = 0.35 * Math.max(0, -s);
      p.mouth = 1;
    },
  },
  flip: {
    dur: 1.3,
    say: "See a free preview before you pay.",
    fn(u, p) {
      if (u < 0.2) {
        const k = smooth(u / 0.2);
        p.squash = 1 - 0.16 * k;
        p.armLx = p.armRx = -0.6 * k;
      } else if (u < 0.84) {
        const k = (u - 0.2) / 0.64;
        p.y = 0.78 * hop(k);
        p.flipX = -TAU * easeInOut(clamp((k - 0.05) / 0.9, 0, 1));
        p.armL = p.armR = 0.18 + 2.0 * Math.sin(k * Math.PI);
        p.legL = p.legR = 1.1 * Math.sin(k * Math.PI);
        p.mouth = 1;
      } else {
        const k = (u - 0.84) / 0.16;
        p.squash = 1 - 0.14 * Math.sin(k * Math.PI);
      }
    },
  },
};
const CYCLE: ActionName[] = ["jump", "wave", "spin", "dance", "flip"];
/** Fields that wrap around (a full turn) — taken as-is, never blended back. */
const NO_BLEND = new Set<keyof Pose>(["spinY", "flipX"]);

export function createMascot(canvas: HTMLCanvasElement, host: HTMLElement, opts: MascotOptions = {}): Mascot {
  const reduced = !!opts.reducedMotion;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.localClippingEnabled = true;
  // Reading shader logs blocks until each compile finishes (seconds on a phone);
  // without it, compileAsync below really runs in parallel.
  renderer.debug.checkShaderErrors = process.env.NODE_ENV !== "production";

  const disposables: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(x: T) => (disposables.push(x), x);

  const scene = new THREE.Scene();
  scene.environmentIntensity = 0.55; // the environment map itself is built in warmUp() below

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
  const lookAt = new THREE.Vector3(0, 1.38, 0);

  const key = new THREE.DirectionalLight(0xfff0da, 2.4);
  key.position.set(3, 5, 4.5);
  const rim = new THREE.DirectionalLight(0xe6cd98, 3.2);
  rim.position.set(-4, 3.5, -3.5);
  const rim2 = new THREE.DirectionalLight(0xc9a96e, 1.6);
  rim2.position.set(4, 2, -3);
  scene.add(key, rim, rim2, new THREE.HemisphereLight(0xfff6e8, 0x2a2420, 0.55));

  // ── textures ─────────────────────────────────────────────────────────
  const layerLines = keep(canvasTexture(4, 64, (g) => {
    for (let y = 0; y < 64; y++) {
      const v = Math.round(128 + 80 * Math.sin((y / 64) * TAU * 8));
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect(0, y, 4, 1);
    }
  }));
  layerLines.wrapS = layerLines.wrapT = THREE.RepeatWrapping;
  layerLines.repeat.set(1, 7);

  const softShadow = keep(canvasTexture(128, 128, (g) => {
    const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, "rgba(0,0,0,0.85)");
    grd.addColorStop(0.55, "rgba(0,0,0,0.35)");
    grd.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = grd;
    g.fillRect(0, 0, 128, 128);
  }));

  const label = keep(canvasTexture(2048, 96, (g) => {
    g.clearRect(0, 0, 2048, 96);
    g.fillStyle = "#e6cd98";
    g.textAlign = "center";
    g.textBaseline = "middle";
    (g as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = "6px";
    // Two "<BRAND> ✦ PRINTED IN INDIA ✦" runs around the base, each fitted to its half.
    const run = `${(opts.brand || "Yours3D").toUpperCase()}   ·   PRINTED IN INDIA   ·   `;
    let size = 52;
    g.font = `700 ${size}px Georgia, 'Times New Roman', serif`;
    size = Math.floor(size * Math.min(1, 1000 / g.measureText(run).width));
    g.font = `700 ${size}px Georgia, 'Times New Roman', serif`;
    for (let i = 0; i < 2; i++) g.fillText(run, (i + 0.5) * 1024, 52);
  }));
  label.colorSpace = THREE.SRGBColorSpace;
  label.anisotropy = 4;

  // ── materials ────────────────────────────────────────────────────────
  // The print-in effect: everything above `clip` is not printed yet; the
  // cut faces glow like hot, fresh filament.
  const clip = new THREE.Plane(new THREE.Vector3(0, -1, 0), PRINT_FROM);
  const clipping = reduced ? [] : [clip];
  const glowMat = keep(new THREE.MeshBasicMaterial({ color: C.hot, side: THREE.BackSide, clippingPlanes: clipping, toneMapped: false }));
  const printed = (color: number, extra: THREE.MeshStandardMaterialParameters = {}) =>
    keep(new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.05, bumpMap: layerLines, bumpScale: 0.6, clippingPlanes: clipping, ...extra }));
  const M = {
    skin: printed(C.skin, { roughness: 0.55 }),
    hair: printed(C.hair, { roughness: 0.4 }),
    hoodie: printed(C.hoodie, { roughness: 0.6 }),
    trim: printed(C.trim, { metalness: 0.6, roughness: 0.32 }),
    pants: printed(C.pants),
    shoe: printed(C.shoe, { roughness: 0.45 }),
    eye: printed(C.eye, { roughness: 0.15, bumpMap: null }),
    white: printed(0xffffff, { roughness: 0.2, bumpMap: null, emissive: 0xffffff, emissiveIntensity: 0.4 }),
    mouth: printed(C.mouth, { bumpMap: null }),
    blush: keep(new THREE.MeshBasicMaterial({ color: C.blush, transparent: true, opacity: 0.42, depthWrite: false, clippingPlanes: clipping })),
    gold: printed(C.gold, { metalness: 0.85, roughness: 0.28, bumpMap: null }),
    base: keep(new THREE.MeshStandardMaterial({ color: C.base, metalness: 0.35, roughness: 0.3 })),
    rim: keep(new THREE.MeshStandardMaterial({ color: C.gold, metalness: 0.95, roughness: 0.22 })),
    label: keep(new THREE.MeshBasicMaterial({ map: label, transparent: true, depthWrite: false })),
    shadow: keep(new THREE.MeshBasicMaterial({ map: softShadow, transparent: true, depthWrite: false, opacity: 0.75 })),
    nozzle: keep(new THREE.MeshStandardMaterial({ color: 0x2a2b30, metalness: 0.7, roughness: 0.35 })),
    nozzleTip: keep(new THREE.MeshStandardMaterial({ color: C.gold, metalness: 0.9, roughness: 0.25, emissive: 0xff9a3c, emissiveIntensity: 0.6 })),
    voxel: keep(new THREE.MeshStandardMaterial({ color: C.gold, metalness: 0.8, roughness: 0.3, emissive: 0x7e6638, emissiveIntensity: 0.25 })),
  };

  const glowClones: THREE.Mesh[] = [];
  /** A printed part: a solid mesh plus its glowing cross-section while printing. */
  const part = (geo: THREE.BufferGeometry, mat: THREE.Material, solid = true) => {
    keep(geo);
    const mesh = new THREE.Mesh(geo, mat);
    if (solid && !reduced) {
      const glow = new THREE.Mesh(geo, glowMat);
      mesh.add(glow);
      glowClones.push(glow);
    }
    return mesh;
  };
  const sphere = (r: number, w = 32, h = 24) => new THREE.SphereGeometry(r, w, h);
  const capsule = (r: number, len: number) => new THREE.CapsuleGeometry(r, len, 8, 20);

  // ── the display base (never clipped — it's already there) ────────────
  const root = new THREE.Group();
  scene.add(root);
  const base = new THREE.Mesh(keep(new THREE.CylinderGeometry(1.0, 1.08, 0.24, 72)), M.base);
  base.position.y = 0.12;
  const rimRing = new THREE.Mesh(keep(new THREE.TorusGeometry(1.0, 0.022, 10, 96)), M.rim);
  rimRing.rotation.x = Math.PI / 2;
  rimRing.position.y = 0.24;
  const rimLow = new THREE.Mesh(keep(new THREE.TorusGeometry(1.08, 0.016, 8, 96)), M.rim);
  rimLow.rotation.x = Math.PI / 2;
  rimLow.position.y = 0.005;
  const band = new THREE.Mesh(keep(new THREE.CylinderGeometry(1.027, 1.065, 0.13, 96, 1, true)), M.label);
  band.position.y = 0.12;
  band.rotation.y = -TAU * 0.07; // the brand name faces the front
  const floorShadow = new THREE.Mesh(keep(new THREE.PlaneGeometry(3.4, 3.4)), M.shadow);
  floorShadow.rotation.x = -Math.PI / 2;
  floorShadow.position.y = -0.002;
  const feetShadow = new THREE.Mesh(keep(new THREE.PlaneGeometry(1.25, 1.25)), M.shadow.clone());
  keep(feetShadow.material as THREE.Material);
  feetShadow.rotation.x = -Math.PI / 2;
  feetShadow.position.y = 0.243;
  root.add(base, rimRing, rimLow, band, floorShadow, feetShadow);

  // ── the figure ───────────────────────────────────────────────────────
  // fig (feet; jumps + squash) → pivot (body centre; spins + flips) → body
  const fig = new THREE.Group();
  fig.position.y = 0.24;
  root.add(fig);
  const PIVOT_Y = 1.05;
  const pivot = new THREE.Group();
  pivot.position.y = PIVOT_Y;
  pivot.rotation.order = "YXZ";
  fig.add(pivot);
  const body = new THREE.Group();
  body.position.y = -PIVOT_Y;
  pivot.add(body);

  const hips = new THREE.Group();
  hips.position.y = 0.56;
  body.add(hips);

  const legs = [-1, 1].map((side) => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.16, 0, 0);
    const thigh = part(capsule(0.11, 0.3), M.pants);
    thigh.position.y = -0.24;
    const shoe = part(sphere(0.13, 24, 16), M.shoe);
    shoe.scale.set(1.05, 0.7, 1.45);
    shoe.position.set(0, -0.48, 0.05);
    leg.add(thigh, shoe);
    hips.add(leg);
    return leg;
  });

  const spine = new THREE.Group();
  hips.add(spine);
  const torso = part(capsule(0.33, 0.2), M.hoodie);
  torso.scale.set(1.06, 1, 0.9);
  torso.position.y = 0.3;
  const hem = part(new THREE.TorusGeometry(0.31, 0.045, 10, 40), M.trim);
  hem.rotation.x = Math.PI / 2;
  hem.scale.set(1.06, 0.9, 1);
  hem.position.y = 0.03;
  const hood = part(new THREE.TorusGeometry(0.22, 0.085, 12, 32), M.hoodie);
  hood.rotation.x = Math.PI / 2 - 0.25;
  hood.position.set(0, 0.68, -0.06);
  const emblem = part(yEmblemGeometry(), M.gold, false);
  emblem.position.set(0, 0.38, 0.29);
  emblem.rotation.x = -0.12;
  spine.add(torso, hem, hood, emblem);

  const arms = [-1, 1].map((side) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.37, 0.55, 0);
    const sleeve = part(capsule(0.095, 0.26), M.hoodie);
    sleeve.position.y = -0.2;
    const cuff = part(new THREE.TorusGeometry(0.085, 0.03, 8, 20), M.trim);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = -0.38;
    const hand = part(sphere(0.1, 20, 14), M.skin);
    hand.position.y = -0.46;
    shoulder.add(sleeve, cuff, hand);
    spine.add(shoulder);
    return shoulder;
  });

  const neck = new THREE.Group();
  neck.position.y = 0.7;
  neck.rotation.order = "YXZ";
  spine.add(neck);
  const HEAD_R = 0.5;
  const headCentre = new THREE.Vector3(0, 0.47, 0);
  const head = part(sphere(HEAD_R, 40, 30), M.skin);
  head.position.copy(headCentre);
  head.scale.set(1.04, 0.96, 1);
  const hairCap = part(new THREE.SphereGeometry(0.535, 40, 20, 0, TAU, 0, Math.PI * 0.52), M.hair);
  hairCap.position.copy(headCentre);
  hairCap.rotation.x = -0.38; // hairline above the eyes, longer at the back
  const hairBack = part(sphere(0.515, 32, 20), M.hair);
  hairBack.position.set(0, 0.5, -0.1);
  const quiff = part(sphere(0.15, 20, 14), M.hair);
  quiff.scale.set(1.2, 0.8, 1);
  quiff.position.set(0.12, 0.98, 0.12);
  quiff.rotation.z = -0.5;
  const ears = [-1, 1].map((side) => {
    const ear = part(sphere(0.085, 16, 12), M.skin);
    ear.scale.set(0.6, 1, 0.8);
    ear.position.set(side * 0.51, 0.44, 0);
    return ear;
  });
  neck.add(head, hairCap, hairBack, quiff, ...ears);

  // Face parts sit on the head's surface, facing outwards.
  const onHead = (x: number, y: number, lift = 0) => {
    const dir = new THREE.Vector3(x, y, Math.sqrt(Math.max(0, HEAD_R * HEAD_R - x * x - y * y))).normalize();
    return { pos: headCentre.clone().addScaledVector(dir, HEAD_R + lift), dir };
  };
  const face = (obj: THREE.Object3D, x: number, y: number, lift = 0) => {
    const { pos, dir } = onHead(x, y, lift);
    obj.position.copy(pos);
    obj.lookAt(pos.clone().add(dir));
    neck.add(obj);
    return obj;
  };
  const eyes = [-1, 1].map((side) => {
    const g = new THREE.Group();
    const eye = part(sphere(0.062, 20, 14), M.eye, false);
    eye.scale.set(1, 1.45, 0.55);
    const shine = part(sphere(0.019, 10, 8), M.white, false);
    shine.position.set(0.022, 0.035, 0.03);
    g.add(eye, shine);
    return face(g, side * 0.17, 0.02, -0.012);
  });
  [-1, 1].forEach((side) => {
    face(new THREE.Mesh(keep(new THREE.CircleGeometry(0.07, 24)), M.blush), side * 0.29, -0.11, 0.004);
  });
  const mouth = face(new THREE.Group(), 0, -0.13, -0.01);
  const smile = part(new THREE.TorusGeometry(0.07, 0.016, 8, 24, Math.PI), M.mouth, false);
  smile.rotation.z = Math.PI;
  mouth.add(smile);

  // ── print head (only while printing) ─────────────────────────────────
  const nozzle = new THREE.Group();
  const block = new THREE.Mesh(keep(new THREE.BoxGeometry(0.34, 0.2, 0.34)), M.nozzle);
  block.position.y = 0.24;
  const fan = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.1, 0.1, 0.02, 20)), M.rim);
  fan.rotation.x = Math.PI / 2;
  fan.position.set(0, 0.24, 0.175);
  const tip = new THREE.Mesh(keep(new THREE.ConeGeometry(0.065, 0.14, 18)), M.nozzleTip);
  tip.rotation.x = Math.PI;
  tip.position.y = 0.07;
  const rod = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.018, 0.018, 4, 8)), M.nozzle);
  rod.position.y = 2.3;
  const hotLight = new THREE.PointLight(0xffa64d, 3, 2.2, 1.6);
  hotLight.position.y = 0.02;
  nozzle.add(block, fan, tip, rod, hotLight);
  nozzle.visible = !reduced;
  scene.add(nozzle);

  // ── printed voxels thrown out on every tap ───────────────────────────
  const VOXELS = 64;
  const voxels = new THREE.InstancedMesh(keep(new THREE.BoxGeometry(0.07, 0.07, 0.07)), M.voxel, VOXELS);
  voxels.frustumCulled = false;
  scene.add(voxels);
  const vPos = new Float32Array(VOXELS * 3);
  const vVel = new Float32Array(VOXELS * 3);
  const vLife = new Float32Array(VOXELS);
  const vSpin = new Float32Array(VOXELS);
  const tmp = new THREE.Object3D();
  const hideVoxels = () => {
    tmp.scale.setScalar(0);
    tmp.updateMatrix();
    for (let i = 0; i < VOXELS; i++) voxels.setMatrixAt(i, tmp.matrix);
    voxels.instanceMatrix.needsUpdate = true;
  };
  hideVoxels();
  const chest = new THREE.Vector3();
  const burst = (count: number) => {
    spine.getWorldPosition(chest);
    chest.y += 0.35;
    let n = 0;
    for (let i = 0; i < VOXELS && n < count; i++) {
      if (vLife[i] > 0) continue;
      const a = Math.random() * TAU;
      const s = 1.4 + Math.random() * 1.8;
      vPos.set([chest.x, chest.y, chest.z + 0.2], i * 3);
      vVel.set([Math.cos(a) * s, 2.2 + Math.random() * 2.4, Math.sin(a) * s * 0.6 + 0.8], i * 3);
      vLife[i] = 1;
      vSpin[i] = (Math.random() - 0.5) * 12;
      n++;
    }
  };

  // ── state ────────────────────────────────────────────────────────────
  let printT = reduced ? PRINT_SECONDS : 0;
  let lastPct = -1;
  let woke = reduced;
  let action: { name: ActionName; t: number; dur: number } | null = null;
  const queue: { name: ActionName; say?: string }[] = [];
  let cycle = 0;
  let idleFor = 0;
  let nextBlink = 1.5;
  let blinkT = -1;
  const look = { x: 0, y: 0, tx: 0, ty: 0, lastInput: -10, lastPointer: -10 };
  let gyroRest: number | null = null;
  let clock = 0;
  let scrollP = 0;

  const say = (text: string, holdMs = 2600) => opts.onSay?.(text, holdMs);

  const start = (name: ActionName, line?: string) => {
    action = { name, t: 0, dur: ACTIONS[name].dur };
    idleFor = 0;
    say(line ?? ACTIONS[name].say);
    if (name !== "wave") burst(name === "flip" ? 40 : 26);
  };

  // ── input ────────────────────────────────────────────────────────────
  const onPointer = (e: PointerEvent) => {
    const r = host.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height * 0.42;
    look.tx = clamp((e.clientX - cx) / (window.innerWidth * 0.45), -1, 1);
    look.ty = clamp(-(e.clientY - cy) / (window.innerHeight * 0.5), -1, 1);
    look.lastInput = look.lastPointer = clock;
  };
  const onTilt = (e: DeviceOrientationEvent) => {
    if (e.beta == null || e.gamma == null) return;
    if (clock - look.lastPointer < 2.5) return; // a finger on the screen wins
    gyroRest = gyroRest == null ? e.beta : gyroRest + (e.beta - gyroRest) * 0.01;
    look.tx = clamp(e.gamma / 25, -1, 1);
    look.ty = clamp((gyroRest - e.beta) / 25, -1, 1);
    look.lastInput = clock;
  };
  window.addEventListener("pointermove", onPointer, { passive: true });
  window.addEventListener("pointerdown", onPointer, { passive: true });
  if (!reduced) window.addEventListener("deviceorientation", onTilt, { passive: true });

  // ── sizing ───────────────────────────────────────────────────────────
  const resize = () => {
    const w = Math.max(1, host.clientWidth);
    const h = Math.max(1, host.clientHeight);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const dist = 6.7 * Math.max(1, 0.82 / camera.aspect);
    camera.position.set(0, 1.85, dist);
    camera.lookAt(lookAt);
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  resize();

  // ── frame ────────────────────────────────────────────────────────────
  const pose: Pose = {} as Pose;
  const act: Pose = {} as Pose;
  const idle = (t: number, p: Pose) => {
    const calm = reduced ? 0 : 1;
    p.y = 0;
    p.squash = 1 + 0.012 * Math.sin(t * 2.4) * calm;
    p.spinY = 0;
    p.flipX = 0;
    p.lean = 0.02 * Math.sin(t * 1.2) * calm;
    p.sway = 0.025 * Math.sin(t * 1.3) * calm;
    p.armL = 0.17 + 0.035 * Math.sin(t * 2.4) * calm;
    p.armR = 0.17 + 0.035 * Math.sin(t * 2.4 + 0.4) * calm;
    p.armLx = 0.06 * Math.sin(t * 1.3) * calm;
    p.armRx = -0.06 * Math.sin(t * 1.3) * calm;
    p.legL = 0;
    p.legR = 0;
    p.headYaw = look.x * 0.6;
    p.headPitch = -look.y * 0.35 + 0.03 * Math.sin(t * 1.2) * calm;
    p.headRoll = -look.x * 0.08;
    p.mouth = 0;
  };

  let raf = 0;
  let active = false;
  let last = 0;
  let readySent = false;

  const frame = (now: number) => {
    raf = 0;
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
    last = now;
    clock += dt;

    // scroll: how far the hero has scrolled away (0 … 1)
    const hr = host.getBoundingClientRect();
    scrollP = clamp(-hr.top / Math.max(1, hr.height), 0, 1);

    // look target eases back to centre when nobody is pointing
    if (clock - look.lastInput > 3.5) {
      look.tx *= 0.98;
      look.ty *= 0.98;
    }
    const k = 1 - Math.exp(-dt * 6);
    look.x += (look.tx - look.x) * k;
    look.y += (look.ty - look.y) * k;

    // printing
    if (printT < PRINT_SECONDS) {
      printT += dt;
      const p = clamp(printT / PRINT_SECONDS, 0, 1);
      const h = lerp(PRINT_FROM, PRINT_TO, p);
      clip.constant = h;
      const a = clock * 15;
      const r = 0.22 + 0.2 * Math.sin(clock * 5.3);
      nozzle.position.set(Math.cos(a) * r, h, Math.sin(a) * r * 0.7);
      hotLight.intensity = 2.6 + Math.random() * 1.2;
      const pct = Math.min(100, Math.floor(p * 10) * 10);
      if (pct !== lastPct) {
        lastPct = pct;
        if (pct < 100) say(`Printing your keepsake… ${pct}%`, 1200);
      }
    } else if (!woke) {
      woke = true;
      clip.constant = 100;
      glowClones.forEach((g) => g.removeFromParent());
      queue.push({ name: "jump", say: "Hi, I'm Yo — fresh off the printer!" }, { name: "wave" });
    }
    if (woke && nozzle.visible) {
      nozzle.position.y += dt * 5;
      if (nozzle.position.y > 6) nozzle.visible = false;
    }

    // actions
    if (!action && queue.length) {
      const next = queue.shift()!;
      start(next.name, next.say);
    }
    idle(clock, pose);
    if (action) {
      action.t += dt;
      const u = clamp(action.t / action.dur, 0, 1);
      Object.assign(act, pose);
      ACTIONS[action.name].fn(u, act);
      const env = smooth(clamp(u / 0.12, 0, 1)) * smooth(clamp((1 - u) / 0.16, 0, 1));
      for (const f of Object.keys(pose) as (keyof Pose)[]) {
        pose[f] = NO_BLEND.has(f) ? act[f] : lerp(pose[f], act[f], env);
      }
      if (u >= 1) action = null;
    } else if (woke && !reduced) {
      idleFor += dt;
      if (idleFor > 7.5) start(cycle++ % 2 ? "wave" : "jump", cycle % 2 ? "Psst… tap me!" : undefined);
    }

    // blink
    nextBlink -= dt;
    if (nextBlink <= 0) {
      blinkT = 0;
      nextBlink = 2.2 + Math.random() * 3 + (Math.random() < 0.2 ? -1.9 : 0);
    }
    let eyeOpen = woke ? 1 : 0.12;
    if (blinkT >= 0) {
      blinkT += dt;
      eyeOpen *= blinkT < 0.07 ? 1 - blinkT / 0.07 : blinkT < 0.16 ? (blinkT - 0.07) / 0.09 : 1;
      if (blinkT >= 0.16) blinkT = -1;
    }

    // apply the pose
    fig.position.y = 0.24 + pose.y;
    const sq = pose.squash;
    fig.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
    pivot.rotation.set(pose.flipX, pose.spinY, pose.sway);
    spine.rotation.x = pose.lean;
    arms[0].rotation.set(-pose.armLx, 0, -pose.armL);
    arms[1].rotation.set(-pose.armRx, 0, pose.armR);
    legs[0].rotation.x = -pose.legL;
    legs[1].rotation.x = -pose.legR;
    neck.rotation.set(pose.headPitch, pose.headYaw, pose.headRoll);
    eyes.forEach((e) => {
      e.scale.y = Math.max(0.08, eyeOpen);
      e.children.forEach((c) => (c.position.x = c === e.children[0] ? look.x * 0.012 : 0.022 + look.x * 0.012));
    });
    mouth.scale.set(1 + pose.mouth * 0.25, 1 + pose.mouth * 1.1, 1);
    feetShadow.scale.setScalar(1 - Math.min(0.5, pose.y * 0.7));
    (feetShadow.material as THREE.MeshBasicMaterial).opacity = 0.7 * (1 - Math.min(0.7, pose.y));

    root.rotation.y = look.x * 0.4 + scrollP * 1.1 + (reduced ? 0 : 0.1 * Math.sin(clock * 0.35));
    root.position.y = -scrollP * 0.3;

    // voxels
    let alive = false;
    for (let i = 0; i < VOXELS; i++) {
      if (vLife[i] <= 0) continue;
      alive = true;
      vLife[i] -= dt * 0.75;
      const o = i * 3;
      vVel[o + 1] -= 9 * dt;
      vPos[o] += vVel[o] * dt;
      vPos[o + 1] += vVel[o + 1] * dt;
      vPos[o + 2] += vVel[o + 2] * dt;
      tmp.position.set(vPos[o], vPos[o + 1], vPos[o + 2]);
      tmp.rotation.set(clock * vSpin[i], clock * vSpin[i] * 0.7, 0);
      tmp.scale.setScalar(Math.max(0, vLife[i]) ** 0.5);
      tmp.updateMatrix();
      voxels.setMatrixAt(i, tmp.matrix);
      if (vLife[i] <= 0) {
        tmp.scale.setScalar(0);
        tmp.updateMatrix();
        voxels.setMatrixAt(i, tmp.matrix);
      }
    }
    if (alive) voxels.instanceMatrix.needsUpdate = true;

    renderer.render(scene, camera);
    if (!readySent) {
      readySent = true;
      opts.onReady?.();
    }
    if (active) raf = requestAnimationFrame(frame);
  };

  let warm = false;
  let disposed = false;
  const setActive = (on: boolean) => {
    active = warm && on && document.visibilityState === "visible";
    if (active && !raf) {
      last = 0;
      raf = requestAnimationFrame(frame);
    }
    if (!active && raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  };
  let wanted = false;
  const onVisibility = () => setActive(wanted);
  document.addEventListener("visibilitychange", onVisibility);

  // Warm-up, off the critical path: the environment map and the shader
  // compile each run in their own task (compileAsync compiles in parallel
  // where the GPU driver allows), so a phone never freezes for seconds
  // before Yo's first frame. The loop starts once this is done.
  const nextTask = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
  void (async () => {
    await nextTask();
    if (disposed) return;
    const pmrem = keep(new THREE.PMREMGenerator(renderer));
    const room = new RoomEnvironment();
    scene.environment = keep(pmrem.fromScene(room, 0.04).texture);
    room.dispose();
    await nextTask();
    if (disposed) return;
    await renderer.compileAsync(scene, camera).catch(() => {});
    if (disposed) return;
    warm = true;
    setActive(wanted);
  })();

  return {
    poke() {
      if (!woke) {
        printT = PRINT_SECONDS; // impatient? finish the print now
        return;
      }
      if (reduced) {
        if (!action) start("wave");
        return;
      }
      if (action && action.t / action.dur < 0.55) return;
      queue.length = 0;
      start(CYCLE[cycle++ % CYCLE.length]);
    },
    setActive(on: boolean) {
      wanted = on;
      setActive(on);
    },
    dispose() {
      disposed = true;
      wanted = false;
      setActive(false);
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("deviceorientation", onTilt);
      disposables.forEach((d) => d.dispose());
      voxels.dispose();
      renderer.dispose();
    },
  };
}

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!);
  return new THREE.CanvasTexture(c);
}

/** The brand's "3D Layer Y" (front face of the logo mark), extruded in gold. */
function yEmblemGeometry() {
  const shapes = Y_POLYGONS.filter(([fill]) => fill.toUpperCase() === "#C9A96E").map(([, points]) => {
    const pts = points.split(" ").map((p) => {
      const [x, y] = p.split(",").map(Number);
      return new THREE.Vector2(x - 32, -(y - 33));
    });
    return new THREE.Shape(pts);
  });
  const geo = new THREE.ExtrudeGeometry(shapes, { depth: 2.5, bevelEnabled: false });
  geo.scale(0.0068, 0.0068, 0.0068);
  return geo;
}
