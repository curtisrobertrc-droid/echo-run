import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const D = require('../daily.js');
const C = require('../cosmetics.js');

let failed = 0;
function check(name, cond, extra) {
  if (!cond) { failed++; console.error('FAIL', name, extra || ''); }
  else console.log('ok', name, extra || '');
}

check('day 1', D.dayNumber('2026-01-01') === 1);
check('12 Dec 2026 is #346', D.dayNumber('2026-12-12') === 346);
check('london winter', D.londonDate(new Date('2026-12-12T03:00:00Z')) === '2026-12-12');
check('london summer clock', D.londonDate(new Date('2026-06-14T23:30:00Z')) === '2026-06-15');

const today = D.londonDate(new Date());
console.log('today', today, 'Daily #' + D.dayNumber(today));

const once = D.chamberForDate('2026-12-12');
const twice = D.chamberForDate('2026-12-12');
check('same date, identical chamber', D.structure(once) === D.structure(twice), once.family + ' ' + once.name);
const next = D.chamberForDate(D.shiftDate('2026-12-12', 1));
check('next date differs', D.structure(once) !== D.structure(next), next.family + ' ' + next.name);

const start = '2026-12-12';
let prev = null;
const secs = [];
const week = [];
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
for (let i = 0; i < 60; i++) {
  const date = D.shiftDate(start, i);
  const chamber = D.chamberForDate(date);
  const again = D.chamberForDate(date);
  const proof = D.verify(chamber);
  const stars = D.starsForRun(proof.frames, proof.hits, chamber.parFrames);
  const stable = D.structure(chamber) === D.structure(again);
  const different = !prev || D.structure(chamber) !== prev;
  const chain = chamber.chain || [];
  const sec = proof.frames / 60;
  secs.push(sec);
  if (!stable || !proof.won || proof.hits !== 0 || stars.stars !== 3 || !different || chain.length < 2 || chain.length > 4 || proof.used < 2 || sec < 12) {
    check('day ' + date, false, JSON.stringify({ stable, won: proof.won, hits: proof.hits, stars: stars.stars, different, chain, sec: Number(sec.toFixed(1)), used: proof.used }));
  }
  prev = D.structure(chamber);
  if (i < 7) {
    const parts = date.split('-').map(Number);
    const dow = DOW[new Date(Date.UTC(parts[0], parts[1] - 1, parts[2])).getUTCDay()];
    week.push({ dow, date, tier: chamber.tier, chain: chain.join('+'), echoes: proof.used, sec, name: chamber.name });
  }
}
const sorted = secs.slice().sort((a, b) => a - b);
const median = sorted[29];
check('no day under 12 seconds', sorted[0] >= 12, 'min ' + sorted[0].toFixed(1) + 's');
check('median solve time over 20 seconds', median > 20, 'median ' + median.toFixed(1) + 's');
check('next 60 days solved, stable, and distinct from the day before', failed === 0);
console.log('min ' + sorted[0].toFixed(1) + 's   median ' + median.toFixed(1) + 's   max ' + sorted[59].toFixed(1) + 's');
console.log('');
console.log('day        dow  tier       chain                      echoes  solve');
week.forEach((row) => {
  const chain = row.chain.padEnd(26, ' ');
  console.log(row.date + '  ' + row.dow + '  ' + String(row.tier).padEnd(9, ' ') + '  ' + chain + '  ' + String(row.echoes).padStart(2, ' ') + '      ' + row.sec.toFixed(1) + 's   ' + row.name);
});

function memory() {
  const m = {};
  return {
    getItem(k) { return Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null; },
    setItem(k, v) { m[k] = String(v); }
  };
}
const old = {
  unlocked: 7,
  stars: { 0: 3, 1: 2, 2: 1 },
  best: { 0: { echoes: 1, frames: 400 } },
  music: false,
  sfx: true,
  shake: true,
  seenHow: true,
  seenCoach: true,
  volume: 0.4,
  muted: true,
  seen: { 0: 1 },
  quality: 1
};
const store = memory();
store.setItem('echorun.save.v1', JSON.stringify(old));
const loaded = C.loadCampaign(store);
check('old save unlock', loaded.unlocked === 7 && loaded.music === false && loaded.muted === true && loaded.volume === 0.4);
check('old save stars', loaded.stars[0] === 3 && loaded.stars[1] === 2 && C.campaignStars(loaded) === 6);
check('old save keeps extra fields', loaded.quality === 1 && loaded.seen[0] === 1 && loaded.best[0].frames === 400);
check('cosmetics key absent', store.getItem('echorun.cosmetics.v1') == null);
const fresh = C.loadCosmetics(store);
check('cosmetics default beside the old save', fresh.knight === 'ash' && fresh.trail === 'pale' && fresh.crest === false);
C.saveCosmetics(store, fresh);
const still = JSON.parse(store.getItem('echorun.save.v1'));
check('cosmetics save leaves the campaign save', still.unlocked === 7 && still.stars[0] === 3 && still.music === false);
check('garbage save falls back', C.loadCampaign({ getItem() { return '{'; }, setItem() {} }).unlocked === 1);

const dayStore = memory();
const gate = D.beginScored('2026-12-12', dayStore);
check('first entry is scored', gate.practice === false && D.peek('2026-12-12', dayStore).consumed);
check('second entry is practice', D.beginScored('2026-12-12', dayStore).practice === true);
D.recordClear('2026-12-12', { stars: 2, frames: 800, score: 22000, practice: false }, dayStore);
D.recordClear('2026-12-12', { stars: 3, frames: 500, score: 99999, practice: true }, dayStore);
const after = D.loadState(dayStore).days['2026-12-12'];
check('practice does not replace the posted score', after.posted && after.score === 22000 && after.stars === 3);
check('star sum uses the best', D.starSum(D.loadState(dayStore)) === 3);

if (failed) { console.error(failed + ' failed'); process.exit(1); }

const probeUrl = 'https://deadspan-arcade.curtis-robert-rc.workers.dev/api/scores?game=echorun&period=day&date=' + today + '&limit=5';
try {
  const res = await fetch(probeUrl, { signal: AbortSignal.timeout(6000) });
  const text = await res.text();
  console.log('GET probe', res.status, text.slice(0, 240).replace(/\s+/g, ' '));
} catch (err) {
  console.log('GET probe error', err && err.message);
}
console.log('all passed');
