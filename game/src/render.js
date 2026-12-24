// Lantern Vale drawn in pseudo-3D on a 2D canvas: a projected terrain mesh,
// painter-sorted houses, trees and creatures, a turning sky, and the keeper
// large in the foreground with a lit lantern. Everything is drawn in code —
// no images, fonts or network requests.
import { FONT, PALETTE, UI_FONT, WORLD } from './config.js';
import { drawHud } from './hud.js';
import { interactPrompt, questTarget } from './game.js';
import {
  HOUSES, LANDMARKS, RUIN_PILLARS, areaAt, clamp, distanceToPaths, groundYAt,
  lakeDistance, lerp, riverZ, terrainHeight,
} from './world.js';

const rgb = (hex) => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
const css = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/** Sun height, daylight strength and golden warmth for a time of day. */
export function daylight(timeOfDay) {
  const elev = Math.sin((timeOfDay - 0.25) / 0.5 * Math.PI);
  const light = clamp(0.52 + 0.55 * Math.max(0, elev), 0.52, 1.04);
  const warm = clamp(1 - Math.abs(elev) * 2.6, 0, 1) * (elev > -0.18 ? 1 : 0);
  return { elev, light, warm, darkness: clamp(0.74 - light, 0, 0.6) };
}

const SKY_KEYS = [
  [0.0, '#101a38', '#2c3a5e'], [0.22, '#3a4a7d', '#e88a5a'], [0.32, '#6db3d8', '#f7d9a0'],
  [0.5, '#4fa8dd', '#cfeaf2'], [0.68, '#5d9fd0', '#f2d49b'], [0.755, '#7d6aa8', '#ff9e57'],
  [0.82, '#3d3568', '#e86a4e'], [0.88, '#141c3c', '#33406a'], [1.0, '#101a38', '#2c3a5e'],
];
function skyColours(t) {
  for (let i = 0; i + 1 < SKY_KEYS.length; i += 1) {
    const [t0, top0, hor0] = SKY_KEYS[i]; const [t1, top1, hor1] = SKY_KEYS[i + 1];
    if (t >= t0 && t <= t1) {
      const k = (t - t0) / (t1 - t0);
      return { top: mix(rgb(top0), rgb(top1), k), horizon: mix(rgb(hor0), rgb(hor1), k) };
    }
  }
  return { top: rgb(SKY_KEYS[0][1]), horizon: rgb(SKY_KEYS[0][2]) };
}

