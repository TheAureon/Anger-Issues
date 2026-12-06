import * as THREE from 'three';
import { mat, mesh, geo } from './materials.js';

/*
 * Body and face shaping for the wardrobe. These are visual: the physics body
 * (colliders, joints, balance) stays the same, so any combination walks and
 * breaks just as reliably.
 *
 * Head-local space: the face points to +z. Each head shape reports where its
 * surface is (front / top / side) so eyes, nose, ears, hair and hats can sit
 * on it.
 */

const at = (m, x, y, z, rx = 0, ry = 0, rz = 0) => {
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  return m;
};
const dome = (r) => new THREE.SphereGeometry(r, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2);

/** A low-poly sphere bent by fn(x, y, z) -> [x, y, z]. */
function deform(fn, detail = 2) {
  const g = new THREE.IcosahedronGeometry(0.12, detail);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = fn(p.getX(i), p.getY(i), p.getZ(i));
    p.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  return g;
}

/** Where a head's surface is: front (at eye height), top, and side, read off its geometry. */
function measure(g) {
  const p = g.attributes.position;
  let top = 0;
  let side = 0;
  let front = 0;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    top = Math.max(top, y);
    if (Math.abs(y - 0.01) < 0.045) side = Math.max(side, Math.abs(x));
    if (Math.abs(x) < 0.05 && Math.abs(y - 0.024) < 0.05) front = Math.max(front, z);
  }
  return { top, side, front };
}

export const HEAD_SHAPES = {
  round: {
    name: 'Round',
    icon: '⚪',
    front: 0.115,
    top: 0.13,
    side: 0.108,
    geo: () => geo('hs_round', () => new THREE.IcosahedronGeometry(0.12, 1).scale(0.9, 1.08, 0.96)),
  },
  square: {
    name: 'Square',
    icon: '🟫',
    front: 0.105,
    top: 0.12,
    side: 0.1,
    geo: () => geo('hs_square', () => new THREE.BoxGeometry(0.2, 0.24, 0.21)),
  },
  egg: {
    name: 'Egg',
    icon: '🥚',
    front: 0.108,
    top: 0.15,
    side: 0.097,
    geo: () => geo('hs_egg', () => new THREE.IcosahedronGeometry(0.12, 1).scale(0.81, 1.25, 0.92)),
  },
  wide: {
    name: 'Wide',
    icon: '🥔',
    front: 0.114,
    top: 0.11,
    side: 0.138,
    geo: () => geo('hs_wide', () => new THREE.IcosahedronGeometry(0.12, 1).scale(1.15, 0.92, 0.95)),
  },
  can: {
    name: 'Tin can',
    icon: '🥫',
    front: 0.098,
    top: 0.12,
    side: 0.098,
    geo: () => geo('hs_can', () => new THREE.CylinderGeometry(0.105, 0.105, 0.24, 8).rotateY(Math.PI / 8)),
  },
  pear: { name: 'Pear', icon: '🍐', auto: true, geo: () => geo('hs_pear', () => deform((x, y, z) => { const k = 1 + (-y / 0.13) * 0.28; return [x * 0.92 * k, y * 1.05, z * 0.95 * (1 + (-y / 0.13) * 0.12)]; })) },
  acorn: { name: 'Acorn', icon: '🌰', auto: true, geo: () => geo('hs_acorn', () => deform((x, y, z) => { const k = y > 0 ? 1 - (y / 0.12) * 0.55 : 1; return [x * 0.92 * k, y > 0 ? y * 1.35 : y * 1.02, z * 0.96 * k]; })) },
  long: { name: 'Long face', icon: '🐴', auto: true, geo: () => geo('hs_long', () => deform((x, y, z) => [x * 0.84, y < 0 ? y * 1.75 : y * 1.08, z * (y < 0 ? 0.92 : 0.95)])) },
  // A prism has no vertices mid-face to measure, so its surface is given directly.
  hex: { name: 'Hexagon', icon: '⬡', front: 0.097, top: 0.115, side: 0.104, geo: () => geo('hs_hex', () => new THREE.CylinderGeometry(0.112, 0.112, 0.23, 6).rotateY(Math.PI / 6)) },
  pumpkin: {
    name: 'Pumpkin',
    icon: '🎃',
    auto: true,
    geo: () =>
      geo('hs_pumpkin', () =>
        deform((x, y, z) => {
          const rib = 1 + 0.07 * Math.cos(8 * Math.atan2(x, z));
          return [x * 1.05 * rib, y * 0.88, z * 1.0 * rib];
        }, 3),
      ),
  },
  jaw: { name: 'Jawline', icon: '🗿', auto: true, geo: () => geo('hs_jaw', () => deform((x, y, z) => (y < -0.02 ? [x * 1.12, y * 1.15, z * (z > 0 ? 1.12 : 0.95)] : [x * 0.9, y * 1.08, z * 0.96]))) },
  alien: { name: 'Alien', icon: '👽', auto: true, geo: () => geo('hs_alien', () => deform((x, y, z) => (y > 0 ? [x * 1.18, y * 1.3, z * 1.12] : [x * 0.72 * (1 + y * 2), y * 1.1, z * 0.85]))) },
};

for (const hs of Object.values(HEAD_SHAPES)) {
  if (!hs.auto) continue;
  const m = measure(hs.geo());
  // A touch inside the outermost vertex, so features sit on the faces rather than the corners.
  hs.front = m.front * 0.97;
  hs.top = m.top;
  hs.side = m.side * 0.97;
}

const disc = (key, r) => geo(key, () => new THREE.CylinderGeometry(r, r, 0.012, 14).rotateX(Math.PI / 2));

// sclera / pupil geometry per eye style; y offset; scale of spacing.
export const EYES = {
  classic: { name: 'Classic', icon: '👀', sclera: () => geo('sclera', () => new THREE.BoxGeometry(0.046, 0.056, 0.014)), pupil: () => geo('pupil', () => new THREE.BoxGeometry(0.022, 0.028, 0.01)) },
  round: { name: 'Round', icon: '⚫', sclera: () => disc('e_round', 0.027), pupil: () => disc('p_round', 0.012) },
  big: { name: 'Big', icon: '🥺', sclera: () => disc('e_big', 0.037), pupil: () => disc('p_big', 0.017), y: 0.008, spread: 1.12 },
  beady: { name: 'Beady', icon: '•', sclera: null, pupil: () => disc('p_beady', 0.01) },
  sleepy: { name: 'Sleepy', icon: '😪', sclera: () => disc('e_round', 0.027), pupil: () => disc('p_round', 0.012), lids: true },
  cyclops: { name: 'Cyclops', icon: '👁️', sclera: () => disc('e_cyc', 0.052), pupil: () => disc('p_cyc', 0.023), cyclops: true, y: 0.012 },
};

