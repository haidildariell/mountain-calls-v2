// Rendering: one dense 1280x720 frame. Map left, decision panel right,
// choices + legend + log along the bottom. Every brief element is on screen
// in every frame: seed, region x/9, quest, true clue, HP, gear, foe intents,
// named action consequences, changed-return banner, outcome, credits.
import { W, H, GEAR } from './world.js';
import { ACTIONS, regionOf, adjacentFoes } from './combat.js';

const TILE_STYLE = {
  '#': ['#', '#e8e3d9', '#3a4157'], '^': ['^', '#ffd166', '#4a3b2a'], 'T': ['T', '#3ddc84', '#123524'],
  '.': ['.', '#8fa3c7', '#16203a'], ',': [',', '#c9b458', '#2a2410'], '~': ['~', '#4cc9f0', '#0b2a4a'],
  '%': ['%', '#ff7b00', '#4a1503'], '=': ['=', '#f72585', '#2b0a1e'], '*': ['*', '#caf0f8', '#1d3557'],
  ':': [':', '#9d4edd', '#1b1030'], '<': ['<', '#ffffff', '#0f766e'], '>': ['>', '#ffffff', '#b45309'],
};
const ITEM_STYLE = { potion: ['!', '#ff4d6d'], gold: ['$', '#ffd60a'] };

