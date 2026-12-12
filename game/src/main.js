// Entry: keyboard turns on a seeded pass. ?seed=N picks the run,
// ?shot=cover|quest|return|death stages a mid-action frame for screenshots.
import { newGame, takeTurn } from './combat.js';
import { draw } from './render.js';
import { stageShot } from './shots.js';
import { hashSeed } from './rng.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || 8854;
let game = newGame(seed);
if (params.get('shot')) stageShot(params.get('shot'), game);

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
function frame() {
  draw(ctx, game);
  status.textContent = game.log[game.log.length - 1] || '';
}
frame();

const MOVES = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
  k: [0, -1], j: [0, 1], h: [-1, 0], l: [1, 0],
};
addEventListener('keydown', (event) => {
  const key = event.key;
  if (key === 'r' || key === 'R') {
    game = newGame(hashSeed(String(Date.now())) % 100000);
  } else if (MOVES[key]) {
    const [dx, dy] = MOVES[key];
    takeTurn(game, { type: 'move', dx, dy });
    event.preventDefault();
  } else if (['1', '2', '3', '4', '5'].includes(key)) {
    takeTurn(game, { type: 'act', n: Number(key) });
  } else if (key === 'p' || key === 'P') {
    takeTurn(game, { type: 'potion' });
  } else return;
  frame();
});
canvas.addEventListener('click', () => canvas.focus());