export const NOSES = {
  pointy: { name: 'Pointy', icon: '🔺', geo: () => geo('nose', () => new THREE.ConeGeometry(0.018, 0.05, 4).rotateX(Math.PI / 2)), z: 0.005 },
  round: { name: 'Round', icon: '🔴', geo: () => geo('n_round', () => new THREE.IcosahedronGeometry(0.026, 1)), z: 0 },
  button: { name: 'Button', icon: '🔘', geo: () => geo('n_button', () => new THREE.IcosahedronGeometry(0.014, 1)), z: -0.004 },
  long: { name: 'Long', icon: '🥕', geo: () => geo('n_long', () => new THREE.ConeGeometry(0.016, 0.16, 5).rotateX(Math.PI / 2)), z: 0.06 },
  none: { name: 'None', icon: '🚫', geo: null },
};

export const EARS = {
  none: { name: 'None', icon: '🚫' },
  round: { name: 'Round', icon: '👂', geo: () => geo('ear_round', () => new THREE.IcosahedronGeometry(0.038, 1)) },
  elf: { name: 'Elf', icon: '🧝', geo: () => geo('ear_elf', () => new THREE.ConeGeometry(0.026, 0.1, 5)), elf: true },
  big: { name: 'Big', icon: '🐵', geo: () => geo('ear_big', () => new THREE.IcosahedronGeometry(0.06, 1)), big: true },
};

export const HAIR_COLORS = [0x2b1d14, 0x5a3a22, 0xe8c27a, 0xc2552a, 0x9a9a9a, 0xf2f2f2, 0x2a8cff, 0xff6fb5, 0x3fd06a, 0x8b5cf6];

/* ------------------------------------------------------------------ */
/* Hair                                                                */
/*                                                                     */
/* Two building blocks keep it low-poly but shaped like real cuts:     */
/*  - hairShell(): a cap that sits off the scalp with volume and stops */
/*    at a natural hairline (forehead, temples, above the ears, nape), */
/*  - lock(): a curved strand that tapers to a point, used for spikes, */
/*    quiffs, fringes, tails, dreads and flowing lengths.              */
/* Coordinates are for the round head; dress() fits them to others.   */
/* ------------------------------------------------------------------ */

const HX = 0.108;
const HY = 0.13;
const HZ = 0.115;
const TAU = Math.PI * 2;
const smooth = (t) => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;

/** Point on the scalp ellipsoid: theta = around the head (0 = face), phi = down from the crown; lift pushes it out. */
function scalp(theta, phi, lift = 0) {
  const k = 1 + lift;
  return new THREE.Vector3(HX * Math.sin(theta) * Math.sin(phi) * k, HY * Math.cos(phi) * k, HZ * Math.cos(theta) * Math.sin(phi) * k);
}

/** How far down (polar angle) the hair reaches at each angle around the head. */
function hairline(theta, o = {}) {
  let a = Math.abs(Math.atan2(Math.sin(theta), Math.cos(theta)));
  const front = o.front ?? 1.0;
  const temple = o.temple ?? 1.2;
  const side = o.side ?? 1.48;
  const back = o.back ?? 2.0;
  if (a < 0.85) return lerp(front, temple, smooth(a / 0.85));
  if (a < 1.6) return lerp(temple, side, smooth((a - 0.85) / 0.75));
  return lerp(side, back, smooth((a - 1.6) / (Math.PI - 1.6)));
}

let noiseSeed = 1;
const prand = () => ((noiseSeed = (noiseSeed * 16807) % 2147483647) / 2147483647);

/**
 * Hair cap. line: hairline shape. lift: volume (number or fn(theta, phi, u) with u = 0 crown -> 1 hairline).
 * from: optional fn(theta) giving where hair starts (for a bald top). arc: [start, end] to leave a gap (e.g. the face).
 */
