import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const SIM = require('../sim.js');
const LV = require('../levels.js');

function settle(w) {
  if (!(w.dead || w.ended)) return;
  w.commitEcho(w.endCause());
  w.newAttempt();
}

function run(def, policy, limit) {
  const w = new SIM.World(def);
  let died = 0;
  for (let i = 0; i < limit && !w.won; i++) {
    if (w.dead || w.ended) { settle(w); died++; }
    const inp = policy(w, i) || {};
    w.step({ left: !!inp.left, right: !!inp.right, jump: !!inp.jump, sac: !!inp.sac });
    if (w.dead || w.ended) { /* settled next loop */ }
  }
  return { won: w.won, used: w.echoesUsed, frames: w.totalFrames, died, x: Math.round(w.p.x), y: Math.round(w.p.y), cause: w.deathCause };
}

const levels = LV.levels;
let failed = 0;
function check(name, cond, extra) {
  if (!cond) { failed++; console.error('FAIL', name, extra || ''); }
  else console.log('ok', name, extra || '');
}

check('16 chambers', levels.length === 16);
check('four wings', LV.wings.length === 4 && LV.wings[3].theme === 'well');
levels.forEach((lv, i) => { const w = new SIM.World(lv); check('parse ' + (i + 1) + ' ' + lv.name, w.L.start && w.L.exit); });

// Stillwater: run, hop the gap, sacrifice at the wall, climb.
const still = run(levels[12], (w) => {
  const p = w.p;
  if (w.echoesUsed === 0 && !p.grounded && p.x >= 235 && p.y < 200) return { right: true, sac: true };
  const jump = (w.echoesUsed === 0 && p.x >= 180) || (w.echoesUsed > 0 && p.x > 200);
  return { right: true, jump: jump };
}, 1400);
check('stillwater cleared', still.won, JSON.stringify(still));

// Pale Saint: get onto the altar and sacrifice, then run the hall.
const saint = run(levels[13], (function () {
  let arm = 0;
  return function (w) {
    const p = w.p;
    if (w.echoesUsed === 0 && p.grounded && p.x > 124 && p.x < 150) return { sac: true };
    const dx = w.wraith.x - p.x;
    if (arm > 0) { arm--; return { right: true, jump: true }; }
    if (p.grounded && dx < 70 && dx > 30) arm = 14;
    return { right: true, jump: arm > 0 };
  };
})(), 1800);
check('pale saint cleared', saint.won && saint.used <= 2, JSON.stringify(saint));

// Lantern: sacrifice on the plate, then continue.
const lantern = run(levels[14], (w) => {
  const p = w.p;
  if (w.echoesUsed === 0 && p.x > 125 && p.x < 148 && p.grounded) return { sac: true };
  const jump = (p.grounded || p.coyote > 0) && p.x > 250 && p.x < 285;
  return { right: true, jump: jump };
}, 1200);
check('lantern cleared', lantern.won, JSON.stringify(lantern));

// Bell: sacrifice on the left seal, cross while the toll is idle.
const bell = run(levels[15], (w) => {
  const p = w.p;
  if (w.echoesUsed === 0) {
    if (p.x < 90) return { right: true };
    if (p.grounded) return { sac: true };
    return { right: true };
  }
  const b = w.boss;
  const hot = b && b.zones.some(z => z.state === 'warn' || z.state === 'live');
  const inZone = b && b.zones.some(z => p.x + 6 > z.x - 8 && p.x < z.x + z.w + 8);
  if (hot && inZone) return { jump: true, right: p.vy < 0 };
  if (hot && p.x > 180 && p.x < 430) return {};
  return { right: true, jump: inZone && p.grounded };
}, 3600);
check('bell cleared', bell.won && bell.used <= 2, JSON.stringify(bell));

if (failed) { console.error(failed + ' failed'); process.exit(1); }
console.log('all chambers passed');
