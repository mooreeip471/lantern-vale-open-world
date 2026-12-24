// Lantern Vale's rules: movement on foot, horseback and by boat, the five-stage
// quest to relight the Sunspire beacon, NPCs, shadow wisps, pickups, weather and
// the turning day. No DOM here; main.js feeds it input and render.js draws it.
import { DAY, PLAYER, QUEST_STAGES, WORLD } from './config.js';
import {
  BERRY_DEFS, COIN_DEFS, LANDMARKS, NPC_DEFS, SHARD_DEFS, WISP_DEFS,
  areaAt, clamp, colliders, createRandom, groundYAt, growScenery,
  isDeepWater, lanternPosts, onBridge, onDock, terrainHeight,
} from './world.js';

export function createGame(seed = 7) {
  const scenery = growScenery(seed);
  const state = {
    seed, time: 0, timeOfDay: DAY.startAt, weather: 'clear', weatherT: 46,
    player: {
      x: LANDMARKS.start.x, z: LANDMARKS.start.z, face: -0.14, health: PLAYER.maxHealth,
      stamina: PLAYER.maxStamina, mode: 'foot', moving: 0, swing: 0, attackCd: 0,
      hurtCd: 0, walkPhase: 0,
    },
    camYaw: -0.14, camPitch: 0.34, quest: 0, shards: 0, coins: 0, berries: 0,
    dialog: null, toast: null, toastT: 0, banner: null, bannerT: 0, area: 'vale',
    won: false, winT: 0, events: [], scenery, posts: lanternPosts(),
    solids: colliders(scenery), rng: createRandom(seed * 31 + 5),
    npcs: NPC_DEFS.map((d) => ({ ...d, face: 0, tx: d.x, tz: d.z, wait: 1, walkPhase: 0, moving: 0 })),
    wisps: WISP_DEFS.map((d) => ({ ...d, hp: 68, maxHp: 68, alive: true, phase: d.x * 0.01, hitCd: 0, flash: 0 })),
    shardsLeft: SHARD_DEFS.map((d) => ({ ...d, taken: false })),
    coinsLeft: COIN_DEFS.map((d) => ({ ...d, taken: false })),
    berriesLeft: BERRY_DEFS.map((d) => ({ ...d, taken: false })),
    horse: { x: 92, z: 76, face: 2.4, graze: 0 },
    boat: { x: 262, z: -8, face: Math.PI / 2, bob: 0 },
    cart: { t: 0.25, dir: 1, x: 0, z: 0, face: 0 },
    deer: Array.from({ length: 7 }, (_, i) => ({
      x: 240 + i * 46, z: 470 + (i % 3) * 52, face: i, tx: 0, tz: 0, wait: i, flee: 0, walkPhase: 0,
    })),
  };
  state.area = areaAt(state.player.x, state.player.z);
  return state;
}

const say = (state, text, seconds = 4.5) => { state.toast = text; state.toastT = seconds; };

export function questTarget(state) {
  const p = state.player;
  if (state.quest === 0 || state.quest === 2) {
    const mira = state.npcs[0];
    return { x: mira.x, z: mira.z, label: 'Elder Mira' };
  }
  if (state.quest === 1) {
    let best = null;
    for (const s of state.shardsLeft) {
      if (s.taken) continue;
      const d = Math.hypot(s.x - p.x, s.z - p.z);
      if (!best || d < best.d) best = { x: s.x, z: s.z, label: `Lantern shard — ${s.place}`, d };
    }
    return best;
  }
  if (state.quest === 3) return { x: LANDMARKS.ruins.x, z: LANDMARKS.ruins.z, label: 'Ember Ruins wisps' };
  if (state.quest === 4) return { x: LANDMARKS.beacon.x, z: LANDMARKS.beacon.z, label: 'Sunspire beacon' };
  return null;
}

export function objectiveText(state) {
  if (state.quest === 1) return `${QUEST_STAGES[1].objective}  (${state.shards}/5)`;
  if (state.quest === 3) {
    const left = state.wisps.filter((w) => w.quest && w.alive).length;
    return `${QUEST_STAGES[3].objective}  (${3 - left}/3 driven off)`;
  }
  return QUEST_STAGES[state.quest].objective;
}