function hairShell({ line = {}, lift = 0.05, from = null, arc = null, seg = 30, rings = 10, noise = 0, tuck = 0.55, seed = 3, point = null }) {
  noiseSeed = seed;
  const pos = [];
  const idx = [];
  const [t0, t1] = arc || [0, TAU];
  const cols = seg + 1;
  for (let j = 0; j <= rings; j++) {
    for (let i = 0; i < cols; i++) {
      const theta = t0 + ((t1 - t0) * i) / seg;
      const end = hairline(theta, line);
      const start = from ? Math.min(from(theta), end - 0.05) : 0;
      const u = j / rings;
      const phi = lerp(start, end, u);
      let l = typeof lift === 'function' ? lift(theta, phi, u) : lift;
      if (j === rings) l *= tuck; // tuck the edge into the scalp
      if (from && j === 0) l *= tuck;
      const wrapped = !arc && i === seg; // close the seam exactly
      const n = noise && !wrapped && j > 0 ? (prand() - 0.5) * noise : 0;
      let p = scalp(theta, phi, Math.max(0.005, l + n));
      if (point) p = point(theta, phi, u, p, n);
      pos.push(p.x, p.y, p.z);
    }
  }
  for (let j = 0; j < rings; j++) {
    for (let i = 0; i < seg; i++) {
      const a = j * cols + i;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  // Make sure faces point outward.
  const p0 = new THREE.Vector3().fromArray(pos, idx[cols * 3 * 2] * 3);
  const p1 = new THREE.Vector3().fromArray(pos, idx[cols * 3 * 2 + 1] * 3);
  const p2 = new THREE.Vector3().fromArray(pos, idx[cols * 3 * 2 + 2] * 3);
  const nrm = p1.clone().sub(p0).cross(p2.clone().sub(p0));
  if (nrm.dot(p0) < 0) {
    for (let k = 0; k < idx.length; k += 3) [idx[k + 1], idx[k + 2]] = [idx[k + 2], idx[k + 1]];
    g.setIndex(idx);
  }
  g.computeVertexNormals();
  return g;
}

/** A tapered, curved strand along points. flat < 1 makes it a ribbon (in the binormal direction). */
function lockGeo(points, { r = 0.02, flat = 0.6, sides = 5, taper = 0.95, seg = 8, roll = 0 }) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => (Array.isArray(p) ? new THREE.Vector3(...p) : p)));
  const frames = curve.computeFrenetFrames(seg, false);
  const pos = [];
  const idx = [];
  const P = new THREE.Vector3();
  for (let s = 0; s <= seg; s++) {
    const t = s / seg;
    curve.getPointAt(t, P);
    const N = frames.normals[s];
    const B = frames.binormals[s];
    const rad = Math.max(0.0012, r * (1 - taper * t));
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * TAU + roll;
      pos.push(
        P.x + (N.x * Math.cos(a) + B.x * Math.sin(a) * flat) * rad,
        P.y + (N.y * Math.cos(a) + B.y * Math.sin(a) * flat) * rad,
        P.z + (N.z * Math.cos(a) + B.z * Math.sin(a) * flat) * rad,
      );
    }
  }
  for (let s = 0; s < seg; s++) {
    for (let k = 0; k < sides; k++) {
      const a = s * sides + k;
      const b = s * sides + ((k + 1) % sides);
      idx.push(a, a + sides, b, b, a + sides, b + sides);
    }
  }
  // Cap the root.
  const c = pos.length / 3;
  curve.getPointAt(0, P);
  pos.push(P.x, P.y, P.z);
  for (let k = 0; k < sides; k++) idx.push(c, (k + 1) % sides, k);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const lock = (m, points, opts) => mesh(lockGeo(points, opts), m);

/** A lock that grows out of the scalp at (theta, phi): goes `out` along the surface normal, then follows `path` offsets. */
function rootedLock(m, theta, phi, path, opts) {
  const root = scalp(theta, phi, 0.02);
  const n = scalp(theta, phi, 1).sub(scalp(theta, phi, 0)).normalize();
  const pts = [root, ...path.map((p) => (typeof p === 'function' ? p(root, n) : root.clone().add(new THREE.Vector3(...p))))];
  return lock(m, pts, opts);
}

const tie = (color = 0xd62839) => mat(color, { roughness: 0.5 });

