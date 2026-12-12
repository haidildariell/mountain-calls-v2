// Screenshot scenes (?shot=cover|quest|return|death): each stages a mid-run
// moment, then plays REAL turns through the turn engine so HP, log, intents
// and consequences in the frame are the game's own doing — never a first frame.
import { takeTurn, regionOf } from './combat.js';
import { changePass } from './world.js';

function placeNearFoe(g) {
  const foe = regionOf(g).foes.find((f) => f.hp > 0);
  if (!foe) return;
  // stand two tiles west of the foe on open ground, a second foe pulled close
  g.px = Math.max(2, foe.x - 2); g.py = foe.y;
  regionOf(g).tiles[g.py][g.px] = '.';
  const other = regionOf(g).foes.filter((f) => f.hp > 0 && f !== foe)[0];
  if (other) { other.x = g.px + 1; other.y = Math.min(24, g.py + 3); other.intent = 'LUNGE'; }
  foe.intent = 'STRIKE';
}

export function stageShot(name, g) {
  if (name === 'quest') {
    g.region = 8; g.gear = new Set(['boots', 'rope', 'lantern', 'cloak', 'flare']);
    g.gold = 86; g.potions = 2; g.turn = 141;
    const reg = regionOf(g);
    g.px = reg.questAt.x - 3; g.py = reg.questAt.y;
    // A summit guardian stands between @ and the quest glyph, intent showing.
    const guardian = reg.foes[0];
    guardian.x = g.px + 1; guardian.y = g.py; guardian.intent = 'STRIKE';
    const second = reg.foes[1];
    if (second) { second.x = g.px; second.y = g.py + 3; second.intent = 'SPIT'; }
    g.hp = 15;
    takeTurn(g, { type: 'act', n: 2 }); // BRACE into the telegraphed strike
    takeTurn(g, { type: 'act', n: 1 }); // STRIKE back
    g.log.push(`The ${g.world.quest.glyph} is three steps east. Brace, strike, or flare first?`);
  } else if (name === 'return') {
    g.region = 5; g.gear = new Set(['boots', 'rope', 'lantern', 'cloak']);
    g.gold = 112; g.potions = 1; g.turn = 203; g.phase = 'return';
    changePass(g.world);
    placeNearFoe(g);
    g.hp = 13;
    takeTurn(g, { type: 'move', dx: 1, dy: 0 }); // step in, intent answers
    takeTurn(g, { type: 'act', n: 3 }); // BAIT the return wolf
    takeTurn(g, { type: 'act', n: 4 }); // TERRAIN kick
    g.log.push('Quest settled — now west, through a pass that changed behind you.');
  } else if (name === 'death') {
    g.region = 6; g.gear = new Set(['boots', 'lantern']);
    g.gold = 47; g.potions = 0; g.turn = 118; g.hp = 3;
    placeNearFoe(g);
    for (let i = 0; i < 6 && g.phase !== 'dead'; i++) takeTurn(g, { type: 'act', n: 1 });
  } else { // cover: the ordinary encounter, mid-decision
    g.region = 3; g.gear = new Set(['boots', 'flare']);
    g.gold = 38; g.potions = 2; g.turn = 64;
    placeNearFoe(g);
    takeTurn(g, { type: 'move', dx: 1, dy: 0 }); // step in: foe intent answers
    takeTurn(g, { type: 'act', n: 2 });          // BRACE the telegraphed strike
    g.log.push('Intent STRIKE next: [1] trade blows, [2] brace+counter, [3] bait onto ~, [4] kick east, [5] flare?');
  }
  return g;
}
