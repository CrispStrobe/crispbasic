// SPDX-License-Identifier: BSD-3-Clause
import {packWide} from './pack-wide.mjs';

const board = document.querySelector('pre');
const perspective = document.querySelector('#perspective');
const moveButtons = [...document.querySelectorAll('[data-move]')];
const history = [];
const moves = {
  ArrowLeft: ['MA', 'MB', 'MF', -1],
  ArrowRight: ['MA', 'MB', 'MF', 1],
  ArrowUp: ['MB', 'MA', 'MG', -5],
  ArrowDown: ['MB', 'MA', 'MG', 5],
};
const limits = ['A=4', 'MF=A', 'A=20', 'MG=A', 'A=7', 'MH=A', 'A=12', 'MI=A', 'A=17', 'MJ=A'];
const wallSlots = ['MH', 'MI', 'MJ'];
const start = ['A=0', 'MA=A', 'MB=A', 'MC=A', 'MD=A', ...limits];
function movement([axis, other, limit, step]) {
  const block = [
    'A=' + axis, 'C=A', 'B=' + step, 'A=A+B', 'B=A',
    'IF B<0 THEN', 'B=C', 'ENDIF', 'A=B', 'A=A-' + limit,
    'IF A>0 THEN', 'B=C', 'ENDIF',
  ];
  for (const wall of wallSlots) {
    block.push('A=B', 'A=A+' + other, 'A=A-' + wall, 'IF A=0 THEN', 'B=C', 'ENDIF');
  }
  block.push('A=B', axis + '=A',
    'A=MA', 'A=A+MB', 'B=24', 'A=A-B', 'IF A=0 THEN', 'A=1', 'MC=A', 'ENDIF',
    'A=MA', 'A=A+MB', 'IF A=0 THEN', 'A=MC', 'MD=A', 'ENDIF');
  return block;
}
const terrain = ['D....', '..#..', '..#..', '..#..', '....P'];
const render = ['A=MA', 'A=A+MB', 'ME=A'];
for (const [y, row] of terrain.entries()) {
  for (const [x, tile] of [...row].entries()) {
    render.push('A=' + (5 * y + x), 'A=A-ME', 'IF A=0 THEN', 'PRINT "@";',
      'ELSE', 'PRINT "' + tile + '";', 'ENDIF');
  }
  render.push('PRINT');
}
const status = ['A=MD', 'IF A>0 THEN', 'PRINT "DELIVERED"', 'ENDIF',
  'B=A', 'A=MC', 'A=A-B', 'IF A>0 THEN', 'PRINT "RETURN TO DOCK"', 'ENDIF'];

function ray(dx, dy, distance) {
  const code = ['A=MA', 'MK=A', 'A=MB', 'ML=A', 'A=0', 'MM=A', distance + '=A'];
  const blocked = ['A=1', 'MM=A', 'ENDIF'];
  for (let depth = 1; depth <= 3; depth++) {
    code.push('A=MK', 'B=' + dx, 'A=A+B', 'MK=A', 'IF A<0 THEN', ...blocked,
      'A=MK', 'A=A-MF', 'IF A>0 THEN', ...blocked,
      'A=ML', 'B=' + 5 * dy, 'A=A+B', 'ML=A', 'IF A<0 THEN', ...blocked,
      'A=ML', 'A=A-MG', 'IF A>0 THEN', ...blocked);
    for (const wall of wallSlots)
      code.push('A=MK', 'A=A+ML', 'A=A-' + wall, 'IF A=0 THEN', ...blocked);
    code.push('A=MM', 'IF A=0 THEN', 'A=' + depth, distance + '=A', 'ENDIF');
  }
  return code;
}

function firstPerson(heading) {
  const [dx, dy] = {
    ArrowUp: [0, -1], ArrowRight: [1, 0],
    ArrowDown: [0, 1], ArrowLeft: [-1, 0]
  }[heading];
  const rays = ['MN', 'MO', 'MP'];
  const code = rays.flatMap((distance, i) => {
    const side = i - 1;
    return ray(dx - dy * side, dy + dx * side, distance);
  });
  // Near walls fill more of the view. Each column uses the unobstructed
  // distance reported by its ray, computed from the current coordinates.
  for (let row = 0; row < 7; row++) {
    const threshold = 3 - Math.abs(3 - row);
    for (const distance of rays) {
      code.push('A=' + distance, 'B=' + threshold, 'A=A-B', 'IF A<=0 THEN',
        'PRINT "#####";', 'ELSE', 'PRINT ".....";', 'ENDIF');
    }
    code.push('PRINT');
  }
  return code;
}

function draw() {
  // The host serializes the move history. Every bounds check, collision,
  // position update, pickup, delivery and output cell runs in the font.
  const view = perspective.checked ? firstPerson(history.at(-1) ?? 'ArrowRight') : render;
  board.textContent = packWide([...start, ...history.flatMap(key => movement(moves[key])), ...view, ...status], 512);
  for (const button of moveButtons) button.disabled = history.length >= 24;
  document.querySelector('#undo').disabled = history.length === 0;
  const remaining = 24 - history.length;
  document.querySelector('#remaining').textContent = remaining + (remaining === 1 ? ' move left' : ' moves left');
}
function move(key) {
  if (!Object.hasOwn(moves, key) || history.length >= 24) return;
  history.push(key);
  draw();
}
board.addEventListener('keydown', event => {
  if (!Object.hasOwn(moves, event.key)) return;
  event.preventDefault();
  move(event.key);
});
for (const button of moveButtons) button.addEventListener('click', () => move(button.dataset.move));
document.querySelector('#undo').addEventListener('click', () => { history.pop(); draw(); });
document.querySelector('#reset').addEventListener('click', () => { history.length = 0; draw(); });
perspective.addEventListener('change', draw);
draw();