export const HAIR = {
  none: { name: 'Bald', icon: '🥚' },
  crew: {
    name: 'Crew cut',
    icon: '💈',
    // Short and even, a little longer on top, with a clean hairline.
    build: (m) => [mesh(hairShell({ line: { front: 1.02, temple: 1.18, side: 1.42, back: 1.95 }, lift: (t, p, u) => 0.035 + 0.03 * (1 - u), noise: 0.006 }), m)],
  },
  mohawk: {
    name: 'Mohawk',
    icon: '🦔',
    build: (m) => {
      // Shaved sides (a thin stubble layer) and a tall crest of flattened blades down the middle.
      const out = [mesh(hairShell({ line: { front: 1.05, temple: 1.2, side: 1.45, back: 1.95 }, lift: 0.012 }), m)];
      for (let i = 0; i < 10; i++) {
        const phi = -0.95 + i * 0.32; // front of the head to the back, over the top
        const theta = phi < 0 ? 0 : Math.PI;
        const h = 0.075 + 0.05 * Math.sin(((i + 0.5) / 10) * Math.PI);
        out.push(rootedLock(m, theta, Math.abs(phi), [(root, n) => root.clone().addScaledVector(n, h * 0.6).add(new THREE.Vector3(0, 0, -0.012)), (root, n) => root.clone().addScaledVector(n, h).add(new THREE.Vector3(0, 0, -0.03))], { r: 0.034, flat: 0.28, sides: 4, seg: 4, taper: 0.97 }));
      }
      return out;
    },
  },
  afro: {
    name: 'Afro',
    icon: '🌳',
    // A big round cloud centred a little up and back, blending into the hairline at the face.
    build: (m) => {
      const C = new THREE.Vector3(0, 0.05, -0.03);
      const R = 0.205;
      return [
        mesh(
          hairShell({
            line: { front: 1.0, temple: 1.28, side: 1.65, back: 2.2 },
            lift: 0.02,
            noise: 0.06,
            seg: 28,
            rings: 11,
            point: (t, p, u, onScalp, n) => {
              const d = new THREE.Vector3(Math.sin(t) * Math.sin(p), Math.cos(p), Math.cos(t) * Math.sin(p));
              const cloud = C.clone().addScaledVector(d, R * (1 + n * 0.8));
              // Fade back to the scalp only right at the hairline.
              const k = 1 - smooth(Math.max(0, (u - 0.8) / 0.2));
              return onScalp.clone().lerp(cloud, k);
            },
          }),
          m,
        ),
      ];
    },
  },
  spiky: {
    name: 'Spiky',
    icon: '⚡',
    build: (m) => {
      const out = [mesh(hairShell({ lift: 0.035, noise: 0.004 }), m)];
      noiseSeed = 11;
      for (let i = 0; i < 16; i++) {
        const theta = (i / 16) * TAU * 1.618;
        const phi = 0.15 + (i % 4) * 0.25 + prand() * 0.1;
        if (phi > hairline(theta) - 0.2) continue;
        const len = 0.06 + prand() * 0.04;
        out.push(rootedLock(m, theta, phi, [(r, n) => r.clone().addScaledVector(n, len * 0.55).add(new THREE.Vector3(0, 0.012, -0.012)), (r, n) => r.clone().addScaledVector(n, len).add(new THREE.Vector3(0, 0.02, -0.025))], { r: 0.026, flat: 0.55, sides: 4, seg: 4 }));
      }
      return out;
    },
  },
  ponytail: {
    name: 'Ponytail',
    icon: '🎀',
    build: (m) => [
      // Pulled back sleek, gathered at the back, tail swinging down.
      mesh(hairShell({ line: { front: 1.0, temple: 1.22, side: 1.5, back: 1.85 }, lift: (t, p, u) => 0.03 + 0.02 * Math.max(0, -Math.cos(t)) * u, noise: 0.003 }), m),
      lock(m, [[0, 0.04, -0.132], [0, 0.0, -0.17], [0, -0.07, -0.19], [0, -0.16, -0.175], [0, -0.25, -0.145]], { r: 0.042, flat: 0.75, sides: 6, taper: 0.8, seg: 10 }),
      at(mesh(new THREE.TorusGeometry(0.03, 0.01, 5, 12), tie()), 0, 0.035, -0.135, 0.3),
    ],
  },
  bowl: {
    name: 'Bowl cut',
    icon: '🥣',
    // A rounded helmet with a straight fringe at the brow and a level hem all the way round.
    build: (m) => [mesh(hairShell({ line: { front: 1.04, temple: 1.14, side: 1.3, back: 1.36 }, lift: (t, p, u) => 0.08 + 0.05 * u, tuck: 0.97, noise: 0.003, rings: 12 }), m)],
  },
  long: {
    name: 'Long',
    icon: '💇',
    build: (m) => {
      const out = [mesh(hairShell({ line: { front: 1.0, temple: 1.22, side: 1.55, back: 2.0 }, lift: 0.045, noise: 0.004 }), m)];
      // Curtain down the back.
      for (let i = 0; i < 9; i++) {
        const theta = Math.PI * (0.62 + (i / 8) * 0.76);
        const s = scalp(theta, hairline(theta, { side: 1.55 }) - 0.1, 0.05);
        const out2 = s.clone().multiplyScalar(1.25);
        out.push(lock(m, [s, [out2.x, s.y - 0.08, out2.z], [out2.x * 1.05, s.y - 0.2, out2.z], [out2.x, s.y - 0.32, out2.z * 0.95]], { r: 0.036, flat: 0.45, sides: 5, taper: 0.6, seg: 7 }));
      }
      // Locks framing the face, falling in front of the shoulders.
      for (const sg of [-1, 1]) {
        for (const k of [0, 1]) {
          const x = sg * (0.1 + k * 0.02);
          out.push(lock(m, [[x * 0.95, 0.07, 0.06 - k * 0.03], [x * 1.12, -0.03, 0.05 - k * 0.03], [x * 1.18, -0.15, 0.04 - k * 0.03], [x * 1.15, -0.27, 0.05]], { r: 0.03, flat: 0.5, sides: 5, taper: 0.7, seg: 7 }));
        }
      }
      return out;
    },
  },
  pigtails: {
    name: 'Pigtails',
    icon: '👧',
    build: (m) => {
      const out = [mesh(hairShell({ line: { front: 0.98, temple: 1.2, side: 1.5, back: 1.95 }, lift: 0.035, noise: 0.003 }), m)];
      for (const s of [-1, 1]) {
        out.push(lock(m, [[s * 0.11, 0.07, -0.03], [s * 0.17, 0.05, -0.04], [s * 0.2, -0.04, -0.03], [s * 0.19, -0.14, -0.01], [s * 0.16, -0.22, 0.01]], { r: 0.04, flat: 0.75, sides: 6, taper: 0.85, seg: 9 }));
        out.push(at(mesh(new THREE.TorusGeometry(0.026, 0.009, 4, 12), tie(0xff6fb5)), s * 0.125, 0.07, -0.032, 0, 0, Math.PI / 2 + s * 0.4));
      }
      return out;
    },
  },
  bun: {
    name: 'Bun',
    icon: '🍙',
    build: (m) => {
      const bun = mesh(hairShell({ line: { front: 2.2, temple: 2.2, side: 2.2, back: 2.2 }, lift: 0, seg: 12, rings: 6, noise: 0 }), m);
      bun.scale.setScalar(0.42);
      bun.position.set(0, 0.11, -0.085);
      bun.rotation.x = -0.6;
      return [
        mesh(hairShell({ line: { front: 1.0, temple: 1.2, side: 1.48, back: 1.9 }, lift: 0.03, noise: 0.003 }), m),
        bun,
        // A few wraps around the bun.
        at(mesh(new THREE.TorusGeometry(0.045, 0.009, 4, 14), m), 0, 0.1, -0.08, -0.6 + Math.PI / 2),
      ];
    },
  },
  professor: {
    name: 'Professor',
    icon: '🧑‍🏫',
    // Bald on top, a fluffy horseshoe round the sides and back.
    build: (m) => [mesh(hairShell({ line: { side: 1.62, back: 2.05 }, from: () => 1.12, arc: [0.95, TAU - 0.95], lift: (t, p, u) => 0.05 + 0.04 * Math.sin(u * Math.PI), noise: 0.03, rings: 5, seg: 22 }), m)],
  },
  pompadour: {
    name: 'Pompadour',
    icon: '🕺',
    build: (m) => {
      // Short sides, and a big solid quiff that rises at the front and rolls back over the top.
      const out = [
        mesh(
          hairShell({
            line: { front: 1.0, temple: 1.18, side: 1.42, back: 1.95 },
            lift: (t, p, u) => 0.03 + 0.62 * Math.max(0, Math.cos(t)) ** 1.5 * Math.exp(-(((p - 0.62) / 0.5) ** 2)),
            noise: 0.004,
            rings: 12,
          }),
          m,
        ),
      ];
      // Soft combed ridges laid into the quiff surface, not sticking out of it.
      for (const x of [-0.03, 0, 0.03]) {
        out.push(lock(m, [[x, 0.15, 0.115], [x, 0.19, 0.075], [x * 0.9, 0.185, 0.0], [x * 0.8, 0.155, -0.06]], { r: 0.022, flat: 0.3, sides: 5, taper: 0.6, seg: 8 }));
      }
      return out;
    },
  },
  slick: {
    name: 'Slicked back',
    icon: '🕴️',
    build: (m) => {
      const out = [mesh(hairShell({ line: { front: 1.0, temple: 1.22, side: 1.45, back: 1.95 }, lift: (t, p, u) => 0.03 + 0.025 * Math.max(0, Math.cos(t)) * (1 - u) }), m)];
      // Comb grooves running from the hairline to the back.
      for (let i = 0; i < 7; i++) {
        const t = (i - 3) * 0.16;
        const pts = [];
        for (let k = 0; k <= 5; k++) {
          const phi = 0.95 - k * 0.42; // over the crown and down the back
          pts.push(phi >= 0 ? scalp(t, phi, 0.06) : scalp(Math.PI - t, -phi, 0.06));
        }
        out.push(lock(m, pts, { r: 0.011, flat: 0.45, sides: 4, taper: 0.4, seg: 10 }));
      }
      return out;
    },
  },
  curly: {
    name: 'Curly',
    icon: '🌀',
    build: (m) => {
      const out = [mesh(hairShell({ line: { front: 1.0, temple: 1.2, side: 1.5, back: 1.95 }, lift: 0.07, noise: 0.025 }), m)];
      noiseSeed = 5;
      const ring = new THREE.TorusGeometry(0.019, 0.008, 4, 7);
      for (let i = 0; i < 46; i++) {
        const theta = i * 2.4;
        const phi = Math.acos(1 - (i / 46) * 1.4);
        if (phi > hairline(theta) - 0.05) continue;
        const p = scalp(theta, phi, 0.1 + prand() * 0.03);
        const c = mesh(ring, m);
        c.position.copy(p);
        c.lookAt(p.clone().multiplyScalar(2));
        c.rotateX(prand() * 1.2);
        c.rotateY(prand() * 1.2);
        out.push(c);
      }
      return out;
    },
  },
  dreads: {
    name: 'Dreadlocks',
    icon: '🦁',
    build: (m) => {
      const out = [mesh(hairShell({ lift: 0.035, noise: 0.006 }), m)];
      noiseSeed = 9;
      for (let i = 0; i < 17; i++) {
        const theta = 0.6 + (i / 16) * (TAU - 1.2);
        const phi = hairline(theta) - 0.25 - (i % 2) * 0.25;
        const root = scalp(theta, phi, 0.05);
        const outward = root.clone().setY(0).normalize();
        const len = 0.24 + prand() * 0.08;
        out.push(lock(m, [root, root.clone().addScaledVector(outward, 0.03).add(new THREE.Vector3(0, -0.04, 0)), root.clone().addScaledVector(outward, 0.05).add(new THREE.Vector3((prand() - 0.5) * 0.03, -len * 0.6, 0)), root.clone().addScaledVector(outward, 0.05).add(new THREE.Vector3((prand() - 0.5) * 0.04, -len, 0))], { r: 0.017, flat: 1, sides: 5, taper: 0.25, seg: 7 }));
      }
      return out;
    },
  },
  braids: {
    name: 'Braids',
    icon: '🪢',
    build: (m) => {
      const out = [mesh(hairShell({ line: { front: 0.98, temple: 1.2, side: 1.5, back: 1.9 }, lift: 0.03, noise: 0.003 }), m)];
      // Centre parting.
      out.push(lock(m, [scalp(0, 0.95, 0.04), scalp(0, 0.45, 0.045), scalp(0, 0.02, 0.045), scalp(Math.PI, 0.45, 0.045)], { r: 0.004, flat: 1, sides: 3, taper: 0, seg: 6 }));
      out[out.length - 1].material = mat(0x000000, { opacity: 0.25 });
      const g = new THREE.IcosahedronGeometry(0.024, 0);
      for (const s of [-1, 1]) {
        for (let i = 0; i < 9; i++) {
          const b = mesh(g, m);
          b.position.set(s * (0.11 + i * 0.006), 0.0 - i * 0.032, 0.0 + i * 0.012);
          b.scale.set(1.05, 1.25, 0.8);
          b.rotation.z = s * (i % 2 ? 0.55 : -0.55);
          out.push(b);
        }
        out.push(at(mesh(new THREE.TorusGeometry(0.017, 0.007, 4, 10), tie(0xffd23f)), s * 0.165, -0.3, 0.11, Math.PI / 2));
        out.push(lock(m, [[s * 0.165, -0.305, 0.112], [s * 0.168, -0.34, 0.115], [s * 0.17, -0.37, 0.118]], { r: 0.018, flat: 0.8, sides: 5, taper: 0.9, seg: 3 }));
      }
      return out;
    },
  },
  emo: {
    name: 'Emo fringe',
    icon: '🖤',
    build: (m) => {
      const out = [mesh(hairShell({ line: { front: 1.0, temple: 1.2, side: 1.5, back: 2.0 }, lift: 0.045, noise: 0.006 }), m)];
      // Long side-swept fringe over one eye.
      for (let i = 0; i < 4; i++) {
        const o = i * 0.012;
        out.push(lock(m, [[0.05 - o, 0.115, 0.06], [0.0 - o, 0.1, 0.11], [-0.04 - o, 0.06, 0.125], [-0.065 - o, 0.01, 0.12], [-0.08 - o * 0.5, -0.03, 0.105]], { r: 0.022, flat: 0.35, sides: 4, taper: 0.85, seg: 8 }));
      }
      // Choppy layers at the back.
      for (let i = 0; i < 5; i++) out.push(rootedLock(m, Math.PI * (0.7 + i * 0.15), 1.7, [[0, -0.05, 0], [0, -0.1, 0]], { r: 0.024, flat: 0.4, sides: 4, seg: 4 }));
      return out;
    },
  },
  topknot: {
    name: 'Top knot',
    icon: '🥷',
    build: (m) => {
      const bun = mesh(hairShell({ line: { front: 2.2, temple: 2.2, side: 2.2, back: 2.2 }, lift: 0, seg: 12, rings: 6 }), m);
      bun.scale.setScalar(0.33);
      bun.position.set(0, 0.165, -0.025);
      return [
        mesh(hairShell({ line: { front: 1.05, temple: 1.2, side: 1.42, back: 1.95 }, lift: 0.01 }), m), // shaved sides
        mesh(hairShell({ line: { front: 0.75, temple: 0.72, side: 0.7, back: 0.8 }, lift: 0.05, noise: 0.004 }), m), // longer hair on top, pulled up
        bun,
        at(mesh(new THREE.TorusGeometry(0.028, 0.008, 4, 12), tie()), 0, 0.142, -0.022, Math.PI / 2),
      ];
    },
  },
  mullet: {
    name: 'Mullet',
    icon: '🎸',
    build: (m) => {
      // Business in the front: short top and sides...
      const out = [mesh(hairShell({ line: { front: 1.02, temple: 1.18, side: 1.4, back: 1.9 }, lift: (t, p, u) => 0.04 + 0.02 * (1 - u), noise: 0.005 }), m)];
      // ...party in the back: long locks to the neck, flicking out.
      for (let i = 0; i < 9; i++) {
        const theta = Math.PI * (0.68 + (i / 8) * 0.64);
        const root = scalp(theta, 1.75, 0.05);
        const o = root.clone().setY(0).normalize();
        out.push(lock(m, [root, root.clone().addScaledVector(o, 0.01).add(new THREE.Vector3(0, -0.07, 0)), root.clone().addScaledVector(o, 0.02).add(new THREE.Vector3(0, -0.15, 0)), root.clone().addScaledVector(o, 0.06).add(new THREE.Vector3(0, -0.19, 0))], { r: 0.03, flat: 0.45, sides: 5, taper: 0.85, seg: 7 }));
      }
      return out;
    },
  },
  anime: {
    name: 'Anime spikes',
    icon: '🌟',
    build: (m) => {
      const out = [mesh(hairShell({ lift: 0.06 }), m)];
      const spikes = [[0, 0.1, [0, 0.09, -0.04]], [0.7, 0.45, [0.07, 0.07, -0.04]], [-0.7, 0.45, [-0.07, 0.07, -0.04]], [2.3, 0.8, [0.08, 0.04, -0.09]], [-2.3, 0.8, [-0.08, 0.04, -0.09]], [Math.PI, 0.9, [0, 0.03, -0.13]], [1.5, 1.0, [0.12, 0.0, -0.03]], [-1.5, 1.0, [-0.12, 0.0, -0.03]], [2.8, 1.35, [0.04, -0.04, -0.12]], [-2.8, 1.35, [-0.04, -0.04, -0.12]]];
      for (const [t, p, d] of spikes) out.push(rootedLock(m, t, p, [[d[0] * 0.5, d[1] * 0.6, d[2] * 0.5], d], { r: 0.05, flat: 0.45, sides: 4, seg: 5, taper: 0.97 }));
      // Bangs hanging over the forehead.
      for (const x of [-0.05, 0, 0.05]) out.push(lock(m, [[x, 0.13, 0.08], [x * 1.1, 0.1, 0.125], [x * 1.25, 0.055, 0.13]], { r: 0.03, flat: 0.4, sides: 4, seg: 5 }));
      return out;
    },
  },
  bob: {
    name: 'Bob',
    icon: '💁',
    // Blunt fringe, jaw-length sides that curve in at the ends.
    build: (m) => [mesh(hairShell({ line: { front: 1.02, temple: 1.5, side: 1.9, back: 1.95 }, lift: (t, p, u) => 0.05 + 0.1 * Math.sin(u * Math.PI * 0.85) * (Math.abs(Math.atan2(Math.sin(t), Math.cos(t))) > 0.7 ? 1 : 0.15), tuck: 0.6, noise: 0.003 }), m)],
  },
  combover: {
    name: 'Comb-over',
    icon: '🧓',
    build: (m) => {
      const out = [mesh(hairShell({ line: { side: 1.58, back: 2.0 }, from: () => 1.15, arc: [0.9, TAU - 0.9], lift: 0.035, rings: 4, seg: 20 }), m)];
      // A few long strands combed over from one side.
      for (let i = 0; i < 9; i++) {
        const t0 = 0.42 + i * 0.05;
        const pts = [];
        for (let k = 0; k <= 6; k++) {
          const th = -Math.PI / 2 + (k / 6) * Math.PI; // from one side over the top to the other
          const z = (t0 - 0.62) * 0.4;
          // Follow the scalp: shrink the arc for strands off the centre line.
          const fit = Math.sqrt(Math.max(0.2, 1 - (z / HZ) ** 2)) * 1.025;
          pts.push(new THREE.Vector3(HX * Math.sin(th) * fit, HY * Math.cos(th) * fit, z));
        }
        out.push(lock(m, pts, { r: 0.011, flat: 0.22, sides: 4, taper: 0.4, seg: 12 }));
      }
      return out;
    },
  },
  flattop: {
    name: 'Flat top',
    icon: '🟫',
    build: (m) => {
      // Tight sides, then a tall block with a dead-flat top.
      const top = 0.205;
      return [
        mesh(
          hairShell({
            line: { front: 1.02, temple: 1.18, side: 1.42, back: 1.95 },
            lift: (t, p) => {
              const y = HY * Math.cos(p);
              const want = y > 0.06 ? Math.min(top, 0.06 + (y - 0.06) * 3) : y;
              return Math.max(0.02, want / Math.max(0.01, y) - 1 + 0.02);
            },
            seg: 32,
            rings: 12,
          }),
          m,
        ),
      ];
    },
  },
};

