// The four screenshot scenes behind ?shot=cover|village|night|ruins. Each one
// stages the real game — same world, same rules, stepped forward with the same
// update the player uses — so a screenshot is a frame of actual play:
// the golden-hour vale from Lantern Hill, a village conversation, sailing
// Mirror Lake by lantern light, and facing the shadow wisps at the Ember Ruins.
import { WORLD } from './config.js';
import { attack, interact, updateGame } from './game.js';

function run(state, seconds, input = {}) {
  const steps = Math.round(seconds / WORLD.step);
  for (let i = 0; i < steps; i += 1) updateGame(state, WORLD.step, input);
}

function place(state, x, z, yaw, pitch = 0.34) {
  state.player.x = x; state.player.z = z;
  state.player.face = yaw; state.camYaw = yaw; state.camPitch = pitch;
}

export function stageShot(name, state) {
  state.weather = 'clear';
  state.weatherT = 9999;
  if (name === 'village') {
    state.timeOfDay = 0.58;
    place(state, -36, 92, -0.16, 0.3);
    run(state, 1.4, { forward: true });
    const mira = state.npcs[0]; mira.x = -40; mira.z = 104; mira.face = 2.9;
    const pip = state.npcs[2]; pip.x = 34; pip.z = 110; pip.face = -0.8;
    const sana = state.npcs[3]; sana.x = 88; sana.z = 100;
    state.horse.x = 108; state.horse.z = 114;
    state.cart.t = 0.55;
    place(state, -14, 142, -0.6, 0.3);
    interact(state);                       // opens Mira's dialog, starts the quest
    run(state, 0.3);
    state.banner = 'village'; state.bannerT = 3;
    return;
  }
  if (name === 'night') {
    state.timeOfDay = 0.935;
    state.quest = 2; state.shards = 5;
    for (const shard of state.shardsLeft) shard.taken = true;
    state.coins = 4;
    state.boat.x = 572; state.boat.z = 58; state.boat.face = -Math.PI / 2 - 0.18;
    state.player.mode = 'boat';
    place(state, 572, 58, -Math.PI / 2 - 0.18, 0.3);
    run(state, 1.15, { forward: true });   // under sail, heading for the dock lights
    state.banner = 'lake'; state.bannerT = 3;
    return;
  }
  if (name === 'ruins') {
    state.timeOfDay = 0.765;
    state.quest = 3; state.shards = 5; state.coins = 9; state.berries = 3;
    for (const shard of state.shardsLeft) shard.taken = true;
    state.horse.x = 466; state.horse.z = -366; state.horse.face = 0.7;
    place(state, 518, -398, 0.62, 0.3);
    run(state, 0.75, { forward: true });   // wisps drift in to meet the lantern
    attack(state);                         // a real lantern swing, mid-arc
    run(state, 0.12);
    state.banner = 'ruins'; state.bannerT = 3;
    return;
  }
  // cover: golden hour on Lantern Hill, the whole vale in one frame
  state.timeOfDay = 0.735;
  place(state, 40, 518, 0.16, 0.32);
  state.cart.t = 0.42; state.cart.dir = 1;
  state.deer[0].x = 178; state.deer[0].z = 424; state.deer[0].face = -0.7;
  state.deer[1].x = 226; state.deer[1].z = 462; state.deer[1].face = -1.1;
  state.deer[2].x = -148; state.deer[2].z = 398; state.deer[2].face = 0.6;
  const pip = state.npcs[2]; pip.x = -2; pip.z = 84;
  run(state, 0.55, { forward: true });
}
