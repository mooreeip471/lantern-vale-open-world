// The vale itself: terrain height, biomes, landmarks, paths and everything that
// stands in the world. Pure data and maths — no DOM — so the headless tests can
// walk the same ground the player does.
import { WORLD } from './config.js';

/** mulberry32: the same seed always grows the same vale (screenshots repeat). */
export function createRandom(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const dist2 = (ax, az, bx, bz) => (ax - bx) ** 2 + (az - bz) ** 2;
export const smoothstep = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const gauss = (x, z, cx, cz, height, radius) =>
  height * Math.exp(-dist2(x, z, cx, cz) / (radius * radius));

export const LANDMARKS = {
  start: { x: 24, z: 472, name: 'Lantern Hill' },
  village: { x: -60, z: 30, name: 'Coralroof Village' },
  windmill: { x: 158, z: -214, name: 'the windmill' },
  dock: { x: 196, z: -6, name: 'Mirror Lake dock' },
  island: { x: 500, z: -64, name: 'Shard Isle' },
  ruins: { x: 624, z: -516, name: 'the Ember Ruins' },
  beacon: { x: -548, z: -598, name: 'the Sunspire beacon' },
  stable: { x: 104, z: 104, name: 'the stable' },
  bridge: { x: -20, z: 196, name: 'Tealwater bridge' },
};

/** The river's centre line: it slides east and north until it meets the lake. */
export function riverZ(x) {
  return 214 + 38 * Math.sin(x * 0.0018 + 0.4) - 0.42 * Math.max(0, x + 40);
}

export function lakeDistance(x, z) {
  return Math.hypot((x - 486) / 302, (z + 42) / 248);
}

/** Ground height everywhere. The lake and river are carved below the water line. */
export function terrainHeight(x, z) {
  let h = 11 + 5 * Math.sin(x * 0.0035 + 1.7) * Math.cos(z * 0.0031)
    + 3 * Math.sin(x * 0.011) * Math.sin(z * 0.009);
  h += gauss(x, z, -560, -624, 392, 472);          // Sunspire
  h += gauss(x, z, -838, -372, 196, 308);          // its western shoulder
  h += gauss(x, z, 782, -772, 178, 330);           // far north-east peak
  h += gauss(x, z, 24, 486, 30, 252);              // Lantern Hill (the start)
  h += gauss(x, z, -540, 330, 34, 330);            // pinewood rise
  h += 27 * smoothstep(300, 130, Math.hypot(x - 624, z + 516)); // ruins plateau
  // Village terrace: gently flattened so the houses sit level.
  const villageFlat = smoothstep(215, 90, Math.hypot(x + 60, z - 30));
  h = lerp(h, 13, villageFlat * 0.88);
  // Mirror Lake, with Shard Isle rising out of it.
  const lake = lakeDistance(x, z);
  if (lake < 1.3) {
    const bed = -10 + 4 * lake;
    h = lerp(bed, h, smoothstep(0.86, 1.22, lake));
    h += gauss(x, z, 500, -64, 27, 76);
  }
  // Tealwater River, west of the lake.
  if (x < 330) {
    const d = Math.abs(z - riverZ(x));
    if (d < 96) h = lerp(-8, h, smoothstep(34, 96, d));
  }
  return h;
}

/** The bridge deck and the lake dock count as ground over the water. */
export function groundYAt(x, z) {
  const h = terrainHeight(x, z);
  if (Math.abs(x + 20) < 27 && z > 108 && z < 292) {
    const t = (z - 108) / 184;
    return Math.max(h, 13.5 + 5.5 * Math.sin(t * Math.PI));
  }
  if (x > 172 && x < 278 && z > -28 && z < 16) return Math.max(h, 8);
  return h;
}

export const isDeepWater = (x, z) => terrainHeight(x, z) < WORLD.waterY - 0.6;
export const onBridge = (x, z) => Math.abs(x + 20) < 27 && z > 108 && z < 292;
export const onDock = (x, z) => x > 172 && x < 278 && z > -28 && z < 16;

export function areaAt(x, z) {
  if (Math.hypot(x - 624, z + 516) < 250) return 'ruins';
  if (Math.hypot(x + 548, z + 598) < 360 || (x < -260 && terrainHeight(x, z) > 96)) return 'mountain';
  if (lakeDistance(x, z) < 1.12) return 'lake';
  if (Math.hypot(x + 60, z - 30) < 225) return 'village';
  if (x < -330 && z > -260) return 'pinewood';
  if (x < -180 && z < -300) return 'pinewood';
  if (Math.abs(z - riverZ(x)) < 78 && x < 330) return 'river';
  if (z > 330 && x > 120) return 'meadow';
  return 'vale';
}

/** Walkable routes: drawn as sandy paths, dotted on the map, lit by lantern posts. */
export const PATHS = [
  [[24, 472], [6, 360], [-14, 282], [-20, 196], [-26, 118], [-48, 52]],           // hill to village
  [[-48, 40], [60, 26], [150, 6], [200, -6]],                                     // village to dock
  [[-80, 10], [-210, -30], [-330, -6], [-452, 96], [-486, 168]],                  // village to pinewood
  [[-30, -30], [120, -150], [300, -268], [470, -392], [600, -492]],               // village to ruins
  [[-90, -40], [-230, -190], [-356, -348], [-452, -478], [-548, -598]],           // village to beacon
  [[24, 472], [170, 512], [300, 540], [430, 500]],                                // hill to meadow
];

export function distanceToPaths(x, z) {
  let best = Infinity;
  for (const path of PATHS) {
    for (let i = 0; i + 1 < path.length; i += 1) {
      const [ax, az] = path[i]; const [bx, bz] = path[i + 1];
      const dx = bx - ax; const dz = bz - az;
      const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
      best = Math.min(best, Math.hypot(x - (ax + dx * t), z - (az + dz * t)));
    }
  }
  return best;
}

export const HOUSES = [
  { x: -158, z: -42, w: 74, d: 60, h: 51, rot: 0.12, roof: '#d94f30', wall: '#f7e8c3' },
  { x: -58, z: -78, w: 84, d: 64, h: 60, rot: -0.06, roof: '#e4572e', wall: '#fbeed2' },
  { x: 48, z: -56, w: 68, d: 56, h: 48, rot: 0.2, roof: '#12808a', wall: '#f7e8c3' },
  { x: -174, z: 62, w: 66, d: 54, h: 46, rot: -0.18, roof: '#c94f6d', wall: '#f3dfae' },
  { x: 62, z: 66, w: 76, d: 60, h: 53, rot: 0.08, roof: '#d94f30', wall: '#fbeed2' },
  { x: -100, z: 126, w: 64, d: 52, h: 44, rot: 0.3, roof: '#e08a2e', wall: '#f7e8c3' },
  { x: 134, z: -124, w: 62, d: 52, h: 46, rot: -0.24, roof: '#6d3b63', wall: '#f3dfae' },
  { x: -248, z: 4, w: 60, d: 50, h: 44, rot: 0.42, roof: '#d94f30', wall: '#fbeed2' },
  { x: 124, z: 134, w: 88, d: 52, h: 40, rot: 0.05, roof: '#8a5a33', wall: '#e8cf96', stable: true },
];

export const NPC_DEFS = [
  { id: 'mira', name: 'Elder Mira', role: 'Keeper of the Vale', x: -44, z: 6, home: [-44, 6], wander: 26, cloak: '#6d3b63', skin: '#c98a5e', hair: '#e8e3d8' },
  { id: 'bram', name: 'Bram', role: 'Ferryman & fisher', x: 186, z: 22, home: [186, 22], wander: 20, cloak: '#12808a', skin: '#a96b42', hair: '#3a2a1c' },
  { id: 'pip', name: 'Pip', role: 'Village child', x: -6, z: 74, home: [-20, 66], wander: 74, cloak: '#e08a2e', skin: '#d99a68', hair: '#5a3a20', small: true },
  { id: 'sana', name: 'Sana', role: 'Stablehand', x: 84, z: 96, home: [84, 96], wander: 30, cloak: '#3f7d4e', skin: '#8a5636', hair: '#241812' },
  { id: 'fen', name: 'Old Fen', role: 'Pinewood hermit', x: -472, z: 196, home: [-472, 196], wander: 34, cloak: '#4a5d3a', skin: '#c98a5e', hair: '#d8d2c4' },
];

export const SHARD_DEFS = [
  { id: 'shard-pine', x: -492, z: 150, place: 'Whisper Pinewood' },
  { id: 'shard-isle', x: 500, z: -64, place: 'Shard Isle' },
  { id: 'shard-ruins', x: 668, z: -468, place: 'the Ember Ruins' },
  { id: 'shard-meadow', x: 308, z: 538, place: 'Firefly Meadow' },
  { id: 'shard-river', x: -196, z: 292, place: 'the Tealwater bank' },
];

export const WISP_DEFS = [
  { id: 'wisp-1', x: 588, z: -492, quest: true },
  { id: 'wisp-2', x: 656, z: -540, quest: true },
  { id: 'wisp-3', x: 620, z: -452, quest: true },
  { id: 'wisp-4', x: -420, z: 60, quest: false },
  { id: 'wisp-5', x: -240, z: -330, quest: false },
];

export const BERRY_DEFS = [
  [-120, 170], [150, 250], [-350, 240], [250, -190], [420, -330],
  [-60, -210], [90, 430], [560, 330],
].map(([x, z], i) => ({ id: `berry-${i}`, x, z }));

export const COIN_DEFS = [
  [-20, 196], [60, 26], [-210, -30], [300, -268], [-356, -348], [170, 512],
  [-452, 96], [470, -392], [24, 380], [150, 6], [-120, -140], [430, 500],
].map(([x, z], i) => ({ id: `coin-${i}`, x, z }));

/** Trees, rocks and flowers, grown from the seed and kept off paths and water. */
export function growScenery(seed = 7) {
  const rand = createRandom(seed);
  const trees = []; const rocks = []; const flowers = [];
  for (let i = 0; i < 2600 && trees.length < 470; i += 1) {
    const x = (rand() * 2 - 1) * 860; const z = (rand() * 2 - 1) * 860;
    const h = terrainHeight(x, z);
    if (h < 4 || h > 210) continue;
    if (Math.hypot(x + 60, z - 30) < 205) continue;              // village clearing
    if (Math.hypot(x - 24, z - 472) < 120) continue;             // start hill vista
    if (Math.hypot(x - 624, z + 516) < 150) continue;            // ruins court
    if (distanceToPaths(x, z) < 34) continue;
    const forest = (x < -300 && z > -320) || (x < -140 && z < -280) || h > 70;
    const meadow = z > 320 && x > 100;
    if (!forest && rand() > (meadow ? 0.1 : 0.34)) continue;
    trees.push({ x, z, h, pine: forest || rand() > 0.42, s: 0.8 + rand() * 0.75, sway: rand() * 6.28 });
  }
  for (let i = 0; i < 900 && rocks.length < 130; i += 1) {
    const x = (rand() * 2 - 1) * 860; const z = (rand() * 2 - 1) * 860;
    const h = terrainHeight(x, z);
    if (h < 3 || distanceToPaths(x, z) < 26) continue;
    if (Math.hypot(x + 60, z - 30) < 190) continue;
    rocks.push({ x, z, h, s: 0.6 + rand() * 1.5, rot: rand() * 6.28 });
  }
  for (let i = 0; i < 1600 && flowers.length < 420; i += 1) {
    const x = (rand() * 2 - 1) * 840; const z = (rand() * 2 - 1) * 840;
    const h = terrainHeight(x, z);
    if (h < 5 || h > 80 || distanceToPaths(x, z) < 20) continue;
    if (Math.hypot(x + 60, z - 30) < 150) continue;
    flowers.push({ x, z, h, c: ['#f2b33d', '#e4572e', '#f7e8c3', '#c94f6d'][i % 4] });
  }
  return { trees, rocks, flowers };
}

/** Lantern posts along every route, so the way home glows after dark. */
export function lanternPosts() {
  const posts = [];
  for (const path of PATHS) {
    for (let i = 0; i + 1 < path.length; i += 1) {
      const [ax, az] = path[i]; const [bx, bz] = path[i + 1];
      const len = Math.hypot(bx - ax, bz - az);
      const steps = Math.floor(len / 150);
      for (let s = 1; s <= steps; s += 1) {
        const t = s / (steps + 1);
        const x = lerp(ax, bx, t) + 16; const z = lerp(az, bz, t) + 10;
        if (terrainHeight(x, z) > 4) posts.push({ x, z });
      }
    }
  }
  return posts;
}

/** Solid things the player, horse and boat cannot pass through. */
export function colliders(scenery) {
  const list = HOUSES.map((h) => ({ x: h.x, z: h.z, r: Math.max(h.w, h.d) * 0.52 }));
  list.push({ x: LANDMARKS.windmill.x, z: LANDMARKS.windmill.z, r: 30 });
  list.push({ x: LANDMARKS.beacon.x, z: LANDMARKS.beacon.z, r: 26 });
  for (const [x, z] of RUIN_PILLARS) list.push({ x, z, r: 13 });
  for (const t of scenery.trees) list.push({ x: t.x, z: t.z, r: 6.5 * t.s });
  return list;
}

export const RUIN_PILLARS = [
  [566, -462], [612, -446], [660, -458], [692, -500], [684, -556],
  [636, -584], [584, -572], [556, -520], [624, -516],
];