export const BEARDS = {
  none: { name: 'None', icon: '🚫' },
  full: {
    name: 'Full beard',
    icon: '🧔',
    build: (m) => {
      const b = mesh(new THREE.IcosahedronGeometry(0.1, 1), m);
      b.scale.set(1.08, 0.78, 0.78);
      return [at(b, 0, -0.075, 0.035)];
    },
  },
  goatee: { name: 'Goatee', icon: '🐐', build: (m) => [at(mesh(new THREE.ConeGeometry(0.03, 0.07, 6), m), 0, -0.1, 0.095, Math.PI)] },
  chinstrap: { name: 'Chin strap', icon: '〰️', build: (m) => [at(mesh(new THREE.TorusGeometry(0.1, 0.014, 5, 16, Math.PI), m), 0, -0.06, 0, Math.PI / 2 - 0.25)] },
  sideburns: {
    name: 'Sideburns',
    icon: '🎸',
    build: (m) => [-1, 1].map((s) => at(mesh(new THREE.BoxGeometry(0.022, 0.08, 0.045), m), s * 0.1, -0.005, 0.03)),
  },
  wizard: {
    name: 'Wizard beard',
    icon: '🧙',
    build: (m) => [at(mesh(new THREE.ConeGeometry(0.075, 0.3, 8), m), 0, -0.2, 0.07, Math.PI - 0.15), at(mesh(new THREE.IcosahedronGeometry(0.075, 1), m), 0, -0.07, 0.05)],
  },
};

