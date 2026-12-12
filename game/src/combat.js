// Turn engine: every ordinary encounter is a readable tactical choice.
// Foes telegraph INTENT; the player answers with a named action whose
// consequence is printed before and after the turn.
import { buildWorld, changePass, GEAR, INTENTS, W, H } from './world.js';
import { makeRng } from './rng.js';

export const ACTIONS = [
  { key: '1', name: 'STRIKE', desc: 'hit foe 4-7; it answers its intent' },
  { key: '2', name: 'BRACE', desc: 'halve incoming, counter 3 if struck' },
  { key: '3', name: 'BAIT', desc: 'step back, foe lunges onto hazard' },
  { key: '4', name: 'TERRAIN', desc: 'kick foe 2 tiles into rock/hazard +5' },
  { key: '5', name: 'FLARE', desc: 'blind all foes 2 turns, intents gone' },
];
const HAZARD_DMG = { '%': 4, '~': 2, '=': 5, '*': 3, ':': 0 };
const SOLID = new Set(['#', '^', 'T']);

export function newGame(seed) {
  const world = buildWorld(seed);
  return {
    world, seed, region: 0, turn: 0, phase: 'climb', // climb -> return -> won | dead
    px: 2, py: Math.floor(H / 2), hp: 24, maxHp: 24, gold: 0, potions: 1,
    gear: new Set(), log: [
      `The mountain calls. Seed ${seed}.`,
      world.clue,
      'Move WASD/arrows. Bump a foe to strike. Keys 1-5 answer its intent.',
    ],
    lastChoice: '—', outcome: '',
  };
}
export const regionOf = (g) => g.world.regions[g.region];
export const tileAt = (g, x, y) => regionOf(g).tiles[y]?.[x] ?? '#';
export const foeAt = (g, x, y) => regionOf(g).foes.find((f) => f.hp > 0 && f.x === x && f.y === y);
export const adjacentFoes = (g) => regionOf(g).foes.filter((f) => f.hp > 0 && Math.abs(f.x - g.px) + Math.abs(f.y - g.py) <= 2);

function say(g, line) { g.log.push(line); if (g.log.length > 7) g.log.shift(); }
function gearFor(tile) { return Object.entries(GEAR).find(([, v]) => v.gates === tile)?.[0]; }

function hurtPlayer(g, dmg, why) {
  g.hp -= dmg;
  say(g, `${why} You take ${dmg}. HP ${Math.max(0, g.hp)}/${g.maxHp}.`);
  if (g.hp <= 0) {
    g.phase = 'dead';
    g.outcome = `DEAD on turn ${g.turn} in region ${g.region + 1} (${regionOf(g).name}). ` +
      `Quest ${g.world.quest.title} unfinished. Gold ${g.gold}. The pass keeps its secret — press R for a new seed.`;
    say(g, g.outcome);
  }
}
function hurtFoe(g, foe, dmg, why) {
  foe.hp -= dmg;
  say(g, `${why} ${foe.name} takes ${dmg} (HP ${Math.max(0, foe.hp)}/${foe.maxHp}).`);
  if (foe.hp <= 0) { g.gold += 6; say(g, `${foe.name} falls. +6 gold (now ${g.gold}).`); }
}