function dialogLines(state, npc) {
  if (npc.id === 'mira') {
    if (state.quest === 0) return [
      'Mira: "Lantern-keeper, you came over the hill at last. Our beacon on Sunspire has gone dark, and shadows gather at the Ember Ruins."',
      'Mira: "Five lantern shards were scattered when the old flame broke — pinewood, Shard Isle, the ruins, the meadow, and the river bank. Gather them all."',
      'Mira: "Take Sana\'s horse for the land and Bram\'s boat for the lake. Follow the gold marker, child. The vale believes in you."',
    ];
    if (state.quest === 2) return [
      'Mira: "All five! Feel them hum? Hold still…"',
      'Mira: "There — one true flame again. But the ruins wisps will snuff it if you pass them by. Drive all three off, then climb Sunspire and light the beacon."',
    ];
    if (state.quest === 5) return ['Mira: "Look at that light. You have given the vale its heart back, keeper."'];
    return [`Mira: "${objectiveText(state)}. The gold marker will show you the way."`];
  }
  if (npc.id === 'bram') return [
    'Bram: "That\'s my boat by the dock. Press E beside her to sail — she only floats on water, mind, so nose up to a shore before you step off."',
    'Bram: "Shard Isle sits mid-lake. You\'ll want the boat for that one, unless you fancy a very cold swim."',
  ];
  if (npc.id === 'pip') return [
    'Pip: "I saw a deer by Firefly Meadow! And a wisp in the pinewood! And — oh, can I hold your lantern? Please?"',
    'Pip: "Elder Mira says when the beacon lights, the whole vale glows like a birthday cake."',
  ];
  if (npc.id === 'sana') return [
    'Sana: "That\'s Clover, fastest horse in the vale. Press E beside her to ride — Shift to gallop. She won\'t swim, so the bridge is your friend."',
    'Sana: "Glowberries mend scrapes. Pick them whenever you pass a bush."',
  ];
  return [
    'Fen: "Hm. A shard glitters somewhere in my pinewood, west of here. The wisps dislike a good lantern swing — click, or press F."',
    'Fen: "Rain and fog roll through the vale. At night, follow the lantern posts home."',
  ];
}

/** Whatever E would touch: the nearest of beacon, villager, boat and horse. */
export function nearestInteractable(state) {
  const p = state.player;
  const candidates = [];
  const beaconD = Math.hypot(LANDMARKS.beacon.x - p.x, LANDMARKS.beacon.z - p.z);
  if (beaconD < 58) candidates.push({ kind: 'beacon', d: beaconD });
  for (const npc of state.npcs) {
    const d = Math.hypot(npc.x - p.x, npc.z - p.z);
    if (d < 52) candidates.push({ kind: 'npc', npc, d });
  }
  const boatD = Math.hypot(state.boat.x - p.x, state.boat.z - p.z);
  if (boatD < 62) candidates.push({ kind: 'boat', d: boatD });
  const horseD = Math.hypot(state.horse.x - p.x, state.horse.z - p.z);
  if (horseD < 54) candidates.push({ kind: 'horse', d: horseD });
  candidates.sort((a, b) => a.d - b.d);
  return candidates[0] || null;
}

export function interactPrompt(state) {
  const p = state.player;
  if (state.dialog) return 'E — Continue';
  if (p.mode === 'boat') return 'E — Step ashore';
  if (p.mode === 'horse') return 'E — Dismount Clover';
  const near = nearestInteractable(state);
  if (!near) return null;
  if (near.kind === 'beacon') {
    return state.quest === 4 ? 'E — Light the Sunspire beacon'
      : state.quest === 5 ? 'The Sunspire beacon, burning bright' : 'The Sunspire beacon (dark)';
  }
  if (near.kind === 'npc') return `E — Talk to ${near.npc.name}`;
  if (near.kind === 'boat') return "E — Sail Bram's boat";
  return 'E — Ride Clover the horse';
}