/* Body builds: per-part [x, y, z] scale of the visible body mesh. */
const L = (k) => [k, 1, k];
export const BUILDS = {
  slim: { name: 'Slim', icon: '🦒', chest: [0.72, 1, 0.72], pelvis: [0.78, 1, 0.8], upperArm: L(0.68), forearm: L(0.68), thigh: L(0.72), shin: L(0.72), hand: [0.85, 1, 0.85] },
  normal: { name: 'Normal', icon: '🧍' },
  chunky: { name: 'Chunky', icon: '🐻', chest: [1.42, 1, 1.5], pelvis: [1.42, 1.08, 1.42], upperArm: L(1.45), forearm: L(1.4), thigh: L(1.32), shin: L(1.28), hand: [1.2, 1, 1.2] },
  buff: { name: 'Buff', icon: '💪', chest: [1.6, 1.08, 1.35], pelvis: [0.95, 1, 1], upperArm: L(1.8), forearm: L(1.6), thigh: L(1.3), shin: L(1.1), hand: [1.3, 1.1, 1.3] },
  round: { name: 'Round belly', icon: '🫃', chest: [1.35, 1, 1.95], pelvis: [1.45, 1.12, 1.8], upperArm: L(0.95), forearm: L(0.95) },
};

export const FEET = {
  tiny: { name: 'Tiny', icon: '🩴', scale: [0.7, 0.8, 0.65] },
  normal: { name: 'Normal', icon: '👞', scale: [1, 1, 1] },
  clown: { name: 'Clown shoes', icon: '🤡', scale: [1.55, 1.15, 1.9] },
};

