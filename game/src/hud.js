// Everything drawn over the world: the quest panel, minimap and full map with
// the gold route to the objective, health and stamina, dialog, toasts, area
// banners, help and the beacon-lit victory panel.
import { AREA_NAMES, CONTROLS, FONT, PALETTE, QUEST_STAGES, UI_FONT } from './config.js';
import { objectiveText, questTarget } from './game.js';
import { LANDMARKS, PATHS, riverZ } from './world.js';

function panel(ctx, x, y, w, h, alpha = 0.88) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = '#2b1d16';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.fill();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(242,179,61,0.75)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(x + 1, y + 1, w - 2, h - 2, 13); ctx.stroke();
  ctx.restore();
}

function text(ctx, str, x, y, size, colour, align = 'left', font = UI_FONT, weight = '600') {
  ctx.fillStyle = colour;
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

export function clockLabel(timeOfDay) {
  const hours = Math.floor(timeOfDay * 24);
  const mins = Math.floor((timeOfDay * 24 - hours) * 60);
  const phase = timeOfDay < 0.24 || timeOfDay > 0.87 ? 'Night'
    : timeOfDay < 0.34 ? 'Dawn' : timeOfDay < 0.7 ? 'Day'
      : timeOfDay < 0.81 ? 'Golden hour' : 'Dusk';
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')} · ${phase}`;
}

/** The vale from above: lake, river, paths, landmarks, player and gold route. */
export function drawMap(ctx, state, x, y, size, full = false) {
  const toX = (wx) => x + (wx + 920) / 1840 * size;
  const toY = (wz) => y + (wz + 920) / 1840 * size;
  const s = size / 1840;
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x, y, size, size, full ? 18 : 14); ctx.clip();
  const grad = ctx.createLinearGradient(x, y, x, y + size);
  grad.addColorStop(0, '#7fae56'); grad.addColorStop(1, '#5d9448');
  ctx.fillStyle = grad; ctx.fillRect(x, y, size, size);
  ctx.fillStyle = 'rgba(31,92,70,0.34)';                       // pinewood
  ctx.beginPath(); ctx.ellipse(toX(-560), toY(60), 330 * s, 520 * s, 0.2, 0, 6.29); ctx.fill();
  ctx.beginPath(); ctx.ellipse(toX(-260), toY(-470), 360 * s, 300 * s, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = 'rgba(232,207,150,0.5)';                      // meadow
  ctx.beginPath(); ctx.ellipse(toX(330), toY(540), 380 * s, 240 * s, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#8d8578';                                    // Sunspire
  ctx.beginPath();
  ctx.moveTo(toX(-560), toY(-880)); ctx.lineTo(toX(-250), toY(-380)); ctx.lineTo(toX(-880), toY(-380));
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f4f7f7';
  ctx.beginPath();
  ctx.moveTo(toX(-560), toY(-880)); ctx.lineTo(toX(-455), toY(-700)); ctx.lineTo(toX(-665), toY(-700));
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(167,155,138,0.75)';                     // ruins plateau
  ctx.beginPath(); ctx.ellipse(toX(624), toY(-516), 250 * s, 220 * s, 0, 0, 6.29); ctx.fill();
  ctx.strokeStyle = '#12808a'; ctx.lineCap = 'round';           // river
  ctx.lineWidth = Math.max(3, 62 * s);
  ctx.beginPath();
  for (let wx = -920; wx <= 300; wx += 40) {
    const px = toX(wx); const py = toY(riverZ(wx));
    if (wx === -920) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.stroke();
  ctx.fillStyle = '#1595a3';                                    // Mirror Lake
  ctx.beginPath(); ctx.ellipse(toX(486), toY(-42), 302 * s, 248 * s, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#69a84f';
  ctx.beginPath(); ctx.ellipse(toX(500), toY(-64), 74 * s, 62 * s, 0, 0, 6.29); ctx.fill();
  ctx.strokeStyle = 'rgba(232,207,150,0.95)';                   // paths
  ctx.lineWidth = Math.max(1.6, 15 * s);
  for (const path of PATHS) {
    ctx.beginPath();
    path.forEach(([px, pz], i) => (i === 0 ? ctx.moveTo(toX(px), toY(pz)) : ctx.lineTo(toX(px), toY(pz))));
    ctx.stroke();
  }
  ctx.fillStyle = '#d94f30';                                    // village roofs
  for (const [hx, hz] of [[-152, -38], [-58, -72], [44, -52], [-168, 58], [58, 62], [-96, 118], [128, -118]]) {
    ctx.fillRect(toX(hx) - 4 * s * 8, toY(hz) - 3 * s * 8, 8 * s * 8, 6 * s * 8);
  }
  const target = questTarget(state);
  if (target) {                                                 // gold route
    ctx.strokeStyle = '#ffd97a'; ctx.lineWidth = full ? 4 : 2.6;
    ctx.setLineDash([2, full ? 13 : 8]); ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(toX(state.player.x), toY(state.player.z));
    ctx.lineTo(toX(target.x), toY(target.z));
    ctx.stroke(); ctx.setLineDash([]);
    const pulse = 1 + Math.sin(state.time * 5) * 0.25;
    ctx.fillStyle = '#f2b33d';
    ctx.beginPath(); ctx.arc(toX(target.x), toY(target.z), (full ? 11 : 7) * pulse, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#2b1d16';
    ctx.beginPath(); ctx.arc(toX(target.x), toY(target.z), full ? 4.5 : 3, 0, 6.29); ctx.fill();
  }
  for (const npc of state.npcs) {
    ctx.fillStyle = '#fff3d6';
    ctx.beginPath(); ctx.arc(toX(npc.x), toY(npc.z), full ? 5 : 3, 0, 6.29); ctx.fill();
  }
  ctx.fillStyle = '#6d3b63';                                    // horse & boat
  ctx.beginPath(); ctx.arc(toX(state.horse.x), toY(state.horse.z), full ? 6 : 3.6, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#0b5563';
  ctx.beginPath(); ctx.arc(toX(state.boat.x), toY(state.boat.z), full ? 6 : 3.6, 0, 6.29); ctx.fill();
  // player arrow
  ctx.save();
  ctx.translate(toX(state.player.x), toY(state.player.z));
  ctx.rotate(state.player.face);
  ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#2b1d16'; ctx.lineWidth = 1.6;
  const a = full ? 15 : 10;
  ctx.beginPath(); ctx.moveTo(0, -a); ctx.lineTo(a * 0.62, a * 0.8); ctx.lineTo(0, a * 0.38);
  ctx.lineTo(-a * 0.62, a * 0.8); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  if (full) {
    const labels = [
      ['SUNSPIRE BEACON', LANDMARKS.beacon], ['EMBER RUINS', LANDMARKS.ruins],
      ['MIRROR LAKE', { x: 486, z: 90 }], ['CORALROOF VILLAGE', LANDMARKS.village],
      ['WHISPER PINEWOOD', { x: -540, z: 210 }], ['FIREFLY MEADOW', { x: 330, z: 610 }],
      ['TEALWATER RIVER', { x: -420, z: 300 }],
    ];
    for (const [label, at] of labels) {
      ctx.fillStyle = 'rgba(43,29,22,0.72)';
      ctx.font = `700 15px ${UI_FONT}`; ctx.textAlign = 'center';
      ctx.fillText(label, toX(at.x), toY(at.z));
    }
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(242,179,61,0.85)'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.roundRect(x, y, size, size, full ? 18 : 14); ctx.stroke();
  text(ctx, 'N', x + size / 2, y + (full ? 20 : 15), full ? 19 : 15, PALETTE.parchment, 'center', FONT, '700');
}

function bar(ctx, x, y, w, frac, colour, label) {
  ctx.fillStyle = 'rgba(20,12,8,0.72)';
  ctx.beginPath(); ctx.roundRect(x, y, w, 17, 8); ctx.fill();
  ctx.fillStyle = colour;
  if (frac > 0.01) { ctx.beginPath(); ctx.roundRect(x + 2, y + 2, (w - 4) * frac, 13, 6); ctx.fill(); }
  text(ctx, label, x + 10, y + 9, 11.5, '#fff3d6', 'left', UI_FONT, '700');
}

export function drawHud(ctx, state, W, H, ui) {
  const p = state.player;
  const u = H / 800;
  // Title + clock, top left
  panel(ctx, 18 * u, 16 * u, 252 * u, 66 * u, 0.78);
  text(ctx, 'LANTERN VALE', 36 * u, 40 * u, 25 * u, PALETTE.lantern, 'left', FONT, '700');
  const weatherIcon = state.weather === 'rain' ? '🌧 Rain' : state.weather === 'fog' ? '🌫 Fog' : '☀ Clear';
  text(ctx, `${clockLabel(state.timeOfDay)}   ${weatherIcon}`, 36 * u, 66 * u, 14.5 * u, PALETTE.parchment);

  // Quest panel, top centre
  const target = questTarget(state);
  const dist = target ? Math.round(Math.hypot(target.x - p.x, target.z - p.z) / 6) : 0;
  panel(ctx, W / 2 - 300 * u, 16 * u, 600 * u, 74 * u, 0.86);
  text(ctx, `◆ ${QUEST_STAGES[state.quest].title}`, W / 2, 40 * u, 19 * u, PALETTE.gold, 'center', FONT, '700');
  const objective = objectiveText(state) + (target ? `   ·   ${dist} m` : '');
  text(ctx, objective, W / 2, 68 * u, 16.5 * u, PALETTE.parchment, 'center');

  // Minimap, top right
  const mapSize = 224 * u;
  drawMap(ctx, state, W - mapSize - 18 * u, 16 * u, mapSize);
  text(ctx, 'M — full map', W - mapSize / 2 - 18 * u, 16 * u + mapSize + 16 * u, 13 * u, PALETTE.parchment, 'center');

  // Health, stamina and satchel, bottom left
  panel(ctx, 18 * u, H - 118 * u, 286 * u, 100 * u, 0.82);
  bar(ctx, 34 * u, H - 102 * u, 254 * u, p.health / 100, '#e4572e', `♥ Health ${Math.ceil(p.health)}`);
  bar(ctx, 34 * u, H - 78 * u, 254 * u, p.stamina / 100, '#8fbf5a', 'Stamina');
  const mode = p.mode === 'horse' ? '🐴 Riding Clover' : p.mode === 'boat' ? "⛵ Sailing Bram's boat" : '🥾 On foot';
  text(ctx, `${mode}   ✦ ${state.shards}/5   ● ${state.coins}   🫐 ${state.berries}`,
    34 * u, H - 40 * u, 15 * u, PALETTE.parchment);

  // Controls, bottom right
  panel(ctx, W - 268 * u, H - 178 * u, 250 * u, 160 * u, 0.78);
  CONTROLS.forEach(([key, what], i) => {
    const y = H - 154 * u + i * 17.6 * u;
    text(ctx, key, W - 248 * u, y, 14 * u, PALETTE.lantern, 'left', UI_FONT, '700');
    text(ctx, what, W - 128 * u, y, 14 * u, PALETTE.parchment);
  });

  // Area banner
  if (state.bannerT > 0 && state.banner) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, state.bannerT / 0.8, (3.4 - state.bannerT) / 0.5 + 0.2);
    text(ctx, AREA_NAMES[state.banner], W / 2, 156 * u, 42 * u, '#fff3d6', 'center', FONT, '700');
    ctx.fillStyle = PALETTE.gold;
    ctx.fillRect(W / 2 - 120 * u, 184 * u, 240 * u, 3 * u);
    ctx.restore();
  }

  // Toast
  if (state.toastT > 0 && state.toast && !state.dialog) {
    ctx.font = `600 ${17 * u}px ${UI_FONT}`;
    const w = Math.min(W - 80 * u, ctx.measureText(state.toast).width + 44 * u);
    panel(ctx, W / 2 - w / 2, H - 148 * u, w, 42 * u, 0.9);
    text(ctx, state.toast, W / 2, H - 126 * u, 17 * u, PALETTE.parchment, 'center');
  }

  // Interact prompt
  if (ui.prompt && !state.dialog) {
    ctx.font = `700 ${17 * u}px ${UI_FONT}`;
    const w = ctx.measureText(ui.prompt).width + 40 * u;
    ctx.fillStyle = PALETTE.gold;
    ctx.beginPath(); ctx.roundRect(W / 2 - w / 2, H - 96 * u, w, 40 * u, 20 * u); ctx.fill();
    text(ctx, ui.prompt, W / 2, H - 75 * u, 17 * u, PALETTE.ink, 'center', UI_FONT, '800');
  }

  // Dialog
  if (state.dialog) {
    const w = Math.min(680 * u, W - 120 * u);
    const x = W / 2 - w / 2; const y = H - 196 * u;
    panel(ctx, x, y, w, 128 * u, 0.94);
    text(ctx, state.dialog.name, x + 30 * u, y + 30 * u, 22 * u, PALETTE.gold, 'left', FONT, '700');
    text(ctx, state.dialog.role, x + 30 * u + ctx.measureText(state.dialog.name).width + 56 * u,
      y + 31 * u, 14.5 * u, PALETTE.parchmentDim);
    wrapText(ctx, state.dialog.lines[state.dialog.index], x + 30 * u, y + 66 * u, w - 60 * u, 18.5 * u);
    text(ctx, 'E ▸', x + w - 44 * u, y + 104 * u, 16 * u, PALETTE.lantern, 'center', UI_FONT, '800');
  }

  // Victory
  if (state.winT > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, state.winT / 1.2);
    panel(ctx, W / 2 - 330 * u, H * 0.3, 660 * u, 168 * u, 0.92);
    text(ctx, '✦ THE VALE SHINES AGAIN ✦', W / 2, H * 0.3 + 48 * u, 34 * u, PALETTE.lantern, 'center', FONT, '700');
    text(ctx, 'The Sunspire beacon burns over Coralroof, the lake and the pinewood.',
      W / 2, H * 0.3 + 92 * u, 17.5 * u, PALETTE.parchment, 'center');
    text(ctx, `${state.coins} sun coins · ${state.berries} glowberries · keep exploring, keeper`,
      W / 2, H * 0.3 + 126 * u, 16 * u, PALETTE.parchmentDim, 'center');
    ctx.restore();
  }

  if (ui.map) {
    ctx.fillStyle = 'rgba(20,12,8,0.62)'; ctx.fillRect(0, 0, W, H);
    const size = Math.min(H - 90 * u, W - 340 * u);
    drawMap(ctx, state, W / 2 - size / 2, 34 * u, size, true);
    text(ctx, 'LANTERN VALE — the gold dotted line is your route · M to close',
      W / 2, 34 * u + size + 28 * u, 17 * u, PALETTE.parchment, 'center', FONT, '700');
  }
  if (ui.help) {
    ctx.fillStyle = 'rgba(20,12,8,0.66)'; ctx.fillRect(0, 0, W, H);
    panel(ctx, W / 2 - 340 * u, H / 2 - 240 * u, 680 * u, 480 * u, 0.96);
    text(ctx, 'How to keep the vale', W / 2, H / 2 - 196 * u, 32 * u, PALETTE.lantern, 'center', FONT, '700');
    const lines = [
      'You are the lantern-keeper. Relight the Sunspire beacon:',
      'talk to Elder Mira, gather 5 lantern shards, drive the wisps',
      'from the Ember Ruins, then climb the mountain and light it.',
      '',
      'W A S D move · drag the mouse to look · Shift sprint',
      'E talks, rides Clover the horse and sails Bram\'s boat',
      'Click or F swings your lantern at shadow wisps',
      'M full map · P pause · glowberries mend you',
      '',
      'Cross the vale however you like — bridge, horse, boat,',
      'or straight over the hills. Day turns to night; rain and',
      'fog roll through. Follow the gold marker and lantern posts.',
    ];
    lines.forEach((line, i) => text(ctx, line, W / 2, H / 2 - 140 * u + i * 30 * u, 18 * u, PALETTE.parchment, 'center'));
  }
  if (ui.paused) {
    ctx.fillStyle = 'rgba(20,12,8,0.5)'; ctx.fillRect(0, 0, W, H);
    text(ctx, 'Paused — P to resume', W / 2, H / 2, 36 * u, PALETTE.parchment, 'center', FONT, '700');
  }
}

function wrapText(ctx, str, x, y, maxWidth, size) {
  ctx.fillStyle = PALETTE.parchment;
  ctx.font = `500 ${size}px ${UI_FONT}`;
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  const words = str.split(' ');
  let line = ''; let row = 0;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      ctx.fillText(line, x, y + row * size * 1.35);
      line = word; row += 1;
    } else line = trial;
  }
  if (line) ctx.fillText(line, x, y + row * size * 1.35);
}