export function draw(ctx, g) {
  const reg = regionOf(g);
  ctx.fillStyle = '#0b1020'; ctx.fillRect(0, 0, 1280, 720);
  // Title bar
  ctx.fillStyle = '#1d3557'; ctx.fillRect(0, 0, 1280, 44);
  ctx.font = 'bold 24px monospace'; ctx.fillStyle = '#ffd166';
  ctx.fillText('WHEN THE MOUNTAIN CALLS — ASCII ROGUELIKE', 14, 30);
  ctx.font = 'bold 17px monospace'; ctx.fillStyle = '#caf0f8';
  ctx.fillText(`SEED ${g.seed}  TURN ${g.turn}  PHASE ${g.phase.toUpperCase()}`, 880, 29);

  // Map: 58x27 cells, every cell painted (no empty space).
  const cw = 13.4, ch = 19.6, ox = 10, oy = 52;
  ctx.font = 'bold 17px monospace'; ctx.textBaseline = 'top';
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const t = reg.tiles[y][x];
    const [glyph, fg, bg] = TILE_STYLE[t] || TILE_STYLE['.'];
    ctx.fillStyle = bg; ctx.fillRect(ox + x * cw, oy + y * ch, cw, ch);
    ctx.fillStyle = fg; ctx.fillText(glyph, ox + x * cw + 2, oy + y * ch + 1);
  }
  for (const item of reg.items) {
    if (item.taken) continue;
    const gear = GEAR[item.key];
    const [glyph, color] = gear ? [gear.glyph, '#00f5d4'] : ITEM_STYLE[item.key];
    ctx.fillStyle = '#00000088'; ctx.fillRect(ox + item.x * cw, oy + item.y * ch, cw, ch);
    ctx.fillStyle = color; ctx.fillText(glyph, ox + item.x * cw + 2, oy + item.y * ch + 1);
  }
  if (reg.questAt && g.phase === 'climb') {
    ctx.fillStyle = '#ffd60a'; ctx.fillRect(ox + reg.questAt.x * cw - 2, oy + reg.questAt.y * ch - 2, cw + 4, ch + 4);
    ctx.fillStyle = '#111111'; ctx.fillText(g.world.quest.glyph, ox + reg.questAt.x * cw + 2, oy + reg.questAt.y * ch + 1);
  }
  for (const foe of reg.foes) {
    if (foe.hp <= 0) continue;
    ctx.fillStyle = foe.blind > 0 ? '#555555' : '#e63946';
    ctx.fillRect(ox + foe.x * cw - 1, oy + foe.y * ch - 1, cw + 2, ch + 2);
    ctx.fillStyle = '#ffffff'; ctx.fillText(foe.glyph, ox + foe.x * cw + 2, oy + foe.y * ch + 1);
    // intent tag above each near foe: the telegraph the player answers
    if (Math.abs(foe.x - g.px) + Math.abs(foe.y - g.py) <= 6) {
      ctx.font = 'bold 11px monospace'; ctx.fillStyle = '#ffe66d';
      ctx.fillText(foe.intent, ox + foe.x * cw - 8, oy + foe.y * ch - 13);
      ctx.font = 'bold 17px monospace';
    }
  }
  ctx.fillStyle = '#ffffff'; ctx.fillRect(ox + g.px * cw - 2, oy + g.py * ch - 2, cw + 4, ch + 4);
  ctx.fillStyle = '#111111'; ctx.fillText('@', ox + g.px * cw + 2, oy + g.py * ch + 1);

  // Right decision panel
  const px = 800;
  ctx.fillStyle = '#14213d'; ctx.fillRect(px, 52, 470, 530);
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2; ctx.strokeRect(px, 52, 470, 530);
  let y = 62;
  const line = (text, color = '#e8e3d9', size = 16, bold = false) => {
    ctx.font = `${bold ? 'bold ' : ''}${size}px monospace`; ctx.fillStyle = color;
    ctx.fillText(text, px + 12, y); y += size + 5;
  };
  line(`REGION ${g.region + 1}/9  ${reg.name}`, '#ffd166', 18, true);
  if (reg.changed) line('!! RETURN PASS CHANGED: rockfall + wolves !!', '#ff7b00', 15, true);
  line(`HP ${Math.max(0, g.hp)}/${g.maxHp}  ${'#'.repeat(Math.max(0, Math.round(g.hp / 2)))}${'-'.repeat(Math.max(0, 12 - Math.round(g.hp / 2)))}`, g.hp <= 8 ? '#ff4d6d' : '#3ddc84', 17, true);
  line(`GOLD ${g.gold}   POTIONS ${g.potions} (P = +8 HP)   LAST: ${g.lastChoice}`, '#caf0f8', 15);
  line(`QUEST: ${g.world.quest.title}`, '#ffd60a', 16, true);
  line(`Goal: ${g.world.quest.verb}`, '#e8e3d9', 14);
  line(g.world.clue.slice(0, 52), '#9d4edd', 13);
  line(g.world.clue.slice(52), '#9d4edd', 13);
  line('GEAR (gates danger):', '#00f5d4', 15, true);
  for (const [key, gear] of Object.entries(GEAR)) {
    const has = g.gear.has(key);
    line(` ${has ? '[x]' : '[ ]'} ${gear.glyph} ${gear.name} — ${gear.blurb}`, has ? '#00f5d4' : '#7a8699', 13);
  }
  line('NEAR FOES — INTENT = what it does NEXT turn:', '#ff4d6d', 15, true);
  const near = adjacentFoes(g);
  const shown = (near.length ? near : reg.foes.filter((f) => f.hp > 0)).slice(0, 4);
  if (!shown.length) line(' none alive here — the pass breathes.', '#8fa3c7', 14);
  for (const foe of shown) {
    line(` ${foe.glyph} ${foe.name} HP ${Math.max(0, foe.hp)}/${foe.maxHp} dmg ${foe.dmg} -> INTENT ${foe.intent}`, '#ffe66d', 14, true);
  }
  line('YOUR CHOICE (consequence named):', '#ffd166', 15, true);
  for (const a of ACTIONS) line(` [${a.key}] ${a.name}: ${a.desc}`.slice(0, 58), '#e8e3d9', 12.5);
  line('Move WASD/arrows (bump=strike)  R=new seed', '#8fa3c7', 13);
  line('PASS: 1-2-3-4-5-6-7-8-9  (west < ... > east, quest at 9)', '#caf0f8', 13, true);
  line(`You are at region ${g.region + 1}; ${g.phase === 'return' ? 'quest done — head WEST home' : 'head EAST, gear before glory'}.`, '#ffd166', 13);

  // Bottom strip: log + legend + credits, always visible
  ctx.fillStyle = '#101828'; ctx.fillRect(0, 590, 1280, 130);
  ctx.font = '14px monospace'; ctx.fillStyle = '#3ddc84';
  g.log.slice(-4).forEach((l, i) => ctx.fillText(`> ${l}`.slice(0, 118), 12, 598 + i * 19));
  ctx.font = 'bold 13px monospace'; ctx.fillStyle = '#caf0f8';
  ctx.fillText('LEGEND @ you  g/w/s/k/O foes  % lava  ~ water  = chasm  * frost  : dark  ^ rock  T pine  # wall  ! potion  $ gold  < west  > east  B/R/L/C/F gear', 12, 678);
  ctx.fillStyle = '#7a8699';
  ctx.fillText('Original ASCII art & code by the maker — no external art packs. 9 seeded connected regions, one quest, gear gates danger, changed return, death ends the run.', 12, 698);

  if (g.phase === 'dead' || g.phase === 'won') {
    ctx.fillStyle = 'rgba(5,5,12,0.82)'; ctx.fillRect(140, 210, 1000, 230);
    ctx.strokeStyle = g.phase === 'won' ? '#3ddc84' : '#e63946'; ctx.lineWidth = 4; ctx.strokeRect(140, 210, 1000, 230);
    ctx.font = 'bold 40px monospace'; ctx.fillStyle = g.phase === 'won' ? '#3ddc84' : '#ff4d6d';
    ctx.fillText(g.phase === 'won' ? 'THE CALL ANSWERED' : 'THE MOUNTAIN KEEPS YOU', 300, 250);
    ctx.font = '17px monospace'; ctx.fillStyle = '#ffffff';
    const words = g.outcome.split(' '); let row = '', ry = 310;
    for (const w of words) { if ((row + w).length > 92) { ctx.fillText(row, 180, ry); ry += 24; row = ''; } row += w + ' '; }
    ctx.fillText(row, 180, ry);
  }
}