/** Which build entry a part uses (upperArmL -> upperArm). */
export function buildScale(build, partName) {
  const b = BUILDS[build];
  if (!b) return null;
  const key = partName.replace(/[LR]$/, '');
  return b[key] || null;
}

export { at as place };
export { mesh };

/* ------------------------------------------------------------------ */
/* Style: surface finish, patterns, joints, eye colour, face markings  */
/* ------------------------------------------------------------------ */

export const FINISHES = {
  matte: { name: 'Matte', icon: '🧱', roughness: 1, metalness: 0 },
  satin: { name: 'Satin', icon: '🪵' }, // the skin's own finish
  glossy: { name: 'Glossy', icon: '✨', roughness: 0.12, metalness: 0.05 },
  metallic: { name: 'Metallic', icon: '🔩', roughness: 0.3, metalness: 0.55, sheen: 0.22 },
  glow: { name: 'Glow', icon: '💡', glow: 0.55 },
};

export const PATTERNS = {
  none: { name: 'None', icon: '🚫' },
  stripes: { name: 'Stripes', icon: '🦓' },
  spots: { name: 'Spots', icon: '🐆' },
  camo: { name: 'Camo', icon: '🪖' },
  checker: { name: 'Checker', icon: '🏁' },
  zigzag: { name: 'Zigzag', icon: '⚡' },
  stars: { name: 'Stars', icon: '⭐' },
};

export const JOINT_STYLES = {
  balls: { name: 'Balls', icon: '⚪' },
  big: { name: 'Big balls', icon: '🔵', scale: 1.45 },
  cubes: { name: 'Cubes', icon: '🧊', geo: (r) => geo(`jc${r}`, () => new THREE.BoxGeometry(r * 1.6, r * 1.6, r * 1.6)) },
  gems: { name: 'Gems', icon: '💎', geo: (r) => geo(`jg${r}`, () => new THREE.OctahedronGeometry(r * 1.25, 0)) },
  glow: { name: 'Glowing', icon: '🔆' },
  hidden: { name: 'Hidden', icon: '🫥', hidden: true },
};

export const EYE_COLORS = [null, 0x111111, 0x2a8cff, 0x3fd06a, 0xe8213a, 0x8b5cf6, 0xffc93c, 0xff6fb5, 0x00e5ff];

export const MARKINGS = {
  none: { name: 'None', icon: '🚫' },
  freckles: { name: 'Freckles', icon: '🍪' },
  blush: { name: 'Blush', icon: '😊' },
  warpaint: { name: 'War paint', icon: '🪶' },
  scar: { name: 'Scar', icon: '⚔️' },
  stitches: { name: 'Stitches', icon: '🧵' },
  clown: { name: 'Clown paint', icon: '🎪' },
};

export const TEMPERAMENTS = {
  brave: { name: 'Brave', icon: '🦁' },
  normal: { name: 'Normal', icon: '🙂' },
  scaredy: { name: 'Scaredy-cat', icon: '🐱' },
};
export const ENERGIES = {
  lazy: { name: 'Lazy', icon: '🦥' },
  normal: { name: 'Normal', icon: '🚶' },
  hyper: { name: 'Hyper', icon: '⚡' },
};
export const WALKS = {
  normal: { name: 'Normal', icon: '🚶' },
  robot: { name: 'Robot', icon: '🤖' },
  sneaky: { name: 'Sneaky', icon: '🐾' },
  swagger: { name: 'Swagger', icon: '😎' },
  zombie: { name: 'Zombie', icon: '🧟' },
};

const css = (c) => '#' + (c & 0xffffff).toString(16).padStart(6, '0');
const textures = new Map();