/** Foes act on the intent they showed last turn, then telegraph a fresh one. */
function foeTurn(g, rng, braced) {
  for (const foe of regionOf(g).foes) {
    if (foe.hp <= 0 || g.phase === 'dead') continue;
    const dist = Math.abs(foe.x - g.px) + Math.abs(foe.y - g.py);
    if (foe.blind > 0) { foe.blind--; foe.intent = 'BLINDED'; continue; }
    if (dist > 6) { // drift toward the @ so encounters actually happen
      const dx = Math.sign(g.px - foe.x), dy = Math.sign(g.py - foe.y);
      if (!SOLID.has(tileAt(g, foe.x + dx, foe.y)) && !foeAt(g, foe.x + dx, foe.y)) foe.x += dx;
      else if (!SOLID.has(tileAt(g, foe.x, foe.y + dy)) && !foeAt(g, foe.x, foe.y + dy)) foe.y += dy;
    } else if (foe.intent === 'GUARD') {
      foe.hp = Math.min(foe.maxHp, foe.hp + 2);
      say(g, `${foe.name} GUARDS: +2 HP, next hit on it is halved.`);
      foe.guarding = true;
    } else if (dist <= 1 || (foe.intent === 'LUNGE' && dist <= 2) || (foe.intent === 'SPIT' && dist <= 4)) {
      let dmg = foe.dmg + (foe.intent === 'LUNGE' ? 2 : 0);
      if (braced) dmg = Math.ceil(dmg / 2);
      hurtPlayer(g, dmg, `${foe.name} ${foe.intent}S${braced ? ' into your BRACE' : ''}!`);
      if (braced && foe.hp > 0) hurtFoe(g, foe, 3, 'Brace counter:');
      if (foe.intent === 'SHOVE' && g.phase !== 'dead') {
        const dx = Math.sign(g.px - foe.x), dy = Math.sign(g.py - foe.y);
        const nx = g.px + dx, ny = g.py + dy;
        if (!SOLID.has(tileAt(g, nx, ny))) { g.px = nx; g.py = ny; say(g, `Shoved onto ${tileAt(g, nx, ny)} — check the legend, terrain matters.`); }
      }
    } else if (dist > 1) {
      const dx = Math.sign(g.px - foe.x), dy = Math.sign(g.py - foe.y);
      if (Math.abs(g.px - foe.x) >= Math.abs(g.py - foe.y) && !SOLID.has(tileAt(g, foe.x + dx, foe.y)) && !foeAt(g, foe.x + dx, foe.y)) foe.x += dx;
      else if (!SOLID.has(tileAt(g, foe.x, foe.y + dy)) && !foeAt(g, foe.x, foe.y + dy)) foe.y += dy;
    }
    foe.intent = INTENTS[rng.int(0, INTENTS.length - 1)];
  }
}

function hazardStep(g) {
  const t = tileAt(g, g.px, g.py);
  if (HAZARD_DMG[t] > 0) {
    const need = gearFor(t);
    if (need && g.gear.has(need)) say(g, `${GEAR[need].name}: ${t} cannot hurt you. Gear gates danger.`);
    else hurtPlayer(g, HAZARD_DMG[t], `Hazard ${t} bites — you lack ${need ? GEAR[need].name : 'the right gear'}!`);
  }
  if (t === ':' && !g.gear.has('lantern')) say(g, 'Dark : — without Storm Lantern foes strike first here.');
}

function pickup(g) {
  const reg = regionOf(g);
  for (const item of reg.items) {
    if (item.taken || item.x !== g.px || item.y !== g.py) continue;
    item.taken = true;
    if (item.key === 'gold') { g.gold += 10; say(g, `Picked up gold. Total ${g.gold}.`); }
    else if (item.key === 'potion') { g.potions++; say(g, `Picked up a potion (now ${g.potions}). Press P to drink +8 HP.`); }
    else { g.gear.add(item.key); say(g, `GEAR: ${GEAR[item.key].name} — ${GEAR[item.key].blurb}.`); }
  }
  if (g.region === g.world.questRegion && reg.questAt && g.px === reg.questAt.x && g.py === reg.questAt.y && g.phase === 'climb') {
    g.phase = 'return';
    changePass(g.world);
    say(g, `QUEST SETTLED: you ${g.world.quest.verb}. Now RETURN west through a CHANGED pass: rockfall, high water, and Return Wolves.`);
  }
  if (g.phase === 'return' && g.region === 0 && g.px <= 1) {
    g.phase = 'won';
    g.outcome = `YOU ANSWERED THE CALL. ${g.world.quest.title} done, home in ${g.turn} turns, HP ${g.hp}/${g.maxHp}, gold ${g.gold}. Press R for a new seed.`;
    say(g, g.outcome);
  }
}

function moveRegion(g, dir) {
  const next = g.region + dir;
  if (next < 0 || next > 8) return false;
  g.region = next;
  g.px = dir > 0 ? 1 : W - 2;
  g.py = Math.floor(H / 2);
  say(g, `Region ${next + 1}/9: ${regionOf(g).name}${regionOf(g).changed ? ' — CHANGED on the return pass!' : ''}`);
  return true;
}

