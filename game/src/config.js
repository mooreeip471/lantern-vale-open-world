// Lantern Vale — every tuning number, colour and line of quest text in one place.
// The vale is a square of open country, 1760 by 1760 world units, crossed on foot,
// on horseback or by boat. North is -z, east is +x; a heading of 0 faces north.

export const WORLD = { bound: 880, waterY: 2, step: 1 / 60 };

export const PLAYER = {
  walkSpeed: 96, sprintSpeed: 158, horseSpeed: 238, boatSpeed: 196,
  turnSpeed: 2.6, radius: 7, maxHealth: 100, maxStamina: 100,
  attackRange: 62, attackArc: 1.15, attackDamage: 34, attackCooldown: 0.42,
};

export const DAY = { secondsPerDay: 360, startAt: 0.715 }; // golden hour on arrival

export const FONT = 'Georgia, "Times New Roman", serif';
export const UI_FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

export const PALETTE = {
  ink: '#2b1d16', parchment: '#fff3d6', parchmentDim: '#f3dfae',
  coral: '#e4572e', coralRoof: '#d94f30', teal: '#12808a', deepTeal: '#0b5563',
  gold: '#f2b33d', lantern: '#ffd97a', plum: '#6d3b63', cream: '#f7e8c3',
  pine: '#1f5c46', pineDark: '#16402f', meadow: '#69a84f', meadowLight: '#8fbf5a',
  sand: '#e8cf96', stone: '#9a8f83', snow: '#f4f7f7', shadow: '#33244d',
};

export const QUEST_STAGES = [
  { title: 'The Dimming Vale', objective: 'Speak with Elder Mira in Coralroof Village' },
  { title: 'Five Lantern Shards', objective: 'Gather the 5 lantern shards scattered across the vale' },
  { title: 'A Flame Rekindled', objective: 'Bring the shards back to Elder Mira' },
  { title: 'Shadows at the Ruins', objective: 'Drive the 3 shadow wisps from the Ember Ruins' },
  { title: 'Light the Sunspire', objective: 'Climb Sunspire and light the great beacon' },
  { title: 'The Vale Shines Again', objective: 'The beacon burns. The vale is yours to wander.' },
];

export const CONTROLS = [
  ['W A S D', 'move'], ['Mouse drag', 'look around'], ['Shift', 'sprint'],
  ['E', 'talk / ride / sail'], ['Click or F', 'lantern swing'],
  ['M', 'full map'], ['H', 'help'], ['P', 'pause'],
];

export const AREA_NAMES = {
  village: 'Coralroof Village', pinewood: 'Whisper Pinewood', lake: 'Mirror Lake',
  ruins: 'The Ember Ruins', mountain: 'Sunspire Mountain', meadow: 'Firefly Meadow',
  river: 'Tealwater River', vale: 'Lantern Vale',
};