/** Two-colour pattern texture (cached). */
function patternTexture(kind, base, ink) {
  const key = `${kind}_${base}_${ink}`;
  let t = textures.get(key);
  if (t) return t;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = css(base);
  x.fillRect(0, 0, 128, 128);
  x.fillStyle = css(ink);
  x.strokeStyle = css(ink);
  // A fixed seed keeps the spots/camo identical between rebuilds.
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  if (kind === 'stripes') {
    for (let i = 0; i < 4; i++) x.fillRect(0, i * 32, 128, 13);
  } else if (kind === 'spots') {
    for (let i = 0; i < 14; i++) {
      x.beginPath();
      x.arc(rnd() * 128, rnd() * 128, 5 + rnd() * 8, 0, Math.PI * 2);
      x.fill();
    }
  } else if (kind === 'camo') {
    const tones = [ink, new THREE.Color(base).lerp(new THREE.Color(ink), 0.5).getHex(), new THREE.Color(base).multiplyScalar(0.6).getHex()];
    for (let i = 0; i < 22; i++) {
      x.fillStyle = css(tones[i % 3]);
      x.beginPath();
      const cx = rnd() * 128;
      const cy = rnd() * 128;
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * Math.PI * 2;
        const r = 8 + rnd() * 14;
        k ? x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r) : x.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      }
      x.fill();
    }
  } else if (kind === 'checker') {
    for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) if ((i + k) % 2) x.fillRect(i * 32, k * 32, 32, 32);
  } else if (kind === 'zigzag') {
    x.lineWidth = 9;
    for (let row = 0; row < 4; row++) {
      x.beginPath();
      for (let i = 0; i <= 8; i++) x.lineTo(i * 16, row * 32 + 8 + (i % 2) * 14);
      x.stroke();
    }
  } else if (kind === 'stars') {
    for (let i = 0; i < 10; i++) {
      const cx = rnd() * 128;
      const cy = rnd() * 128;
      const r = 7 + rnd() * 5;
      x.beginPath();
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2 - Math.PI / 2;
        const rr = k % 2 ? r * 0.45 : r;
        k ? x.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr) : x.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
      }
      x.fill();
    }
  }
  t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2, 2);
  textures.set(key, t);
  return t;
}

const styled = new Map();

/**
 * The material a body/joint mesh should use for this style: skin colour with
 * the chosen finish, pattern and joint glow. Cached so meshes share it.
 */
export function styleMaterial(base, role, look) {
  const finish = FINISHES[look.finish] || FINISHES.satin;
  const pattern = role === 'body' ? look.pattern || 'none' : 'none';
  const glowJoint = role === 'joint' && look.jointStyle === 'glow';
  if (finish === FINISHES.satin && pattern === 'none' && !glowJoint) return base;
  const key = `${base.uuid}|${look.finish}|${pattern}|${look.patternColor}|${glowJoint}`;
  let m = styled.get(key);
  if (m) return m;
  const color = base.color.getHex();
  m = new THREE.MeshStandardMaterial({
    color: pattern !== 'none' ? 0xffffff : color,
    map: pattern !== 'none' ? patternTexture(pattern, color, look.patternColor ?? 0x1c1c22) : null,
    flatShading: true,
    roughness: finish.roughness ?? base.roughness,
    metalness: finish.metalness ?? base.metalness,
    emissive: base.emissive.clone(),
    emissiveIntensity: base.emissiveIntensity,
  });
  if (finish.sheen) {
    m.emissive.set(color).multiplyScalar(finish.sheen);
    m.emissiveIntensity = 1;
  }
  if (finish.glow) {
    m.emissive.set(color);
    m.emissiveIntensity = finish.glow;
    if (pattern !== 'none') m.emissiveMap = m.map;
  }
  if (glowJoint) {
    m.emissive.set(color);
    m.emissiveIntensity = 1.3;
  }
  styled.set(key, m);
  return m;
}

/** Depth of the head's front surface at (x, y), so markings sit on it rather than float. */
function surfaceZ(shapeId, hs, x, y) {
  if (shapeId === 'square') return hs.front;
  const fx = Math.min(0.98, Math.abs(x) / hs.side);
  if (shapeId === 'can' || shapeId === 'hex') return hs.front * Math.sqrt(1 - fx * fx);
  const fy = Math.min(0.98, Math.abs(y) / hs.top);
  return hs.front * Math.sqrt(Math.max(0.05, 1 - fx * fx - fy * fy));
}

/** Face markings, built in head space for a head of this shape. */
export function buildMarkings(kind, hs, shapeId = 'round') {
  const out = [];
  const sx = hs.side / 0.108;
  const put = (m, x, y, lift = 0.003, rz = 0) => {
    const px = x * sx;
    m.position.set(px, y, surfaceZ(shapeId, hs, px, y) + lift);
    // Turn to follow the curve a little.
    m.rotation.set(-y * 2.2, (px / hs.side) * 0.9, rz);
    m.castShadow = false;
    out.push(m);
    return m;
  };
  const flat = (w, h, color, opts) => mesh(new THREE.PlaneGeometry(w, h), mat(color, { roughness: 1, ...opts }), { cast: false });
  const dot = (r, color, opts) => mesh(new THREE.CircleGeometry(r, 8), mat(color, { roughness: 1, ...opts }), { cast: false });
  if (kind === 'freckles') {
    for (const [x, y] of [[0.033, -0.012], [0.047, -0.019], [0.058, -0.008], [0.04, -0.026], [-0.033, -0.012], [-0.047, -0.019], [-0.058, -0.008], [-0.04, -0.026]]) {
      put(dot(0.0045, 0x7a4a26), x, y);
    }
  } else if (kind === 'blush') {
    for (const s of [-1, 1]) put(dot(0.017, 0xff7fa0, { opacity: 0.8 }), s * 0.055, -0.022).scale.set(1.4, 0.8, 1);
  } else if (kind === 'warpaint') {
    for (const s of [-1, 1]) for (const y of [-0.016, -0.03]) put(flat(0.048, 0.007, 0x1a1a1a), s * 0.048, y, 0.003, s * 0.1);
    put(flat(0.012, 0.045, 0xd62839), 0, 0.075);
  } else if (kind === 'scar') {
    put(flat(0.011, 0.085, 0x8a3b2e), 0.046, 0.03, 0.004, -0.35);
    for (let i = 0; i < 4; i++) put(flat(0.022, 0.004, 0x5a2418), 0.033 + i * 0.009, 0.062 - i * 0.022, 0.005, -0.35);
  } else if (kind === 'stitches') {
    put(flat(0.2, 0.004, 0x222222), 0, 0.062);
    for (let i = 0; i < 9; i++) put(flat(0.004, 0.02, 0x222222), -0.08 + i * 0.02, 0.062, 0.004);
  } else if (kind === 'clown') {
    for (const s of [-1, 1]) {
      put(dot(0.034, 0xf8f6f2), s * 0.046, 0.024, 0.001);
      put(flat(0.01, 0.034, 0x2a4fa8), s * 0.046, 0.074);
    }
  }
  return out;
}