/** One keyboard turn. action: {type:'move',dx,dy} | {type:'act',n} | {type:'potion'} */
export function takeTurn(g, action) {
  if (g.phase === 'dead' || g.phase === 'won') return g;
  const rng = makeRng(g.seed * 100003 + g.turn * 97 + 13);
  g.turn++;
  let braced = false;
  if (action.type === 'potion') {
    if (g.potions > 0) { g.potions--; g.hp = Math.min(g.maxHp, g.hp + 8); g.lastChoice = 'POTION +8 HP'; say(g, `Drank a potion. HP ${g.hp}/${g.maxHp}, potions left ${g.potions}.`); }
    else say(g, 'No potions left — that choice is gone, pick another.');
  } else if (action.type === 'move') {
    const nx = g.px + action.dx, ny = g.py + action.dy;
    const foe = foeAt(g, nx, ny);
    if (foe) { // bump = strike, and the intent still answers
      let dmg = rng.int(4, 7); if (foe.guarding) { dmg = Math.ceil(dmg / 2); foe.guarding = false; }
      g.lastChoice = `STRIKE ${foe.name}`;
      hurtFoe(g, foe, dmg, 'You strike:');
    } else if (tileAt(g, nx, ny) === '>' && nx === W - 1) { moveRegion(g, +1); g.lastChoice = 'EAST to next region'; }
    else if (tileAt(g, nx, ny) === '<' && nx === 0) { moveRegion(g, -1); g.lastChoice = 'WEST to previous region'; }
    else if (!SOLID.has(tileAt(g, nx, ny)) && nx > 0 && nx < W - 1 && ny > 0 && ny < H - 1) {
      g.px = nx; g.py = ny; g.lastChoice = 'MOVE (foes act on intent)';
    } else { g.lastChoice = 'BLOCKED by terrain'; say(g, 'Blocked. Terrain is a wall here — route around or use it with key 4.'); }
  } else if (action.type === 'act') {
    const near = adjacentFoes(g).sort((a, b) => (Math.abs(a.x - g.px) + Math.abs(a.y - g.py)) - (Math.abs(b.x - g.px) + Math.abs(b.y - g.py)))[0];
    const spec = ACTIONS[action.n - 1];
    g.lastChoice = spec ? `${spec.key} ${spec.name}` : '—';
    if (action.n === 2) { braced = true; say(g, 'BRACE: incoming halved this turn, counter 3 if struck.'); }
    else if (action.n === 5) {
      if (g.gear.has('flare')) { regionOf(g).foes.forEach((f) => { f.blind = 2; f.intent = 'BLINDED'; }); say(g, 'FLARE! Every foe blind 2 turns — intents erased. Gear spent its moment.'); g.gear.delete('flare'); }
      else say(g, 'No Signal Flare carried — find F first. Choice wasted, foes act.');
    } else if (!near) say(g, `${spec.name}: no foe in reach. The intent clock still ticks.`);
    else if (action.n === 1) {
      let dmg = rng.int(4, 7); if (near.guarding) { dmg = Math.ceil(dmg / 2); near.guarding = false; }
      hurtFoe(g, near, dmg, `STRIKE vs intent ${near.intent}:`);
    } else if (action.n === 3) { // BAIT: step away, foe lunges onto your old tile
      const ox = g.px, oy = g.py;
      const dx = Math.sign(g.px - near.x) || 1, dy = Math.sign(g.py - near.y);
      const nx = g.px + dx, ny = g.py + dy;
      if (!SOLID.has(tileAt(g, nx, ny)) && !foeAt(g, nx, ny)) { g.px = nx; g.py = ny; }
      say(g, `BAIT: you slip back, ${near.name} lunges onto your old tile ${tileAt(g, ox, oy)}.`);
      near.x = ox; near.y = oy;
      const t = tileAt(g, ox, oy);
      if (HAZARD_DMG[t] > 0) hurtFoe(g, near, HAZARD_DMG[t] + 2, `Hazard ${t} bites the baited foe:`);
      near.intent = 'GUARD';
    } else if (action.n === 4) { // TERRAIN kick
      const dx = Math.sign(near.x - g.px), dy = Math.sign(near.y - g.py);
      let tx = near.x, ty = near.y, hitWall = false;
      for (let i = 0; i < 2; i++) {
        if (SOLID.has(tileAt(g, tx + dx, ty + dy))) { hitWall = true; break; }
        tx += dx; ty += dy;
      }
      near.x = tx; near.y = ty;
      const t = tileAt(g, tx, ty);
      const bonus = hitWall ? 5 : (HAZARD_DMG[t] > 0 ? HAZARD_DMG[t] + 3 : 1);
      hurtFoe(g, near, bonus, `TERRAIN kick into ${hitWall ? 'solid rock' : t}:`);
      near.intent = 'GUARD'; say(g, `${near.name} is stunned: next intent forced GUARD.`);
    }
  }
  pickup(g);
  if (g.phase !== 'dead' && g.phase !== 'won') { hazardStep(g); foeTurn(g, rng, braced); pickup(g); }
  return g;
}