/** The E key: talk, ride, sail, step ashore, or light the beacon. */
export function interact(state) {
  const p = state.player;
  if (state.dialog) {
    state.dialog.index += 1;
    state.events.push('blip');
    if (state.dialog.index >= state.dialog.lines.length) state.dialog = null;
    return;
  }
  const near = (x, z, r) => Math.hypot(x - p.x, z - p.z) < r;
  if (p.mode === 'boat') {
    for (let r = 30; r <= 84; r += 9) {
      for (let a = 0; a < 16; a += 1) {
        const x = p.x + Math.cos(a / 16 * 6.283) * r;
        const z = p.z + Math.sin(a / 16 * 6.283) * r;
        if (!isDeepWater(x, z) && groundYAt(x, z) > 3.4) {
          p.x = x; p.z = z; p.mode = 'foot';
          say(state, 'You step ashore. The boat bobs at anchor.');
          state.events.push('splash');
          return;
        }
      }
    }
    say(state, 'Too deep to step off — sail closer to a shore.');
    return;
  }
  if (p.mode === 'horse') {
    p.mode = 'foot';
    state.horse.x = p.x + Math.sin(p.face + 1.6) * 30;
    state.horse.z = p.z - Math.cos(p.face + 1.6) * 30;
    say(state, 'Clover shakes her mane and grazes.');
    return;
  }
  const target = nearestInteractable(state);
  if (!target) return;
  if (target.kind === 'beacon') {
    if (state.quest === 4) {
      state.quest = 5; state.won = true; state.winT = 9;
      say(state, 'The Sunspire beacon roars to life!', 7);
      state.events.push('fanfare');
    } else if (state.quest < 4) {
      say(state, 'The beacon is cold. It needs the rekindled flame — and a vale free of wisps.');
    } else say(state, 'The beacon burns bright over Lantern Vale.');
    return;
  }
  if (target.kind === 'npc') {
    const npc = target.npc;
    npc.face = Math.atan2(p.x - npc.x, -(p.z - npc.z));
    state.dialog = { name: npc.name, role: npc.role, lines: dialogLines(state, npc), index: 0 };
    state.events.push('blip');
    if (npc.id === 'mira' && state.quest === 0) {
      state.quest = state.shards >= 5 ? 2 : 1;
      state.events.push('quest');
    } else if (npc.id === 'mira' && state.quest === 2) {
      state.quest = 3;
      state.events.push('quest');
    }
    return;
  }
  if (target.kind === 'boat') {
    p.mode = 'boat'; p.x = state.boat.x; p.z = state.boat.z; p.face = state.boat.face;
    say(state, "Aboard Bram's boat. W A S D to sail, E to step ashore.");
    state.events.push('splash');
    return;
  }
  p.mode = 'horse';
  say(state, 'Riding Clover. Shift to gallop, E to dismount.');
  state.events.push('neigh');
}

/** A swing of the lantern: the vale's one weapon, and the wisps hate it. */
export function attack(state) {
  const p = state.player;
  if (state.dialog || p.attackCd > 0 || p.mode === 'boat') return;
  p.attackCd = PLAYER.attackCooldown;
  p.swing = 0.3;
  state.events.push('swing');
  for (const w of state.wisps) {
    if (!w.alive) continue;
    const dx = w.x - p.x; const dz = w.z - p.z;
    const d = Math.hypot(dx, dz);
    if (d > PLAYER.attackRange) continue;
    let diff = Math.atan2(dx, -dz) - p.face;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    if (Math.abs(diff) > PLAYER.attackArc && d > 26) continue;
    w.hp -= PLAYER.attackDamage;
    w.flash = 0.25;
    w.x += (dx / (d || 1)) * 22; w.z += (dz / (d || 1)) * 22;
    state.events.push('hit');
    if (w.hp <= 0) {
      w.alive = false;
      say(state, w.quest ? 'A shadow wisp bursts into sparks!' : 'The wisp dissolves into the pines.');
      state.events.push('wispDown');
      if (state.quest === 3 && state.wisps.every((v) => !v.quest || !v.alive)) {
        state.quest = 4;
        say(state, 'The ruins are quiet. Climb Sunspire and light the beacon!', 6);
        state.events.push('quest');
      }
    }
  }
}

function tryMove(state, nx, nz) {
  const p = state.player;
  nx = clamp(nx, -WORLD.bound, WORLD.bound);
  nz = clamp(nz, -WORLD.bound, WORLD.bound);
  if (p.mode === 'boat') {
    if (terrainHeight(nx, nz) > 4.6) return false;      // hull grounds on land
  } else if (isDeepWater(nx, nz) && !(onBridge(nx, nz) || onDock(nx, nz))) {
    return false;                                        // too deep to wade or swim
  }
  for (const s of state.solids) {
    const d = Math.hypot(nx - s.x, nz - s.z);
    if (d < s.r + PLAYER.radius && d > 0.01) {
      nx = s.x + (nx - s.x) / d * (s.r + PLAYER.radius);
      nz = s.z + (nz - s.z) / d * (s.r + PLAYER.radius);
    }
  }
  if (p.mode !== 'boat' && isDeepWater(nx, nz) && !(onBridge(nx, nz) || onDock(nx, nz))) return false;
  p.x = nx; p.z = nz;
  return true;
}

const CART_ROUTE = [[-40, 44], [60, 26], [150, 6], [196, -2]];

