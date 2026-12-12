// World generation: nine seeded, connected regions of one mountain pass.
// The seed picks ONE quest (relic / curse / beast), a true clue, gear that gates
// danger, and how the pass changes on the way back.
import { makeRng } from './rng.js';

export const W = 58, H = 27;
export const REGION_NAMES = [
  'Pinefall Trailhead', 'Goatswitch Ledges', 'Ember Scree', 'The Drowned Stair',
  'Lantern Hollow', 'Ropewind Chasm', 'Frostbite Saddle', 'The Howling Gallery',
  'Summit of the Call',
];
export const GEAR = {
  boots:  { glyph: 'B', name: 'Ember Boots',  gates: '%', blurb: 'walk lava % unburned' },
  rope:   { glyph: 'R', name: 'Rope & Pitons', gates: '=', blurb: 'cross chasm = safely' },
  lantern:{ glyph: 'L', name: 'Storm Lantern', gates: ':', blurb: 'see in dark : / no ambush' },
  cloak:  { glyph: 'C', name: 'Frost Cloak',   gates: '*', blurb: 'cross frost * unchilled' },
  flare:  { glyph: 'F', name: 'Signal Flare',  gates: null, blurb: 'key 5: blind every foe 2 turns' },
};
const QUESTS = [
  { kind: 'relic', title: 'RECOVER THE SUN RELIC', glyph: '&', verb: 'lift the Sun Relic from its cairn' },
  { kind: 'curse', title: 'BREAK THE BELL CURSE', glyph: 'Q', verb: 'ring the cracked bell backwards' },
  { kind: 'beast', title: 'DRIVE OUT THE BEAST', glyph: 'M', verb: 'face the Mountain Beast and drive it off' },
];
const FOES = [
  { glyph: 'g', name: 'Scree Goblin', hp: 6, dmg: 3 },
  { glyph: 'w', name: 'Pass Wolf', hp: 5, dmg: 4 },
  { glyph: 's', name: 'Cairn Skeleton', hp: 8, dmg: 3 },
  { glyph: 'k', name: 'Kite Harpy', hp: 5, dmg: 3 },
  { glyph: 'O', name: 'Ledge Ogre', hp: 14, dmg: 5 },
];
export const INTENTS = ['STRIKE', 'LUNGE', 'GUARD', 'SPIT', 'SHOVE'];

function blankRegion(rng, idx) {
  const tiles = [];
  const themes = [
    { floor: '.', deco: 'T', wall: '^', hazard: null },
    { floor: '.', deco: '^', wall: '#', hazard: null },
    { floor: ',', deco: ':', wall: '^', hazard: '%' },
    { floor: '.', deco: '~', wall: '#', hazard: '~' },
    { floor: ':', deco: ':', wall: '#', hazard: ':' },
    { floor: '.', deco: '^', wall: '^', hazard: '=' },
    { floor: ',', deco: '*', wall: '^', hazard: '*' },
    { floor: '.', deco: 'T', wall: '#', hazard: null },
    { floor: ',', deco: '^', wall: '#', hazard: '%' },
  ];
  const th = themes[idx];
  for (let y = 0; y < H; y++) {
    let row = '';
    for (let x = 0; x < W; x++) {
      if (x === 0 || y === 0 || x === W - 1 || y === H - 1) row += th.wall;
      else if (rng.chance(0.10)) row += th.wall;
      else if (th.hazard && rng.chance(0.09)) row += th.hazard;
      else if (rng.chance(0.16)) row += th.deco;
      else row += th.floor;
    }
    tiles.push(row.split(''));
  }
  // Carve a guaranteed winding path west door -> east door so regions connect.
  let y = Math.floor(H / 2);
  for (let x = 0; x < W; x++) {
    tiles[y][x] = '.'; if (y + 1 < H - 1) tiles[y + 1][x] = '.';
    if (x % 4 === 3) y = Math.max(2, Math.min(H - 3, y + rng.int(-3, 3)));
  }
  tiles[Math.floor(H / 2)][0] = '<';
  tiles[y][W - 1] = '>';
  return { idx, name: REGION_NAMES[idx], tiles, foes: [], items: [], doorY: y, changed: false };
}

export function buildWorld(seedText) {
  const rng = makeRng(seedText);
  const quest = QUESTS[rng.int(0, 2)];
  const questRegion = 8; // the summit always holds the answer; the clue says so truly
  const clue = `True clue: "${quest.glyph} waits in region 9, ${REGION_NAMES[8]} — gear first, glory after."`;
  const regions = [];
  for (let i = 0; i < 9; i++) regions.push(blankRegion(rng, i));
  // Gear placed BEFORE the danger it gates: boots r2, lantern r4, rope r5, cloak r6, flare r3.
  const gearPlan = [['boots', 1], ['flare', 2], ['lantern', 3], ['rope', 4], ['cloak', 5]];
  for (const [key, r] of gearPlan) {
    const reg = regions[r];
    reg.items.push({ key, x: rng.int(8, W - 10), y: rng.int(3, H - 4), taken: false });
    reg.tiles[reg.items[reg.items.length - 1].y][reg.items[reg.items.length - 1].x] = '.';
  }
  // Potions + gold scattered for density and decisions (heal now vs save).
  for (const reg of regions) {
    for (let i = 0; i < 3; i++) reg.items.push({ key: 'potion', x: rng.int(3, W - 4), y: rng.int(2, H - 3), taken: false });
    for (let i = 0; i < 4; i++) reg.items.push({ key: 'gold', x: rng.int(3, W - 4), y: rng.int(2, H - 3), taken: false });
  }
  // Foes scale with altitude; every foe telegraphs its next intent.
  regions.forEach((reg, i) => {
    const n = 2 + Math.floor(i / 2);
    for (let k = 0; k < n; k++) {
      const base = FOES[Math.min(FOES.length - 1, Math.floor(i / 2) + (rng.chance(0.3) ? 1 : 0))];
      reg.foes.push({
        ...base, hp: base.hp + i, maxHp: base.hp + i,
        x: rng.int(14, W - 6), y: rng.int(3, H - 4),
        intent: INTENTS[rng.int(0, INTENTS.length - 1)], blind: 0, id: `${i}-${k}`,
      });
    }
  });
  // Quest object on the summit.
  const summit = regions[questRegion];
  summit.questAt = { x: W - 6, y: Math.floor(H / 2) };
  summit.tiles[summit.questAt.y][summit.questAt.x] = '.';
  return { seedText, quest, questRegion, clue, regions, rngState: rng };
}

/** The pass changes behind you once the quest is settled: rockfall, high water, and fresh foes. */
export function changePass(world) {
  const rng = makeRng(world.seedText + 777);
  for (const reg of world.regions) {
    reg.changed = true;
    for (let i = 0; i < 26; i++) {
      const x = rng.int(2, W - 3), y = rng.int(2, H - 3);
      if (reg.tiles[y][x] === '.' || reg.tiles[y][x] === ',') reg.tiles[y][x] = rng.pick(['~', '^', '*', '%']);
    }
    reg.foes.push({ glyph: 'w', name: 'Return Wolf', hp: 7, maxHp: 7, dmg: 4,
      x: rng.int(10, W - 8), y: rng.int(3, H - 4), intent: 'LUNGE', blind: 0, id: `ret-${reg.idx}` });
  }
}