// Terrain grid, grown once: heights and base colours never change.
const GRID_STEP = 30; const GRID_N = 63;
const gridH = []; const gridColour = [];
function terrainColour(x, z, h) {
  if (h < WORLD.waterY - 1) return rgb('#2e7d86');
  if (h < WORLD.waterY + 2.4) return rgb('#e8cf96');
  if (h > 215) return rgb('#ffffff');
  if (h > 150) return mix(rgb('#8d8578'), rgb('#f4f7f7'), (h - 150) / 60);
  if (h > 88) return rgb('#7d7a68');
  if (distanceToPaths(x, z) < 14) return mix(rgb('#dfc184'), rgb('#69a84f'), 0.22);
  const area = areaAt(x, z);
  if (area === 'village') return rgb('#7fb356');
  if (area === 'pinewood') return rgb('#4d7d45');
  if (area === 'ruins') return rgb('#b3a06b');
  if (area === 'meadow') return rgb('#8fbf5a');
  const checker = ((Math.floor(x / 92) + Math.floor(z / 92)) % 2 + 2) % 2;
  return rgb(checker ? '#69a84f' : '#6cab52');
}
for (let j = 0; j < GRID_N; j += 1) {
  gridH.push([]); gridColour.push([]);
  for (let i = 0; i < GRID_N; i += 1) {
    const x = -920 + i * GRID_STEP; const z = -920 + j * GRID_STEP;
    gridH[j].push(terrainHeight(x, z));
    gridColour[j].push(terrainColour(x + GRID_STEP / 2, z + GRID_STEP / 2,
      terrainHeight(x + GRID_STEP / 2, z + GRID_STEP / 2)));
  }
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function draw(state, ui = {}) {
    const W = canvas.width; const H = canvas.height;
    const p = state.player;
    const day = daylight(state.timeOfDay);
    const sky = skyColours(state.timeOfDay);
    const tint = (c, extra = 1) => {
      const warmBoost = [1 + day.warm * 0.16, 1 + day.warm * 0.02, 1 - day.warm * 0.14];
      return [c[0] * day.light * warmBoost[0] * extra,
        c[1] * day.light * warmBoost[1] * extra,
        c[2] * day.light * warmBoost[2] * extra];
    };
    const fogged = (c, depth) => {
      const fogAmt = state.weather === 'fog' ? clamp(depth / 1150, 0, 0.82)
        : clamp((depth - 780) / 1500, 0, 0.55);
      return mix(c, sky.horizon, fogAmt);
    };

    // ---- camera ----
    const playerY = p.mode === 'boat' ? WORLD.waterY + 5 : groundYAt(p.x, p.z);
    const camDist = p.mode === 'boat' ? 168 : p.mode === 'horse' ? 152 : 124;
    const fx = Math.sin(state.camYaw); const fz = -Math.cos(state.camYaw);
    const camX = p.x - fx * camDist; const camZ = p.z - fz * camDist;
    const camY = playerY + 40 + state.camPitch * 74;
    const pitchUp = Math.atan2(playerY + 38 - camY, camDist + 150);
    const focal = H * 0.8;
    const cosY = Math.cos(state.camYaw); const sinY = Math.sin(state.camYaw);
    const cosP = Math.cos(pitchUp); const sinP = Math.sin(pitchUp);
    function project(x, y, z) {
      const dx = x - camX; const dz = z - camZ; const dy = y - camY;
      const relF = dx * sinY - dz * cosY;
      const relR = dx * cosY + dz * sinY;
      const depth = relF * cosP + dy * sinP;
      if (depth < 7) return null;
      const up = -relF * sinP + dy * cosP;
      return { x: W / 2 + focal * relR / depth, y: H * 0.455 - focal * up / depth, depth, s: focal / depth };
    }
    const ground = (x, z, lift = 0) => project(x, groundYAt(x, z) + lift, z);
    function poly(points, fill) {
      if (points.some((q) => !q)) return;
      ctx.fillStyle = fill;
      ctx.beginPath();
      points.forEach((q, i) => (i === 0 ? ctx.moveTo(q.x, q.y) : ctx.lineTo(q.x, q.y)));
      ctx.closePath(); ctx.fill();
    }

    // ---- sky, sun, moon, stars, clouds, far peaks ----
    const skyGrad = ctx.createLinearGradient(0, 0, 0, H * 0.72);
    skyGrad.addColorStop(0, css(sky.top)); skyGrad.addColorStop(1, css(sky.horizon));
    ctx.fillStyle = skyGrad; ctx.fillRect(0, 0, W, H);
    if (day.darkness > 0.12) {
      ctx.fillStyle = `rgba(255,246,220,${day.darkness * 1.15})`;
      for (let i = 0; i < 130; i += 1) {
        const sx = ((i * 373.7 - state.camYaw * 420) % W + W) % W;
        const sy = (i * 197.3) % (H * 0.46);
        ctx.fillRect(sx, sy, i % 7 === 0 ? 2.6 : 1.6, i % 7 === 0 ? 2.6 : 1.6);
      }
    }
    const sunBearing = Math.atan2(Math.cos((state.timeOfDay - 0.25) / 0.5 * Math.PI),
      Math.sin((state.timeOfDay - 0.25) / 0.5 * Math.PI) * 0.4 + 0.55);
    drawCelestial(state, W, H, sunBearing, day.elev, true);
    drawCelestial(state, W, H, sunBearing + Math.PI, -day.elev, false);
    ctx.fillStyle = css(mix(sky.horizon, [255, 255, 255], 0.55), 0.3 + day.warm * 0.18);
    for (let i = 0; i < 9; i += 1) {
      const cx = ((i * 431 + state.time * (4 + i) - state.camYaw * 560) % (W + 420) + W + 420) % (W + 420) - 210;
      const cy = H * (0.06 + (i % 4) * 0.065);
      const cw = 64 + (i % 3) * 40;
      for (const [ox, oy, r] of [[0, 0, 1], [-0.55, 0.16, 0.68], [0.55, 0.14, 0.74], [0.1, -0.3, 0.6]]) {
        ctx.beginPath(); ctx.ellipse(cx + ox * cw, cy + oy * cw * 0.4, cw * 0.52 * r, cw * 0.2 * r, 0, 0, 6.29); ctx.fill();
      }
    }
    for (const [px, pz, ph, pw] of [[-2300, -2600, 780, 1500], [400, -2900, 640, 1700],
      [2400, -2200, 720, 1400], [-2900, -700, 560, 1300], [2900, 300, 520, 1200]]) {
      const base = project(px, 0, pz); const apex = project(px, ph, pz);
      if (!base || !apex) continue;
      const half = pw / 2 * base.s;
      poly([{ x: base.x - half, y: base.y }, apex, { x: base.x + half, y: base.y }],
        css(mix(sky.top, sky.horizon, 0.5), 0.55));
      poly([{ x: apex.x - half * 0.24, y: apex.y + (base.y - apex.y) * 0.26 }, apex,
        { x: apex.x + half * 0.24, y: apex.y + (base.y - apex.y) * 0.26 }],
        css(mix(sky.horizon, [255, 255, 255], 0.7), 0.65));
    }
    // birds crossing the evening sky
    ctx.strokeStyle = `rgba(43,29,22,${0.35 + day.light * 0.4})`; ctx.lineWidth = 2.2;
    for (let i = 0; i < 7; i += 1) {
      const bx = ((state.time * 26 + i * 54) % (W + 300)) - 150;
      const by = H * 0.16 + Math.abs(i - 3) * 17 + Math.sin(state.time * 2 + i) * 5;
      const flap = Math.sin(state.time * 9 + i * 1.7) * 6;
      ctx.beginPath();
      ctx.moveTo(bx - 13, by - flap); ctx.quadraticCurveTo(bx, by + 4, bx + 13, by - flap);
      ctx.stroke();
    }

    // ---- terrain mesh + water ----
    const pts = [];
    for (let j = 0; j < GRID_N; j += 1) {
      pts.push([]);
      for (let i = 0; i < GRID_N; i += 1) {
        pts[j].push(project(-920 + i * GRID_STEP, gridH[j][i], -920 + j * GRID_STEP));
      }
    }
    const quads = [];
    for (let j = 0; j + 1 < GRID_N; j += 1) {
      for (let i = 0; i + 1 < GRID_N; i += 1) {
        const corners = [pts[j][i], pts[j][i + 1], pts[j + 1][i + 1], pts[j + 1][i]];
        if (corners.some((q) => !q)) continue;
        const depth = (corners[0].depth + corners[2].depth) / 2;
        if (depth > 2600) continue;
        quads.push({ corners, depth, colour: gridColour[j][i], cx: -920 + i * GRID_STEP + 15, cz: -920 + j * GRID_STEP + 15 });
      }
    }
    quads.sort((a, b) => b.depth - a.depth);
    for (const q of quads) {
      const hash = Math.abs(Math.sin(q.cx * 12.9898 + q.cz * 78.233) * 43758.5453) % 1;
      const shade = 0.982 + hash * 0.034;
      poly(q.corners, css(fogged(tint(q.colour, shade), q.depth)));
    }
    // water surface where the ground dips under the water line
    for (const q of quads) {
      const h = terrainHeight(q.cx, q.cz);
      if (h > WORLD.waterY + 0.4) continue;
      const wpts = q.corners.map((c, k) => {
        const gx = q.cx + (k === 1 || k === 2 ? 15 : -15);
        const gz = q.cz + (k >= 2 ? 15 : -15);
        return project(gx, WORLD.waterY, gz) || c;
      });
      const sparkle = 0.5 + 0.5 * Math.sin(state.time * 2.2 + q.cx * 0.05 + q.cz * 0.07);
      const water = mix(rgb('#0e7d8c'), rgb('#35b6c4'), sparkle * 0.45);
      poly(wpts, css(fogged(tint(water), q.depth), 0.82));
    }

    // ---- painter-sorted world objects ----
    const drawables = [];
    const add = (x, z, fn, minDepth = 78) => {
      const at = ground(x, z);
      // Nothing within arm's reach of the camera: it would fill the frame.
      if (at && at.depth > minDepth && at.depth < 2400 && at.x > -420 && at.x < W + 420) {
        drawables.push({ depth: at.depth, fn });
      }
    };
    for (const house of HOUSES) add(house.x, house.z, () => drawHouse(state, house));
    add(LANDMARKS.windmill.x, LANDMARKS.windmill.z, () => drawWindmill(state));
    add(LANDMARKS.beacon.x, LANDMARKS.beacon.z, () => drawBeacon(state));
    add(LANDMARKS.bridge.x, LANDMARKS.bridge.z, () => drawBridge());
    add(232, -6, () => drawDock());
    add(-52, 92, () => drawWell());
    for (const [sx, sz, c] of [[-108, 34, '#e4572e'], [30, 40, '#12808a'], [-16, -34, '#f2b33d']]) {
      add(sx, sz, () => drawStall(sx, sz, c));
    }
    for (const [px, pz] of RUIN_PILLARS) add(px, pz, () => drawPillar(px, pz));
    add(LANDMARKS.ruins.x, LANDMARKS.ruins.z, () => drawAltar(state));
    for (const tree of state.scenery.trees) add(tree.x, tree.z, () => drawTree(state, tree), 108);
    for (const rock of state.scenery.rocks) add(rock.x, rock.z, () => drawRock(rock), 128);
    for (const f of state.scenery.flowers) {
      const at = ground(f.x, f.z);
      if (at && at.depth > 95 && at.depth < 760) drawables.push({ depth: at.depth, fn: () => drawFlower(state, f) });
    }
    for (const post of state.posts) add(post.x, post.z, () => drawPost(state, post), 96);
    for (const s of state.shardsLeft) if (!s.taken) add(s.x, s.z, () => drawShard(state, s), 92);
    for (const c of state.coinsLeft) if (!c.taken) add(c.x, c.z, () => drawCoin(state, c), 92);
    for (const b of state.berriesLeft) if (!b.taken) add(b.x, b.z, () => drawBush(b), 104);
    for (const deer of state.deer) add(deer.x, deer.z, () => drawDeer(state, deer));
    add(state.cart.x, state.cart.z, () => drawCart(state));
    if (p.mode !== 'horse') add(state.horse.x, state.horse.z, () => drawHorse(state, state.horse, false));
    if (p.mode !== 'boat') add(state.boat.x, state.boat.z, () => drawBoat(state, state.boat, false));
    for (const npc of state.npcs) add(npc.x, npc.z, () => drawNpc(state, npc));
    for (const w of state.wisps) if (w.alive) add(w.x, w.z, () => drawWisp(state, w));
    drawables.push({ depth: camDist, fn: () => drawPlayer(state) });
    drawables.sort((a, b) => b.depth - a.depth);
    for (const d of drawables) d.fn();

    drawTargetMarker(state);
    drawWeather(state, W, H, day);
    drawHud(ctx, state, W, H, { ...ui, prompt: interactPrompt(state) });

    function drawCelestial(st, w, h, bearing, elev, isSun) {
      let rel = bearing - st.camYaw;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      if (Math.abs(rel) > 1.25 || elev < -0.12) return;
      const sx = w / 2 + Math.tan(rel) * focal;
      const sy = h * 0.455 - Math.tan(Math.asin(clamp(elev, -1, 1)) * 0.72 - pitchUp) * focal;
      if (sy < -90 || sy > h * 0.75) return;
      const r = isSun ? 44 : 30;
      const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, r * (isSun ? 5.2 : 3));
      glow.addColorStop(0, isSun ? 'rgba(255,190,90,0.75)' : 'rgba(220,230,255,0.4)');
      glow.addColorStop(1, 'rgba(255,190,90,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(sx, sy, r * (isSun ? 5.2 : 3), 0, 6.29); ctx.fill();
      ctx.fillStyle = isSun ? '#ffd97a' : '#eef2ff';
      ctx.beginPath(); ctx.arc(sx, sy, r, 0, 6.29); ctx.fill();
      if (!isSun) {
        ctx.fillStyle = 'rgba(180,195,225,0.8)';
        for (const [ox, oy, orr] of [[-9, -5, 6], [8, 7, 4.5], [11, -10, 3.5]]) {
          ctx.beginPath(); ctx.arc(sx + ox, sy + oy, orr, 0, 6.29); ctx.fill();
        }
      }
    }

    function shadowBlob(at, radiusWorld, alpha = 0.28) {
      if (!at) return;
      ctx.fillStyle = `rgba(30,40,20,${alpha * day.light})`;
      ctx.beginPath();
      ctx.ellipse(at.x, at.y, radiusWorld * at.s, radiusWorld * at.s * 0.32, 0, 0, 6.29);
      ctx.fill();
    }

    function drawHouse(st, house) {
      const { x, z, w, d, h, rot } = house;
      const baseY = groundYAt(x, z) - 3;
      const cos = Math.cos(rot); const sin = Math.sin(rot);
      const corner = (lx, ly, lz) => project(x + lx * cos - lz * sin, baseY + ly, z + lx * sin + lz * cos);
      const c = [
        corner(-w / 2, 0, -d / 2), corner(w / 2, 0, -d / 2),
        corner(w / 2, 0, d / 2), corner(-w / 2, 0, d / 2),
        corner(-w / 2, h, -d / 2), corner(w / 2, h, -d / 2),
        corner(w / 2, h, d / 2), corner(-w / 2, h, d / 2),
      ];
      if (c.some((q) => !q)) return;
      shadowBlob(ground(x, z), w * 0.72);
      const depth = c[2].depth;
      const wall = tint(rgb(house.wall));
      const faces = [
        { pts: [c[3], c[2], c[6], c[7]], shade: 1 },        // south
        { pts: [c[1], c[0], c[4], c[5]], shade: 0.72 },     // north
        { pts: [c[2], c[1], c[5], c[6]], shade: 0.86 },     // east
        { pts: [c[0], c[3], c[7], c[4]], shade: 0.8 },      // west
      ].sort((a, b) => b.pts[0].depth - a.pts[0].depth);
      for (const f of faces) poly(f.pts, css(fogged(wall.map((v) => v * f.shade), depth)));
      const ridgeY = h + h * 0.62; const over = 9;
      const r0 = corner(-w / 2 - over, h, 0); const r1 = corner(w / 2 + over, h, 0);
      const e0 = corner(-w / 2 - over, h, d / 2 + over); const e1 = corner(w / 2 + over, h, d / 2 + over);
      const n0 = corner(-w / 2 - over, h, -d / 2 - over); const n1 = corner(w / 2 + over, h, -d / 2 - over);
      const ridge0 = corner(-w / 2 - over, ridgeY, 0); const ridge1 = corner(w / 2 + over, ridgeY, 0);
      const roof = tint(rgb(house.roof));
      const roofFaces = [
        { pts: [e0, e1, ridge1, ridge0], shade: 1.05 },
        { pts: [n1, n0, ridge0, ridge1], shade: 0.7 },
        { pts: [e1, n1, ridge1], shade: 0.86 },
        { pts: [n0, e0, ridge0], shade: 0.8 },
      ].sort((a, b) => b.pts[0].depth - a.pts[0].depth);
      for (const f of roofFaces) poly(f.pts, css(fogged(roof.map((v) => v * f.shade), depth)));
      void r0; void r1;
      // tile lines down the south slope, so the roof reads as a roof
      ctx.strokeStyle = css(roof.map((v) => v * 0.72), 0.55);
      ctx.lineWidth = Math.max(1, 1.6 * (e0 ? e0.s : 1));
      for (let i = 1; i < 6; i += 1) {
        const lx = -w / 2 + (w / 6) * i;
        const a = corner(lx, h + 1, d / 2 + over - 2);
        const b = corner(lx, ridgeY - 2, 2);
        if (a && b) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
      }
      // door, windows (lit after dark), chimney smoke — on the south face
      const k = h / 44;
      const south = (lx, ly) => corner(lx, ly, d / 2 + 0.6);
      poly([south(-8 * k, 0), south(8 * k, 0), south(8 * k, 27 * k), south(-8 * k, 27 * k)],
        css(tint(rgb('#6b4429'))));
      const lit = day.darkness > 0.18;
      for (const wx of [-w / 4 - 4, w / 4 + 4]) {
        poly([south(wx - 7 * k, 18 * k), south(wx + 7 * k, 18 * k),
          south(wx + 7 * k, 33 * k), south(wx - 7 * k, 33 * k)],
        lit ? '#ffca6a' : css(tint(rgb('#2e5a66'))));
        const mid = south(wx, 25 * k);
        if (mid && lit) glowAt(mid.x, mid.y, Math.min(46, 30 * mid.s), 0.35);
      }
      if (house.stable) {
        poly([south(-w / 2 + 6, 0), south(-6, 0), south(-6, 26), south(-w / 2 + 6, 26)],
          css(tint(rgb('#3a2a1c'))));
      }
      const chimney = corner(w / 4, ridgeY + 8, 0);
      if (chimney && depth < 1150) {
        ctx.fillStyle = css(tint(rgb('#8d8578')));
        ctx.fillRect(chimney.x - 4 * chimney.s, chimney.y, 8 * chimney.s, 16 * chimney.s);
        for (let i = 0; i < 4; i += 1) {
          const t = ((st.time * 0.14 + i * 0.25 + x * 0.01) % 1 + 1) % 1;
          ctx.fillStyle = `rgba(245,240,235,${0.4 * (1 - t)})`;
          ctx.beginPath();
          ctx.arc(chimney.x + t * 34 * Math.min(chimney.s, 0.85), chimney.y - t * 62 * Math.min(chimney.s, 0.85),
            (5 + t * 13) * Math.min(chimney.s, 0.85), 0, 6.29);
          ctx.fill();
        }
      }
    }

    function glowAt(sx, sy, r, alpha) {
      const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
      g.addColorStop(0, `rgba(255,205,110,${alpha})`);
      g.addColorStop(1, 'rgba(255,205,110,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(sx, sy, r, 0, 6.29); ctx.fill();
    }

    function drawWindmill(st) {
      const { x, z } = LANDMARKS.windmill;
      const base = ground(x, z); if (!base) return;
      shadowBlob(base, 40);
      const s = base.s; const topY = base.y - 128 * s;
      poly([{ x: base.x - 30 * s, y: base.y }, { x: base.x + 30 * s, y: base.y },
        { x: base.x + 17 * s, y: topY }, { x: base.x - 17 * s, y: topY }],
        css(fogged(tint(rgb('#f3dfae')), base.depth)));
      poly([{ x: base.x - 24 * s, y: topY }, { x: base.x + 24 * s, y: topY },
        { x: base.x, y: topY - 34 * s }], css(fogged(tint(rgb('#6d3b63')), base.depth)));
      ctx.fillStyle = day.darkness > 0.18 ? '#ffca6a' : css(tint(rgb('#2e5a66')));
      ctx.fillRect(base.x - 6 * s, base.y - 86 * s, 12 * s, 16 * s);
      ctx.fillStyle = css(tint(rgb('#6b4429')));
      ctx.fillRect(base.x - 8 * s, base.y - 34 * s, 16 * s, 34 * s);
      const hubY = topY - 8 * s;
      ctx.save(); ctx.translate(base.x, hubY); ctx.rotate(st.time * 0.55);
      for (let i = 0; i < 4; i += 1) {
        ctx.rotate(Math.PI / 2);
        ctx.fillStyle = css(fogged(tint(rgb('#f7e8c3')), base.depth), 0.96);
        ctx.beginPath();
        ctx.moveTo(0, 0); ctx.lineTo(74 * s, -9 * s); ctx.lineTo(74 * s, 13 * s); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = css(tint(rgb('#6b4429'))); ctx.lineWidth = Math.max(1.4, 3 * s);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(78 * s, 2 * s); ctx.stroke();
      }
      ctx.restore();
      ctx.fillStyle = css(tint(rgb('#6b4429')));
      ctx.beginPath(); ctx.arc(base.x, hubY, 6 * s, 0, 6.29); ctx.fill();
    }

    function drawBeacon(st) {
      const { x, z } = LANDMARKS.beacon;
      const base = ground(x, z); if (!base) return;
      const s = base.s; const topY = base.y - 64 * s;
      shadowBlob(base, 36);
      poly([{ x: base.x - 27 * s, y: base.y }, { x: base.x + 27 * s, y: base.y },
        { x: base.x + 16 * s, y: topY }, { x: base.x - 16 * s, y: topY }],
        css(fogged(tint(rgb('#9a8f83')), base.depth)));
      ctx.strokeStyle = css(tint(rgb('#6f6558'))); ctx.lineWidth = Math.max(1, 2.4 * s);
      for (let i = 1; i < 5; i += 1) {
        const y = base.y - i * 16 * s; const half = (27 - i * 2.2) * s;
        ctx.beginPath(); ctx.moveTo(base.x - half, y); ctx.lineTo(base.x + half, y); ctx.stroke();
      }
      ctx.fillStyle = css(tint(rgb('#6f6558')));
      ctx.fillRect(base.x - 25 * s, topY - 9 * s, 50 * s, 10 * s);
      // brazier bowl
      poly([{ x: base.x - 17 * s, y: topY - 9 * s }, { x: base.x + 17 * s, y: topY - 9 * s },
        { x: base.x + 9 * s, y: topY - 24 * s }, { x: base.x - 9 * s, y: topY - 24 * s }],
        css(tint(rgb('#3a2a1c'))));
      if (st.won) {
        const flick = 1 + Math.sin(st.time * 11) * 0.14;
        glowAt(base.x, topY - 40 * s, Math.min(170, 210 * s), 0.55);
        const beam = ctx.createLinearGradient(base.x, topY, base.x, topY - 430 * s);
        beam.addColorStop(0, 'rgba(255,217,122,0.5)'); beam.addColorStop(1, 'rgba(255,217,122,0)');
        ctx.fillStyle = beam;
        ctx.beginPath();
        ctx.moveTo(base.x - 13 * s, topY - 30 * s); ctx.lineTo(base.x + 13 * s, topY - 30 * s);
        ctx.lineTo(base.x + 48 * s, topY - 430 * s); ctx.lineTo(base.x - 48 * s, topY - 430 * s);
        ctx.closePath(); ctx.fill();
        for (const [wHalf, hgt, col] of [[14, 42, '#e4572e'], [9.5, 32, '#f2b33d'], [5, 21, '#fff3d6']]) {
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.moveTo(base.x - wHalf * s, topY - 22 * s);
          ctx.quadraticCurveTo(base.x - wHalf * s, topY - (22 + hgt * 0.6) * s,
            base.x + Math.sin(st.time * 7) * 4 * s, topY - (22 + hgt * flick) * s);
          ctx.quadraticCurveTo(base.x + wHalf * s, topY - (22 + hgt * 0.6) * s,
            base.x + wHalf * s, topY - 22 * s);
          ctx.closePath(); ctx.fill();
        }
      } else if (st.quest >= 4) {
        glowAt(base.x, topY - 30 * s, 60 * s, 0.4);
        ctx.fillStyle = '#f2b33d';
        ctx.beginPath(); ctx.arc(base.x, topY - 30 * s, 5 * s, 0, 6.29); ctx.fill();
      }
    }

    function drawBridge() {
      const segs = 9;
      for (let i = 0; i < segs; i += 1) {
        const z0 = 108 + i * (184 / segs); const z1 = 108 + (i + 1) * (184 / segs);
        const y0 = groundYAt(-20, z0); const y1 = groundYAt(-20, z1);
        poly([project(-47, y0, z0), project(7, y0, z0), project(7, y1, z1), project(-47, y1, z1)],
          css(tint(rgb(i % 2 ? '#a97a4b' : '#b98a58'))));
        for (const sideX of [-47, 7]) {
          const a = project(sideX, y0 + 17, z0); const b = project(sideX, y1 + 17, z1);
          if (a && b) {
            ctx.strokeStyle = css(tint(rgb('#6b4429'))); ctx.lineWidth = Math.max(1.6, 3.4 * a.s);
            ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
          }
          const postTop = project(sideX, y0 + 19, z0); const postBot = project(sideX, y0, z0);
          if (postTop && postBot) {
            ctx.strokeStyle = css(tint(rgb('#6b4429'))); ctx.lineWidth = Math.max(1.6, 3.6 * postTop.s);
            ctx.beginPath(); ctx.moveTo(postBot.x, postBot.y); ctx.lineTo(postTop.x, postTop.y); ctx.stroke();
          }
        }
      }
    }

    function drawDock() {
      poly([project(178, 8, -26), project(276, 8, -26), project(276, 8, 14), project(178, 8, 14)],
        css(tint(rgb('#a97a4b'))));
      for (const [px, pz] of [[196, -24], [196, 12], [240, -24], [240, 12], [272, -24], [272, 12]]) {
        const top = project(px, 16, pz); const bot = project(px, -4, pz);
        if (top && bot) {
          ctx.strokeStyle = css(tint(rgb('#6b4429'))); ctx.lineWidth = Math.max(1.6, 4 * top.s);
          ctx.beginPath(); ctx.moveTo(bot.x, bot.y); ctx.lineTo(top.x, top.y); ctx.stroke();
        }
      }
      const barrel = ground(196, 26);
      if (barrel) {
        ctx.fillStyle = css(tint(rgb('#8a5a33')));
        ctx.beginPath(); ctx.ellipse(barrel.x, barrel.y - 11 * barrel.s, 10 * barrel.s, 12 * barrel.s, 0, 0, 6.29); ctx.fill();
      }
    }

    function drawWell() {
      const base = ground(-52, 92); if (!base) return;
      const s = base.s;
      shadowBlob(base, 20);
      ctx.fillStyle = css(tint(rgb('#9a8f83')));
      ctx.beginPath(); ctx.ellipse(base.x, base.y - 10 * s, 19 * s, 13 * s, 0, 0, 6.29); ctx.fill();
      ctx.fillStyle = css(tint(rgb('#0b5563')));
      ctx.beginPath(); ctx.ellipse(base.x, base.y - 16 * s, 15 * s, 7 * s, 0, 0, 6.29); ctx.fill();
      ctx.strokeStyle = css(tint(rgb('#6b4429'))); ctx.lineWidth = Math.max(1.6, 3.4 * s);
      for (const side of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(base.x + side * 17 * s, base.y - 8 * s);
        ctx.lineTo(base.x + side * 17 * s, base.y - 52 * s); ctx.stroke();
      }
      poly([{ x: base.x - 26 * s, y: base.y - 50 * s }, { x: base.x + 26 * s, y: base.y - 50 * s },
        { x: base.x, y: base.y - 72 * s }], css(tint(rgb('#d94f30'))));
    }

    function drawStall(x, z, colour) {
      const base = ground(x, z); if (!base) return;
      const s = base.s;
      shadowBlob(base, 30);
      ctx.fillStyle = css(tint(rgb('#a97a4b')));
      ctx.fillRect(base.x - 30 * s, base.y - 26 * s, 60 * s, 26 * s);
      for (let i = 0; i < 5; i += 1) {
        ctx.fillStyle = css(tint(rgb(i % 2 ? '#f7e8c3' : colour)));
        ctx.beginPath();
        ctx.moveTo(base.x + (-34 + i * 13.6) * s, base.y - 58 * s);
        ctx.lineTo(base.x + (-20.4 + i * 13.6) * s, base.y - 58 * s);
        ctx.lineTo(base.x + (-24 + i * 13.6) * s, base.y - 40 * s);
        ctx.lineTo(base.x + (-37.6 + i * 13.6) * s, base.y - 40 * s);
        ctx.closePath(); ctx.fill();
      }
      for (let i = 0; i < 6; i += 1) {
        ctx.fillStyle = ['#e4572e', '#f2b33d', '#8fbf5a'][i % 3];
        ctx.beginPath();
        ctx.arc(base.x + (-22 + i * 9) * s, base.y - 30 * s, 4.6 * s, 0, 6.29); ctx.fill();
      }
    }

    function drawPillar(x, z) {
      const base = ground(x, z); if (!base) return;
      const s = base.s;
      const broken = (Math.abs(x * 7 + z * 13) % 3) / 3;
      const hgt = (92 - broken * 44) * s;
      shadowBlob(base, 17);
      ctx.fillStyle = css(fogged(tint(rgb('#b8ab94')), base.depth));
      ctx.fillRect(base.x - 10 * s, base.y - hgt, 20 * s, hgt);
      ctx.fillStyle = css(fogged(tint(rgb('#9a8f83')), base.depth));
      ctx.fillRect(base.x - 14 * s, base.y - hgt - 8 * s, 28 * s, 9 * s);
      ctx.fillRect(base.x - 14 * s, base.y - 8 * s, 28 * s, 8 * s);
      ctx.strokeStyle = css(tint(rgb('#4d7d45'))); ctx.lineWidth = Math.max(1.2, 2.6 * s);
      ctx.beginPath();
      ctx.moveTo(base.x - 8 * s, base.y);
      ctx.quadraticCurveTo(base.x + 10 * s, base.y - hgt * 0.5, base.x - 4 * s, base.y - hgt * 0.92);
      ctx.stroke();
    }

    function drawAltar(st) {
      const { x, z } = LANDMARKS.ruins;
      const base = ground(x, z); if (!base) return;
      const s = base.s;
      shadowBlob(base, 34);
      ctx.fillStyle = css(tint(rgb('#9a8f83')));
      ctx.fillRect(base.x - 30 * s, base.y - 20 * s, 60 * s, 20 * s);
      ctx.fillRect(base.x - 22 * s, base.y - 32 * s, 44 * s, 13 * s);
      const pulse = 0.6 + Math.sin(st.time * 3.4) * 0.25;
      glowAt(base.x, base.y - 48 * s, Math.min(80, 66 * s), 0.4 * pulse + 0.15);
      ctx.fillStyle = '#e4572e';
      ctx.beginPath();
      ctx.moveTo(base.x, base.y - 66 * s); ctx.lineTo(base.x + 9 * s, base.y - 44 * s);
      ctx.lineTo(base.x, base.y - 32 * s); ctx.lineTo(base.x - 9 * s, base.y - 44 * s);
      ctx.closePath(); ctx.fill();
    }

    function drawTree(st, tree) {
      const base = ground(tree.x, tree.z); if (!base) return;
      const s = Math.min(base.s, 2.7) * tree.s * (tree.pine ? 0.56 : 0.7);
      const sway = Math.sin(st.time * 1.1 + tree.sway) * 2.2 * s;
      shadowBlob(base, 24 * tree.s, 0.22);
      ctx.strokeStyle = css(fogged(tint(rgb('#5a3d24')), base.depth));
      ctx.lineWidth = Math.max(1.4, 6 * s);
      ctx.beginPath(); ctx.moveTo(base.x, base.y);
      ctx.lineTo(base.x + sway * 0.4, base.y - 34 * s); ctx.stroke();
      if (tree.pine) {
        const greens = ['#16402f', '#1f5c46', '#2a7355', '#35936a'];
        for (let i = 0; i < 4; i += 1) {
          const wHalf = (44 - i * 9) * s;
          const yBase = base.y - (26 + i * 27) * s;
          const yTop = yBase - 52 * s;
          poly([{ x: base.x - wHalf + sway * (i / 4), y: yBase },
            { x: base.x + wHalf + sway * (i / 4), y: yBase },
            { x: base.x + sway, y: yTop }],
          css(fogged(tint(rgb(greens[i])), base.depth)));
        }
        if (tree.h > 120) {
          poly([{ x: base.x - 9 * s + sway, y: base.y - 138 * s },
            { x: base.x + 9 * s + sway, y: base.y - 138 * s },
            { x: base.x + sway, y: base.y - 162 * s }], css(tint(rgb('#f4f7f7'))));
        }
      } else {
        const autumn = (Math.abs(tree.x * 3 + tree.z) % 5) < 1.4;
        const cols = autumn ? ['#d97b2e', '#e89a3d', '#c95f2e'] : ['#3f7d4e', '#4f9a55', '#69a84f'];
        for (const [ox, oy, r, ci] of [[-22, -58, 27, 0], [22, -60, 26, 1], [0, -84, 32, 2], [0, -56, 28, 1]]) {
          ctx.fillStyle = css(fogged(tint(rgb(cols[ci])), base.depth));
          ctx.beginPath();
          ctx.arc(base.x + ox * s + sway, base.y + oy * s, r * s, 0, 6.29); ctx.fill();
        }
      }
    }

    function drawRock(rock) {
      const base = ground(rock.x, rock.z); if (!base) return;
      const s = Math.min(base.s, 1.9) * rock.s;
      shadowBlob(base, 18 * rock.s, 0.2);
      poly([{ x: base.x - 21 * s, y: base.y }, { x: base.x - 13 * s, y: base.y - 13 * s },
        { x: base.x + 2 * s, y: base.y - 18 * s }, { x: base.x + 16 * s, y: base.y - 10 * s },
        { x: base.x + 22 * s, y: base.y }],
      css(fogged(tint(rgb('#8d8578')), base.depth)));
      poly([{ x: base.x - 13 * s, y: base.y - 13 * s }, { x: base.x + 2 * s, y: base.y - 18 * s },
        { x: base.x + 7 * s, y: base.y - 6 * s }, { x: base.x - 8 * s, y: base.y - 5 * s }],
      css(fogged(tint(rgb('#a79b8a')), base.depth)));
      if (rock.h > 130) {
        poly([{ x: base.x - 9 * s, y: base.y - 15 * s }, { x: base.x + 2 * s, y: base.y - 18 * s },
          { x: base.x + 10 * s, y: base.y - 12 * s }, { x: base.x - 2 * s, y: base.y - 11 * s }],
        css(tint(rgb('#ffffff'))));
      }
    }

    function drawFlower(st, f) {
      const base = ground(f.x, f.z); if (!base) return;
      const s = Math.min(base.s, 1.7);
      ctx.strokeStyle = css(tint(rgb('#3f7d4e'))); ctx.lineWidth = Math.max(1, 1.8 * s);
      ctx.beginPath(); ctx.moveTo(base.x, base.y);
      ctx.lineTo(base.x + Math.sin(st.time * 2 + f.x) * 2 * s, base.y - 9 * s); ctx.stroke();
      ctx.fillStyle = f.c;
      ctx.beginPath(); ctx.arc(base.x, base.y - 11 * s, Math.max(1.6, 3.4 * s), 0, 6.29); ctx.fill();
    }

    function drawPost(st, post) {
      const base = ground(post.x, post.z); if (!base) return;
      const s = Math.min(base.s, 2.4);
      ctx.strokeStyle = css(tint(rgb('#4a3520'))); ctx.lineWidth = Math.max(1.4, 3.6 * s);
      ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(base.x, base.y - 46 * s); ctx.stroke();
      const glow = 0.25 + day.darkness * 1.1;
      glowAt(base.x, base.y - 50 * s, Math.min(64, 52 * s), glow * 0.55);
      ctx.fillStyle = '#ffd97a';
      ctx.fillRect(base.x - 5 * s, base.y - 57 * s, 10 * s, 14 * s);
      ctx.strokeStyle = css(tint(rgb('#4a3520'))); ctx.lineWidth = Math.max(1, 2 * s);
      ctx.strokeRect(base.x - 5 * s, base.y - 57 * s, 10 * s, 14 * s);
      void st;
    }

    function drawShard(st, shard) {
      const base = ground(shard.x, shard.z); if (!base) return;
      const s = base.s;
      const bob = Math.sin(st.time * 2.6 + shard.x) * 5 * s;
      const cy = base.y - 34 * s + bob;
      glowAt(base.x, cy, Math.min(88, 74 * s), 0.6);
      ctx.fillStyle = 'rgba(255,217,122,0.35)';
      ctx.fillRect(base.x - 3 * s, cy - 190 * s, 6 * s, 190 * s);
      ctx.fillStyle = '#f2b33d';
      ctx.beginPath();
      ctx.moveTo(base.x, cy - 21 * s); ctx.lineTo(base.x + 12 * s, cy);
      ctx.lineTo(base.x, cy + 21 * s); ctx.lineTo(base.x - 12 * s, cy);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fff3d6';
      ctx.beginPath();
      ctx.moveTo(base.x, cy - 13 * s); ctx.lineTo(base.x + 6 * s, cy);
      ctx.lineTo(base.x, cy + 13 * s); ctx.lineTo(base.x - 6 * s, cy);
      ctx.closePath(); ctx.fill();
    }

    function drawCoin(st, coin) {
      const base = ground(coin.x, coin.z); if (!base) return;
      const s = Math.min(base.s, 2.6);
      const cy = base.y - 20 * s + Math.sin(st.time * 3 + coin.x * 0.1) * 3 * s;
      const squash = Math.abs(Math.cos(st.time * 3.4 + coin.z));
      ctx.fillStyle = '#f2b33d';
      ctx.beginPath(); ctx.ellipse(base.x, cy, Math.max(1.4, 6.4 * s * squash), 7.8 * s, 0, 0, 6.29); ctx.fill();
      ctx.strokeStyle = '#c98a1e'; ctx.lineWidth = Math.max(1, 2 * s);
      ctx.beginPath(); ctx.ellipse(base.x, cy, Math.max(1, 3.8 * s * squash), 4.8 * s, 0, 0, 6.29); ctx.stroke();
    }

    function drawBush(bush) {
      const base = ground(bush.x, bush.z); if (!base) return;
      const s = Math.min(base.s, 2.5);
      shadowBlob(base, 20, 0.2);
      for (const [ox, oy, r] of [[-13, -13, 15], [13, -13, 15], [0, -24, 18]]) {
        ctx.fillStyle = css(tint(rgb('#2a7355')));
        ctx.beginPath(); ctx.arc(base.x + ox * s, base.y + oy * s, r * s, 0, 6.29); ctx.fill();
      }
      ctx.fillStyle = '#b388ff';
      for (let i = 0; i < 9; i += 1) {
        const a = i * 2.4;
        ctx.beginPath();
        ctx.arc(base.x + Math.cos(a) * 16 * s, base.y - 18 * s + Math.sin(a) * 11 * s, 3.2 * s, 0, 6.29);
        ctx.fill();
      }
    }

    // A cloaked figure, front, back or side depending on where it faces.
    function drawPerson(x, z, opts) {
      const base = opts.at || ground(x, z); if (!base) return null;
      const heightWorld = opts.small ? 25 : 35;
      const s = base.s;
      const hgt = heightWorld * s;
      const bob = opts.moving ? Math.abs(Math.sin(opts.walkPhase)) * 2.6 * s : 0;
      const baseY = base.y - bob;
      let rel = opts.face - state.camYaw;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      const side = Math.abs(Math.sin(rel)) > 0.62 ? Math.sign(Math.sin(rel)) : 0;
      const back = Math.cos(rel) > 0.3;
      if (!opts.seated) shadowBlob(base, 13, 0.3);
      const cloak = css(tint(rgb(opts.cloak)));
      const cloakDark = css(tint(rgb(opts.cloak)).map((v) => v * 0.74));
      // legs
      if (!opts.seated) {
        ctx.strokeStyle = css(tint(rgb('#4a3520')));
        ctx.lineWidth = Math.max(1.6, 4.6 * s); ctx.lineCap = 'round';
        const swing = opts.moving ? Math.sin(opts.walkPhase) * 8 * s : 3 * s;
        for (const dir of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(base.x + dir * 4 * s, baseY - hgt * 0.34);
          ctx.lineTo(base.x + (side ? swing * dir : dir * 5.5 * s), base.y);
          ctx.stroke();
        }
      }
      // cloak body
      const shoulderY = baseY - hgt * 0.78;
      const hemY = opts.seated ? baseY - hgt * 0.18 : baseY - hgt * 0.3;
      const hemHalf = (side ? 7 : 10.5) * s;
      poly([{ x: base.x - 8 * s, y: shoulderY }, { x: base.x + 8 * s, y: shoulderY },
        { x: base.x + hemHalf, y: hemY }, { x: base.x - hemHalf, y: hemY }], cloak);
      poly([{ x: base.x, y: shoulderY }, { x: base.x + 8 * s, y: shoulderY },
        { x: base.x + hemHalf, y: hemY }, { x: base.x, y: hemY }], cloakDark);
      // belt + satchel
      ctx.fillStyle = css(tint(rgb('#6b4429')));
      ctx.fillRect(base.x - 8.6 * s, baseY - hgt * 0.52, 17.2 * s, 3.6 * s);
      if (opts.player) {
        ctx.fillStyle = '#f2b33d';
        ctx.fillRect(base.x - 2.4 * s, baseY - hgt * 0.52, 4.8 * s, 3.6 * s);
      }
      // arms
      ctx.strokeStyle = cloak; ctx.lineWidth = Math.max(1.8, 5 * s); ctx.lineCap = 'round';
      const armSwing = opts.moving ? Math.sin(opts.walkPhase) * 6 * s : 0;
      const handL = { x: base.x - (side ? 3 : 13) * s - armSwing * 0.4, y: baseY - hgt * 0.44 };
      let handR = { x: base.x + (side ? 11 : 13) * s + armSwing * 0.4, y: baseY - hgt * 0.44 };
      if (opts.swing > 0) {
        const k = 1 - opts.swing / 0.3;
        handR = { x: base.x + Math.sin(k * 2.6 - 0.6) * 24 * s, y: baseY - hgt * (0.62 - k * 0.25) };
        ctx.strokeStyle = 'rgba(255,217,122,0.65)'; ctx.lineWidth = Math.max(2, 5 * s);
        ctx.beginPath();
        ctx.arc(base.x, baseY - hgt * 0.55, 34 * s, -2.4 + k * 2.4, -1.7 + k * 2.4);
        ctx.stroke();
      }
      ctx.beginPath(); ctx.moveTo(base.x - 7 * s, shoulderY + 3 * s); ctx.lineTo(handL.x, handL.y); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(base.x + 7 * s, shoulderY + 3 * s); ctx.lineTo(handR.x, handR.y); ctx.stroke();
      // head, hair or hood, face
      const headY = baseY - hgt * 0.9;
      const headR = 5.9 * s;
      if (opts.hood) {
        ctx.fillStyle = cloakDark;
        ctx.beginPath(); ctx.arc(base.x, headY, headR * 1.28, 0, 6.29); ctx.fill();
        poly([{ x: base.x - headR, y: headY - headR * 0.4 }, { x: base.x + headR * 0.4, y: headY - headR * 1.9 },
          { x: base.x + headR * 1.05, y: headY - headR * 0.2 }], cloakDark);
      }
      ctx.fillStyle = css(tint(rgb(opts.skin)));
      ctx.beginPath(); ctx.arc(base.x + side * 2 * s, headY, headR, 0, 6.29); ctx.fill();
      if (!opts.hood) {
        ctx.fillStyle = css(tint(rgb(opts.hair)));
        ctx.beginPath();
        ctx.arc(base.x + side * 2 * s, headY - headR * 0.28, headR * 1.02, Math.PI * 0.95, Math.PI * 2.05);
        ctx.fill();
        if (back) {
          ctx.beginPath(); ctx.arc(base.x, headY + headR * 0.25, headR * 0.95, 0, 6.29); ctx.fill();
        }
      }
      if (!back) {
        ctx.fillStyle = '#2b1d16';
        const eyeY = headY + headR * 0.05;
        if (side) {
          ctx.beginPath(); ctx.arc(base.x + side * headR * 0.62, eyeY, Math.max(1, 1.25 * s), 0, 6.29); ctx.fill();
        } else {
          for (const dir of [-1, 1]) {
            ctx.beginPath(); ctx.arc(base.x + dir * headR * 0.36, eyeY, Math.max(1, 1.25 * s), 0, 6.29); ctx.fill();
          }
          ctx.strokeStyle = '#2b1d16'; ctx.lineWidth = Math.max(1, 1.5 * s);
          ctx.beginPath(); ctx.arc(base.x, headY + headR * 0.34, headR * 0.34, 0.25, Math.PI - 0.25); ctx.stroke();
        }
      }
      if (opts.hood && back) {
        // From behind, the hood covers the head entirely.
        ctx.fillStyle = cloakDark;
        ctx.beginPath(); ctx.arc(base.x, headY, headR * 1.22, 0, 6.29); ctx.fill();
        poly([{ x: base.x - headR * 0.7, y: headY - headR * 0.7 },
          { x: base.x + headR * 0.25, y: headY - headR * 2 },
          { x: base.x + headR * 0.85, y: headY - headR * 0.45 }], cloakDark);
      }
      if (opts.scarf) {
        ctx.fillStyle = css(tint(rgb('#e4572e')));
        ctx.fillRect(base.x - 6.6 * s, shoulderY + 0.5 * s, 13.2 * s, 3.4 * s);
        const flutter = Math.sin(state.time * 6 + x) * 2.4 * s;
        poly([{ x: base.x - 6 * s, y: shoulderY + 3 * s }, { x: base.x - 1.6 * s, y: shoulderY + 3 * s },
          { x: base.x - 10 * s + flutter, y: shoulderY + 17 * s }], css(tint(rgb('#c94f2e'))));
      }
      if (opts.lantern) {
        const ls = Math.min(s, 2.3);   // the lantern stays lantern-sized up close
        const lx = handR.x + 3 * ls; const ly = handR.y + 10 * ls;
        glowAt(lx, ly, Math.min(150, (64 + day.darkness * 90) * s), 0.5 + day.darkness * 0.4);
        ctx.strokeStyle = '#3a2a1c'; ctx.lineWidth = Math.max(1.2, 2.2 * ls);
        ctx.beginPath(); ctx.moveTo(handR.x, handR.y); ctx.lineTo(lx, ly - 8 * ls); ctx.stroke();
        ctx.fillStyle = '#ffd97a';
        ctx.fillRect(lx - 5.4 * ls, ly - 8 * ls, 10.8 * ls, 15 * ls);
        ctx.strokeRect(lx - 5.4 * ls, ly - 8 * ls, 10.8 * ls, 15 * ls);
        ctx.fillStyle = '#3a2a1c';
        ctx.fillRect(lx - 6.4 * ls, ly - 11 * ls, 12.8 * ls, 3.4 * ls);
      }
      return { base, headY, s };
    }

    function nameLabel(at, label, sub) {
      if (!at || at.base.depth > 390) return;
      const y = at.headY - 26 * at.s;
      ctx.font = `700 ${Math.max(12, 15 * Math.min(1.4, at.s))}px ${UI_FONT}`;
      const w = ctx.measureText(label).width + 22;
      ctx.fillStyle = 'rgba(43,29,22,0.78)';
      ctx.beginPath(); ctx.roundRect(at.base.x - w / 2, y - 13, w, sub ? 38 : 26, 9); ctx.fill();
      ctx.fillStyle = PALETTE.parchment; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(label, at.base.x, y + (sub ? -4 : 0));
      if (sub) {
        ctx.font = `500 11.5px ${UI_FONT}`; ctx.fillStyle = PALETTE.parchmentDim;
        ctx.fillText(sub, at.base.x, y + 13);
      }
    }

    function drawNpc(st, npc) {
      const at = drawPerson(npc.x, npc.z, {
        face: npc.face, cloak: npc.cloak, skin: npc.skin, hair: npc.hair,
        small: npc.small, moving: npc.moving, walkPhase: npc.walkPhase,
      });
      const isTarget = (st.quest === 0 || st.quest === 2) && npc.id === 'mira';
      nameLabel(at, isTarget ? `◆ ${npc.name}` : npc.name, npc.role);
    }

    function drawHorse(st, horse, ridden) {
      const base = ridden ? project(p.x, groundYAt(p.x, p.z), p.z) : ground(horse.x, horse.z);
      if (!base) return null;
      const s = base.s;
      let rel = horse.face - st.camYaw;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      const flip = Math.sin(rel) < 0 ? -1 : 1;
      const bodyY = base.y - 34 * s;
      shadowBlob(base, 34, 0.3);
      const coat = css(tint(rgb('#8a5a33')));
      const coatDark = css(tint(rgb('#6b4429')));
      ctx.strokeStyle = coatDark; ctx.lineWidth = Math.max(2, 5.4 * s); ctx.lineCap = 'round';
      const gallop = ridden && p.moving ? Math.sin(p.walkPhase * 1.35) * 15 * s : 0;
      for (const [lx, phase] of [[-20, 0], [-13, 1], [15, 1], [22, 0]]) {
        const swing = gallop * (phase ? 1 : -1) * flip;
        ctx.beginPath();
        ctx.moveTo(base.x + lx * s * flip, bodyY + 6 * s);
        ctx.lineTo(base.x + (lx * flip + swing / s * 0.55) * s, base.y - Math.abs(gallop) * 0.24);
        ctx.stroke();
      }
      ctx.fillStyle = coat;
      ctx.beginPath(); ctx.ellipse(base.x, bodyY, 30 * s, 15 * s, 0, 0, 6.29); ctx.fill();
      // neck and head
      poly([{ x: base.x + 18 * s * flip, y: bodyY - 8 * s },
        { x: base.x + 38 * s * flip, y: bodyY - 34 * s },
        { x: base.x + 48 * s * flip, y: bodyY - 26 * s },
        { x: base.x + 30 * s * flip, y: bodyY + 4 * s }], coat);
      poly([{ x: base.x + 36 * s * flip, y: bodyY - 36 * s },
        { x: base.x + 56 * s * flip, y: bodyY - 27 * s },
        { x: base.x + 53 * s * flip, y: bodyY - 18 * s },
        { x: base.x + 38 * s * flip, y: bodyY - 22 * s }], coat);
      ctx.fillStyle = coatDark;   // mane, tail, ear
      poly([{ x: base.x + 20 * s * flip, y: bodyY - 12 * s },
        { x: base.x + 38 * s * flip, y: bodyY - 38 * s },
        { x: base.x + 42 * s * flip, y: bodyY - 30 * s },
        { x: base.x + 27 * s * flip, y: bodyY - 4 * s }], coatDark);
      poly([{ x: base.x - 29 * s * flip, y: bodyY - 8 * s },
        { x: base.x - 40 * s * flip, y: bodyY + 18 * s },
        { x: base.x - 30 * s * flip, y: bodyY + 16 * s }], coatDark);
      ctx.fillStyle = '#2b1d16';
      ctx.beginPath(); ctx.arc(base.x + 44 * s * flip, bodyY - 28 * s, Math.max(1.2, 1.9 * s), 0, 6.29); ctx.fill();
      // saddle blanket
      ctx.fillStyle = css(tint(rgb('#12808a')));
      ctx.fillRect(base.x - 13 * s, bodyY - 16 * s, 26 * s, 15 * s);
      ctx.fillStyle = css(tint(rgb('#6b4429')));
      ctx.fillRect(base.x - 10 * s, bodyY - 20 * s, 20 * s, 7 * s);
      if (!ridden && base.depth < 340) {
        ctx.font = `700 ${Math.max(12, 14 * Math.min(1.3, s))}px ${UI_FONT}`;
        ctx.fillStyle = 'rgba(43,29,22,0.72)'; ctx.textAlign = 'center';
        const label = 'Clover';
        const w = ctx.measureText(label).width + 20;
        ctx.beginPath(); ctx.roundRect(base.x - w / 2, bodyY - 62 * s, w, 24, 8); ctx.fill();
        ctx.fillStyle = PALETTE.parchment;
        ctx.fillText(label, base.x, bodyY - 62 * s + 13);
      }
      return base;
    }

    function drawBoat(st, boat, sailed) {
      const y = WORLD.waterY + Math.sin(st.time * 1.7 + boat.x * 0.05) * 1.6;
      const base = project(boat.x, y, boat.z);
      if (!base) return null;
      const s = base.s;
      let rel = boat.face - st.camYaw;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      const flip = Math.sin(rel) < 0 ? -1 : 1;
      const hullY = base.y - 8 * s;
      // wake / ripples
      ctx.strokeStyle = 'rgba(220,245,245,0.55)'; ctx.lineWidth = Math.max(1.2, 2.2 * s);
      for (let i = 0; i < 3; i += 1) {
        const rr = (34 + i * 17 + (st.time * 16) % 17) * s;
        ctx.beginPath(); ctx.ellipse(base.x, base.y + 3 * s, rr, rr * 0.24, 0, 0, 6.29); ctx.stroke();
      }
      poly([{ x: base.x - 46 * s, y: hullY - 13 * s }, { x: base.x + 46 * s, y: hullY - 13 * s },
        { x: base.x + 33 * s, y: hullY + 9 * s }, { x: base.x - 33 * s, y: hullY + 9 * s }],
      css(tint(rgb('#7a4a26'))));
      poly([{ x: base.x - 46 * s, y: hullY - 13 * s }, { x: base.x + 46 * s, y: hullY - 13 * s },
        { x: base.x + 42 * s, y: hullY - 5 * s }, { x: base.x - 42 * s, y: hullY - 5 * s }],
      css(tint(rgb('#12808a'))));
      // mast and sail
      ctx.strokeStyle = css(tint(rgb('#5a3d24'))); ctx.lineWidth = Math.max(1.8, 4 * s);
      ctx.beginPath(); ctx.moveTo(base.x, hullY - 10 * s); ctx.lineTo(base.x, hullY - 96 * s); ctx.stroke();
      const billow = Math.sin(st.time * 2.1) * 4 * s;
      poly([{ x: base.x + 3 * s, y: hullY - 94 * s },
        { x: base.x + (40 * flip) * s + billow, y: hullY - 26 * s },
        { x: base.x + 3 * s, y: hullY - 22 * s }], css(tint(rgb('#f7e8c3'))));
      poly([{ x: base.x + 3 * s, y: hullY - 62 * s },
        { x: base.x + (27 * flip) * s + billow * 0.7, y: hullY - 26 * s },
        { x: base.x + 3 * s, y: hullY - 22 * s }], css(tint(rgb('#e4572e'))));
      // stern lantern
      glowAt(base.x - 42 * s * flip, hullY - 26 * s, Math.min(72, 46 * s), 0.45 + day.darkness * 0.4);
      ctx.fillStyle = '#ffd97a';
      ctx.fillRect(base.x - 45 * s * flip, hullY - 32 * s, 6 * s, 9 * s);
      void sailed;
      return base;
    }

    function drawCart(st) {
      const cart = st.cart;
      const base = ground(cart.x, cart.z); if (!base) return;
      const s = base.s;
      let rel = cart.face - st.camYaw;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      const flip = Math.sin(rel) < 0 ? -1 : 1;
      shadowBlob(base, 36, 0.28);
      // horse up front
      const hx = base.x + 52 * s * flip; const hy = base.y - 30 * s;
      ctx.fillStyle = css(tint(rgb('#5d4a3a')));
      ctx.beginPath(); ctx.ellipse(hx, hy, 24 * s, 12 * s, 0, 0, 6.29); ctx.fill();
      poly([{ x: hx + 14 * s * flip, y: hy - 6 * s }, { x: hx + 32 * s * flip, y: hy - 27 * s },
        { x: hx + 42 * s * flip, y: hy - 19 * s }, { x: hx + 22 * s * flip, y: hy + 3 * s }],
      css(tint(rgb('#5d4a3a'))));
      ctx.strokeStyle = css(tint(rgb('#4a3520'))); ctx.lineWidth = Math.max(1.8, 4.4 * s); ctx.lineCap = 'round';
      const trot = Math.sin(st.time * 7) * 8 * s;
      for (const [lx, ph] of [[-15, 0], [14, 1]]) {
        ctx.beginPath(); ctx.moveTo(hx + lx * s, hy + 7 * s);
        ctx.lineTo(hx + lx * s + (ph ? trot : -trot), base.y); ctx.stroke();
      }
      // cart bed, crates, wheels, driver
      ctx.fillStyle = css(tint(rgb('#a97a4b')));
      ctx.fillRect(base.x - 34 * s, base.y - 38 * s, 62 * s, 20 * s);
      ctx.fillStyle = css(tint(rgb('#8a5a33')));
      ctx.fillRect(base.x - 28 * s, base.y - 56 * s, 24 * s, 19 * s);
      ctx.fillStyle = css(tint(rgb('#c94f6d')));
      ctx.fillRect(base.x + 2 * s, base.y - 52 * s, 20 * s, 15 * s);
      for (const wx of [-22, 18]) {
        ctx.strokeStyle = css(tint(rgb('#6b4429'))); ctx.lineWidth = Math.max(2, 4.6 * s);
        ctx.beginPath(); ctx.arc(base.x + wx * s, base.y - 13 * s, 13 * s, 0, 6.29); ctx.stroke();
        const a = st.time * 3.2;
        ctx.beginPath();
        ctx.moveTo(base.x + wx * s - Math.cos(a) * 12 * s, base.y - 13 * s - Math.sin(a) * 12 * s);
        ctx.lineTo(base.x + wx * s + Math.cos(a) * 12 * s, base.y - 13 * s + Math.sin(a) * 12 * s);
        ctx.stroke();
      }
      const driverAt = { x: base.x + 24 * s * flip, y: base.y - 34 * s, depth: base.depth, s };
      drawPerson(cart.x, cart.z, {
        at: driverAt, face: cart.face, cloak: '#12808a', skin: '#c98a5e', hair: '#3a2a1c',
        seated: true, moving: 0, walkPhase: 0,
      });
    }

    function drawDeer(st, deer) {
      const base = ground(deer.x, deer.z); if (!base) return;
      const s = Math.min(base.s, 2.3);
      let rel = deer.face - st.camYaw;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      const flip = Math.sin(rel) < 0 ? -1 : 1;
      const bodyY = base.y - 27 * s;
      shadowBlob(base, 24, 0.24);
      ctx.strokeStyle = css(tint(rgb('#7a4a26'))); ctx.lineWidth = Math.max(1.6, 3.8 * s); ctx.lineCap = 'round';
      const step = deer.flee > 0 || deer.wait <= 0 ? Math.sin(deer.walkPhase) * 9 * s : 0;
      for (const [lx, ph] of [[-14, 0], [13, 1]]) {
        ctx.beginPath(); ctx.moveTo(base.x + lx * s, bodyY + 5 * s);
        ctx.lineTo(base.x + lx * s + (ph ? step : -step), base.y); ctx.stroke();
      }
      ctx.fillStyle = css(tint(rgb('#b07a45')));
      ctx.beginPath(); ctx.ellipse(base.x, bodyY, 22 * s, 11 * s, 0, 0, 6.29); ctx.fill();
      ctx.fillStyle = 'rgba(247,232,195,0.85)';
      for (const [ox, oy] of [[-10, -3], [2, 2], [11, -4]]) {
        ctx.beginPath(); ctx.arc(base.x + ox * s, bodyY + oy * s, 2.6 * s, 0, 6.29); ctx.fill();
      }
      const graze = deer.wait > 0 && deer.flee <= 0;
      const headX = base.x + 27 * s * flip;
      const headY = bodyY - (graze ? 2 : 22) * s;
      ctx.strokeStyle = css(tint(rgb('#b07a45'))); ctx.lineWidth = Math.max(2, 6 * s);
      ctx.beginPath(); ctx.moveTo(base.x + 16 * s * flip, bodyY - 4 * s); ctx.lineTo(headX, headY); ctx.stroke();
      ctx.fillStyle = css(tint(rgb('#b07a45')));
      ctx.beginPath(); ctx.ellipse(headX + 5 * s * flip, headY, 9 * s, 6 * s, 0, 0, 6.29); ctx.fill();
      ctx.strokeStyle = css(tint(rgb('#e8cf96'))); ctx.lineWidth = Math.max(1.2, 2.2 * s);
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(headX, headY - 5 * s);
        ctx.quadraticCurveTo(headX + dir * 7 * s, headY - 17 * s, headX + dir * 12 * s, headY - 21 * s);
        ctx.stroke();
      }
      ctx.fillStyle = '#2b1d16';
      ctx.beginPath(); ctx.arc(headX + 8 * s * flip, headY - 1 * s, Math.max(1, 1.5 * s), 0, 6.29); ctx.fill();
    }

    function drawWisp(st, wisp) {
      const hover = groundYAt(wisp.x, wisp.z) + 34 + Math.sin(wisp.phase) * 6;
      const at = project(wisp.x, hover, wisp.z);
      if (!at) return;
      const s = Math.min(at.s, 2.2);
      glowAt(at.x, at.y, Math.min(84, 62 * s), 0.34);
      const wob = Math.sin(wisp.phase * 2.2) * 4 * s;
      ctx.fillStyle = wisp.flash > 0 ? '#8a6fc9' : '#33244d';
      ctx.beginPath();
      ctx.moveTo(at.x, at.y - 30 * s);
      ctx.quadraticCurveTo(at.x + 19 * s, at.y - 8 * s, at.x + 11 * s, at.y + 16 * s);
      ctx.quadraticCurveTo(at.x + wob, at.y + 30 * s, at.x - 11 * s, at.y + 16 * s);
      ctx.quadraticCurveTo(at.x - 19 * s, at.y - 8 * s, at.x, at.y - 30 * s);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#b388ff';
      for (const dir of [-1, 1]) {
        ctx.beginPath(); ctx.arc(at.x + dir * 6.5 * s, at.y - 6 * s, Math.max(1.4, 2.8 * s), 0, 6.29); ctx.fill();
      }
      ctx.strokeStyle = '#b388ff'; ctx.lineWidth = Math.max(1.2, 2 * s);
      ctx.beginPath(); ctx.arc(at.x, at.y + 5 * s, 5 * s, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
      if (wisp.hp < wisp.maxHp && at.depth < 700) {
        ctx.fillStyle = 'rgba(20,12,8,0.75)';
        ctx.fillRect(at.x - 24 * s, at.y - 46 * s, 48 * s, 7 * s);
        ctx.fillStyle = '#b388ff';
        ctx.fillRect(at.x - 23 * s, at.y - 45 * s, 46 * s * (wisp.hp / wisp.maxHp), 5 * s);
      }
    }

    function drawPlayer(st) {
      if (p.mode === 'horse') {
        const base = drawHorse(st, st.horse, true);
        if (!base) return;
        const seat = { x: base.x, y: base.y - 40 * base.s, depth: base.depth, s: base.s };
        drawPerson(p.x, p.z, {
          at: seat, face: p.face, cloak: '#12808a', skin: '#d99a68', hair: '#3a2a1c',
          hood: true, scarf: true, lantern: true, player: true, seated: true,
          moving: 0, walkPhase: p.walkPhase, swing: p.swing,
        });
        return;
      }
      if (p.mode === 'boat') {
        const base = drawBoat(st, st.boat, true);
        if (!base) return;
        const stand = { x: base.x - 14 * base.s, y: base.y - 10 * base.s, depth: base.depth, s: base.s };
        drawPerson(p.x, p.z, {
          at: stand, face: p.face, cloak: '#12808a', skin: '#d99a68', hair: '#3a2a1c',
          hood: true, scarf: true, lantern: true, player: true,
          moving: 0, walkPhase: p.walkPhase, swing: p.swing,
        });
        return;
      }
      if (p.hurtCd > 0.45) ctx.globalAlpha = 0.55;
      drawPerson(p.x, p.z, {
        face: p.face, cloak: '#12808a', skin: '#d99a68', hair: '#3a2a1c',
        hood: true, scarf: true, lantern: true, player: true,
        moving: p.moving, walkPhase: p.walkPhase, swing: p.swing,
      });
      ctx.globalAlpha = 1;
    }

    function drawTargetMarker(st) {
      const target = questTarget(st);
      if (!target) return;
      const dist = Math.hypot(target.x - p.x, target.z - p.z);
      if (dist < 46) return;
      const at = project(target.x, groundYAt(target.x, target.z), target.z);
      const bearing = Math.atan2(target.x - p.x, -(target.z - p.z)) - st.camYaw;
      if (!at || Math.abs(((bearing + Math.PI) % (Math.PI * 2)) - Math.PI) > 1.15) {
        // off-screen: a gold arrow at the screen edge pointing the way
        const rel = Math.atan2(Math.sin(bearing), Math.cos(bearing));
        const ax = clamp(W / 2 + Math.tan(clamp(rel, -1.2, 1.2)) * focal, 70, W - 70);
        const ay = rel > 2.2 || rel < -2.2 ? H - 210 : 150;
        ctx.save(); ctx.translate(ax, ay); ctx.rotate(rel);
        ctx.fillStyle = PALETTE.gold;
        ctx.beginPath(); ctx.moveTo(0, -17); ctx.lineTo(12, 12); ctx.lineTo(0, 5); ctx.lineTo(-12, 12);
        ctx.closePath(); ctx.fill();
        ctx.restore();
        return;
      }
      const s = clamp(at.s, 0.35, 0.85);
      const bob = Math.sin(st.time * 3.2) * 6;
      const beam = ctx.createLinearGradient(at.x, at.y, at.x, at.y - 300 * s);
      beam.addColorStop(0, 'rgba(255,217,122,0.42)'); beam.addColorStop(1, 'rgba(255,217,122,0)');
      ctx.fillStyle = beam;
      ctx.fillRect(at.x - 7 * s, at.y - 300 * s, 14 * s, 300 * s);
      ctx.fillStyle = PALETTE.gold;
      ctx.beginPath();
      ctx.moveTo(at.x, at.y - 128 * s + bob); ctx.lineTo(at.x + 15 * s, at.y - 102 * s + bob);
      ctx.lineTo(at.x, at.y - 76 * s + bob); ctx.lineTo(at.x - 15 * s, at.y - 102 * s + bob);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = PALETTE.ink; ctx.lineWidth = 2; ctx.stroke();
      ctx.font = `700 ${Math.max(13, 16 * Math.min(1.2, s + 0.4))}px ${UI_FONT}`;
      const label = `${target.label} · ${Math.round(dist / 6)} m`;
      const w = ctx.measureText(label).width + 24;
      ctx.fillStyle = 'rgba(43,29,22,0.82)';
      ctx.beginPath(); ctx.roundRect(at.x - w / 2, at.y - 168 * s + bob, w, 28, 9); ctx.fill();
      ctx.fillStyle = PALETTE.lantern; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(label, at.x, at.y - 168 * s + bob + 15);
    }

    function drawWeather(st, w, h, dayInfo) {
      if (dayInfo.darkness > 0.05) {
        ctx.fillStyle = `rgba(16,20,48,${dayInfo.darkness * 0.42})`;
        ctx.fillRect(0, 0, w, h);
        // fireflies drifting around the keeper after dark
        ctx.fillStyle = 'rgba(255,230,150,0.9)';
        for (let i = 0; i < 26; i += 1) {
          const a = i * 2.39 + st.time * 0.24;
          const fx2 = w / 2 + Math.cos(a) * (120 + (i % 5) * 74);
          const fy2 = h * 0.62 + Math.sin(a * 1.7 + st.time) * 66 + (i % 4) * 22;
          ctx.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(st.time * 1.8 + i * 1.3));
          ctx.beginPath(); ctx.arc(fx2, fy2, 2.4, 0, 6.29); ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
      if (st.weather === 'rain') {
        ctx.fillStyle = 'rgba(70,90,120,0.16)'; ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = 'rgba(200,225,245,0.55)'; ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (let i = 0; i < 150; i += 1) {
          const rx = (i * 173.3 + st.time * 320) % w;
          const ry = (i * 291.7 + st.time * 980) % h;
          ctx.moveTo(rx, ry); ctx.lineTo(rx - 7, ry + 24);
        }
        ctx.stroke();
      }
      if (st.weather === 'fog') {
        const fogGrad = ctx.createLinearGradient(0, h * 0.3, 0, h);
        fogGrad.addColorStop(0, 'rgba(232,238,240,0.28)');
        fogGrad.addColorStop(1, 'rgba(232,238,240,0.52)');
        ctx.fillStyle = fogGrad; ctx.fillRect(0, 0, w, h);
      }
      const vignette = ctx.createRadialGradient(w / 2, h / 2, h * 0.42, w / 2, h / 2, h * 0.98);
      vignette.addColorStop(0, 'rgba(43,29,22,0)');
      vignette.addColorStop(1, 'rgba(43,29,22,0.26)');
      ctx.fillStyle = vignette; ctx.fillRect(0, 0, w, h);
      void FONT; void lakeDistance; void riverZ; void areaAt;
    }
  }

  return { draw };
}