export function updateGame(state, dt, input = {}) {
  const p = state.player;
  state.time += dt;
  state.timeOfDay = (state.timeOfDay + dt / DAY.secondsPerDay) % 1;
  state.weatherT -= dt;
  if (state.weatherT <= 0) {
    const cycle = ['clear', 'clear', 'rain', 'clear', 'fog', 'clear'];
    state.weather = cycle[Math.floor(state.time / 75) % cycle.length];
    state.weatherT = 75;
    if (state.weather === 'rain') say(state, 'Rain sweeps over the vale.');
    if (state.weather === 'fog') say(state, 'Fog settles between the pines.');
  }
  if (state.toastT > 0) state.toastT -= dt;
  if (state.bannerT > 0) state.bannerT -= dt;
  if (state.winT > 0) state.winT -= dt;
  p.attackCd = Math.max(0, p.attackCd - dt);
  p.swing = Math.max(0, p.swing - dt);
  p.hurtCd = Math.max(0, p.hurtCd - dt);

  // --- player movement, relative to the camera heading ---
  const fwd = (input.forward ? 1 : 0) - (input.back ? 1 : 0);
  const side = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  p.moving = 0;
  if (!state.dialog && (fwd || side)) {
    const sin = Math.sin(state.camYaw); const cos = Math.cos(state.camYaw);
    let mx = sin * fwd + cos * side;
    let mz = -cos * fwd + sin * side;
    const len = Math.hypot(mx, mz); mx /= len; mz /= len;
    const sprinting = input.sprint && p.stamina > 1 && p.mode !== 'boat';
    let speed = p.mode === 'boat' ? PLAYER.boatSpeed
      : p.mode === 'horse' ? (sprinting ? PLAYER.horseSpeed : PLAYER.horseSpeed * 0.55)
        : sprinting ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
    if (p.mode === 'foot') {
      const climb = groundYAt(p.x + mx * 24, p.z + mz * 24) - groundYAt(p.x, p.z);
      if (climb > 0) speed *= clamp(1 - climb * 0.035, 0.42, 1);
      p.stamina = clamp(p.stamina + (sprinting ? -26 : 15) * dt, 0, PLAYER.maxStamina);
    } else if (p.mode === 'horse') {
      p.stamina = clamp(p.stamina + (sprinting ? -11 : 15) * dt, 0, PLAYER.maxStamina);
    }
    const wantedFace = Math.atan2(mx, -mz);
    let diff = wantedFace - p.face;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    p.face += clamp(diff, -PLAYER.turnSpeed * dt * 3, PLAYER.turnSpeed * dt * 3);
    // Axis-separated moves, so the keeper slides along shores and house walls.
    tryMove(state, p.x + mx * speed * dt, p.z);
    tryMove(state, p.x, p.z + mz * speed * dt);
    p.moving = sprinting ? 2 : 1;
    p.walkPhase += dt * (sprinting ? 11 : 8);
  } else {
    p.stamina = clamp(p.stamina + 18 * dt, 0, PLAYER.maxStamina);
  }
  if (p.mode === 'horse') { state.horse.x = p.x; state.horse.z = p.z; state.horse.face = p.face; }
  if (p.mode === 'boat') { state.boat.x = p.x; state.boat.z = p.z; state.boat.face = p.face; }
  state.boat.bob += dt;

  // --- pickups ---
  for (const s of state.shardsLeft) {
    if (!s.taken && Math.hypot(s.x - p.x, s.z - p.z) < 40) {
      s.taken = true; state.shards += 1;
      say(state, `Lantern shard gathered from ${s.place}!  (${state.shards}/5)`, 5);
      state.events.push('shard');
      if (state.quest === 1 && state.shards >= 5) {
        state.quest = 2;
        say(state, 'All five shards! Bring them back to Elder Mira.', 6);
        state.events.push('quest');
      }
    }
  }
  for (const c of state.coinsLeft) {
    if (!c.taken && Math.hypot(c.x - p.x, c.z - p.z) < 34) {
      c.taken = true; state.coins += 1; state.events.push('coin');
    }
  }
  for (const b of state.berriesLeft) {
    if (!b.taken && Math.hypot(b.x - p.x, b.z - p.z) < 36) {
      b.taken = true; state.berries += 1;
      p.health = clamp(p.health + 28, 0, PLAYER.maxHealth);
      say(state, 'Glowberries! Sweet, warm, and mending (+28 health).');
      state.events.push('berry');
    }
  }

  // --- villagers wander their home patch ---
  for (const npc of state.npcs) {
    npc.moving = 0;
    if (state.dialog && state.dialog.name === npc.name) continue;
    npc.wait -= dt;
    const d = Math.hypot(npc.tx - npc.x, npc.tz - npc.z);
    if (d < 8 || npc.wait < -14) {
      npc.tx = npc.home[0] + (state.rng() * 2 - 1) * npc.wander;
      npc.tz = npc.home[1] + (state.rng() * 2 - 1) * npc.wander;
      npc.wait = 2 + state.rng() * 4;
    } else if (npc.wait <= 0) {
      const speed = npc.small ? 44 : 27;
      npc.face = Math.atan2(npc.tx - npc.x, -(npc.tz - npc.z));
      npc.x += Math.sin(npc.face) * speed * dt;
      npc.z -= Math.cos(npc.face) * speed * dt;
      npc.moving = 1; npc.walkPhase += dt * 8;
    }
  }

  // --- deer graze the meadow and bolt from a running keeper ---
  for (const deer of state.deer) {
    const dp = Math.hypot(p.x - deer.x, p.z - deer.z);
    deer.flee = dp < 130 && p.moving === 2 ? 1.6 : Math.max(0, deer.flee - dt);
    deer.wait -= dt;
    if (deer.flee > 0) {
      deer.face = Math.atan2(deer.x - p.x, -(deer.z - p.z));
      deer.x += Math.sin(deer.face) * 150 * dt;
      deer.z -= Math.cos(deer.face) * 150 * dt;
      deer.walkPhase += dt * 13;
    } else if (deer.wait <= 0) {
      if (Math.hypot(deer.tx - deer.x, deer.tz - deer.z) < 10) {
        deer.tx = 170 + state.rng() * 420; deer.tz = 400 + state.rng() * 240;
        deer.wait = 2 + state.rng() * 5;
      } else {
        deer.face = Math.atan2(deer.tx - deer.x, -(deer.tz - deer.z));
        deer.x += Math.sin(deer.face) * 34 * dt;
        deer.z -= Math.cos(deer.face) * 34 * dt;
        deer.walkPhase += dt * 7;
      }
    }
    deer.x = clamp(deer.x, -840, 840); deer.z = clamp(deer.z, -840, 840);
  }

  // --- the market cart trundles between village and dock ---
  const cart = state.cart;
  cart.t += cart.dir * dt * 0.016;
  if (cart.t > 1 || cart.t < 0) { cart.dir *= -1; cart.t = clamp(cart.t, 0, 1); }
  const seg = Math.min(CART_ROUTE.length - 2, Math.floor(cart.t * (CART_ROUTE.length - 1)));
  const local = cart.t * (CART_ROUTE.length - 1) - seg;
  const [ax, az] = CART_ROUTE[seg]; const [bx, bz] = CART_ROUTE[seg + 1];
  cart.x = ax + (bx - ax) * local; cart.z = az + (bz - az) * local;
  cart.face = Math.atan2((bx - ax) * cart.dir, -(bz - az) * cart.dir);

  // --- shadow wisps hunt the lantern light ---
  for (const w of state.wisps) {
    if (!w.alive) continue;
    w.phase += dt * 2.4;
    w.flash = Math.max(0, w.flash - dt);
    w.hitCd = Math.max(0, w.hitCd - dt);
    const d = Math.hypot(p.x - w.x, p.z - w.z);
    if (d < 300 && !state.dialog) {
      const speed = d > 44 ? 62 : 18;
      w.x += (p.x - w.x) / (d || 1) * speed * dt;
      w.z += (p.z - w.z) / (d || 1) * speed * dt;
    }
    if (d < 40 && w.hitCd <= 0 && p.hurtCd <= 0 && p.mode !== 'boat') {
      w.hitCd = 1.1; p.hurtCd = 0.7;
      p.health -= 9;
      state.events.push('hurt');
      say(state, 'A wisp\'s cold touch bites! Swing your lantern (Click / F).');
      if (p.health <= 0) {
        p.health = PLAYER.maxHealth; p.mode = 'foot';
        p.x = LANDMARKS.village.x; p.z = LANDMARKS.village.z + 44;
        say(state, 'You wake on a bench in Coralroof Village, lantern still lit.', 6);
        state.events.push('respawn');
      }
    }
  }

  const area = areaAt(p.x, p.z);
  if (area !== state.area) {
    state.area = area; state.banner = area; state.bannerT = 3.4;
  }
  return state;
}
