import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const S = require('../shop.js');
const C = require('../cosmetics.js');
const D = require('../daily.js');

let failed = 0;
function check(name, cond, extra) {
  if (!cond) { failed++; console.error('FAIL', name, extra === undefined ? '' : extra); }
  else console.log('ok', name, extra === undefined ? '' : extra);
}

function memory() {
  const m = {};
  return {
    getItem(k) { return Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null; },
    setItem(k, v) { m[k] = String(v); }
  };
}

check('london winter date', S.londonDate(new Date('2026-12-12T00:30:00Z')) === '2026-12-12');
check('london summer date', S.londonDate(new Date('2026-06-14T23:30:00Z')) === '2026-06-15');
check('london month', S.londonMonth(new Date('2026-12-12T12:00:00Z')) === '2026-12');
check('matches daily london date', S.londonDate(new Date('2026-06-14T23:30:00Z')) === D.londonDate(new Date('2026-06-14T23:30:00Z')));

const camp = { unlocked: 2, stars: { 0: 3, 1: 1 }, best: {}, music: true };
const store = memory();
let gain = S.reconcile(camp, { v: 1, days: {} }, store, new Date('2026-12-12T12:00:00Z'));
const expectStars = S.GRANT_CLEAR * 2 + S.GRANT_STAR * (3 + 1);
check('embers from clears and stars', gain.gained === expectStars && S.balance(store) === expectStars, String(gain.gained));
const again = S.reconcile(camp, { v: 1, days: {} }, store, new Date('2026-12-12T12:00:00Z'));
check('earning does not double', again.gained === 0 && S.balance(store) === expectStars);

const day = '2026-12-12';
const daily = { v: 1, days: { [day]: { cleared: true, stars: 2, consumed: true } } };
gain = S.reconcile(camp, daily, store, new Date('2026-12-12T12:00:00Z'));
const dailyPay = S.GRANT_DAILY_CLEAR + S.GRANT_DAILY_STAR * 2;
check('embers from the daily chamber', gain.gained === dailyPay, String(gain.gained));
check('daily does not pay twice', S.reconcile(camp, daily, store, new Date('2026-12-12T12:00:00Z')).gained === 0);

const streakDays = { v: 1, days: {} };
for (let i = 0; i < 3; i++) {
  const d = D.shiftDate('2026-12-12', -i);
  streakDays.days[d] = { cleared: true, stars: 1 };
}
const streakStore = memory();
gain = S.reconcile({ stars: {} }, streakDays, streakStore, new Date('2026-12-12T15:00:00Z'));
const streakLine = gain.lines.filter((line) => line.reason === 'streak').reduce((sum, line) => sum + line.embers, 0);
check('three-dawn streak pays once', streakLine === 120, JSON.stringify(gain.lines));
check('same streak does not pay again', S.reconcile({ stars: {} }, streakDays, streakStore, new Date('2026-12-12T15:00:00Z')).gained === 0);

const poorStore = memory();
S.reconcile({ stars: { 0: 3 } }, { v: 1, days: {} }, poorStore, new Date('2026-12-12T12:00:00Z'));
const poorBefore = S.balance(poorStore);
const poor = S.buy('ashmail', '2026-12-12', poorStore);
check('insufficient funds', poor.ok === false && poor.reason === 'poor' && poor.short === 400 - poorBefore, JSON.stringify(poor));
check('failed buy keeps the balance', S.balance(poorStore) === poorBefore && poorBefore < 400);
check('failed buy owns nothing', S.loadShop(poorStore).own.length === 0);

const rich = memory();
S.reconcile({ stars: { 0: 3, 1: 3, 2: 3 } }, { v: 1, days: {} }, rich, new Date('2026-12-12T12:00:00Z'));
const price = S.priceOf(S.find('ashmail'), false, rich);
check('common price starts at 400', price === 400);
const bought = S.buy('ashmail', '2026-12-12', rich);
check('buy spends embers and owns the cloth', bought.ok === true && bought.price === 400 && S.balance(rich) === S.loadEmbers(rich).balance && S.owned('ashmail', rich));
check('buy wears it', S.loadShop(rich).eq.knight === 'ashmail');
const nextPrice = S.priceOf(S.find('nightbloom'), false, rich);
check('price rises 12% inside the category', nextPrice === 450, String(nextPrice));
const reloaded = S.loadShop(rich);
check('ownership persists', reloaded.own.indexOf('ashmail') >= 0 && reloaded.eq.knight === 'ashmail' && S.balance(rich) === bought.balance);

const legend = S.shopItems().find((it) => it.r === 'legendary');
let off = null;
for (let i = 0; i < 14 && !off; i++) {
  const date = D.shiftDate('2026-12-01', i);
  const q = S.quote(legend.id, date, rich);
  if (q.blocked) off = date;
}
check('legendary is not sold off the featured dawn', !!off && S.buy(legend.id, off, rich).reason === 'locked', off || '');

const a = S.featured('2026-12-12').map((it) => it.id).join(',');
const b = S.featured('2026-12-12').map((it) => it.id).join(',');
check('featured is stable for a London date', a === b && a.split(',').length === 4, a);
const sets = new Set();
for (let i = 0; i < 8; i++) sets.add(S.featured(D.shiftDate('2026-12-12', i)).map((it) => it.id).join(','));
check('featured changes across London dates', sets.size > 1, String(sets.size));
const summer = S.featuredOn(new Date('2026-06-14T23:30:00Z')).map((it) => it.id).join(',');
check('featured follows the London date, not UTC', summer === S.featured('2026-06-15').map((it) => it.id).join(','));
const feat = S.featured('2026-12-12')[0];
const qFeat = S.quote(feat.id, '2026-12-12', memory());
const qFull = S.priceOf(S.find(feat.id), false, memory());
check('featured discount is 25%', qFeat.daily === true && qFeat.price === Math.round(qFull * 0.75 / 50) * 50, qFeat.price + ' from ' + qFull);

const nov = new Date('2026-11-15T12:00:00Z');
const dec = new Date('2026-12-02T12:00:00Z');
const season = memory();
const xp = S.noteProgress({ chamber: 0, stars: 3 }, season, nov);
check('xp from a cleared chamber', xp.gained === S.XP_STAR * 3 && xp.after === 1, JSON.stringify(xp));
check('same clear does not grant xp twice', S.noteProgress({ chamber: 0, stars: 3 }, season, nov).gained === 0);
check('cannot claim a locked tier', S.claim(2, season, nov).reason === 'locked');
const claimed = S.claim(1, season, nov);
check('claim grants the tier cloth', claimed.ok === true && claimed.item && claimed.item.pass === 1 && S.owned(claimed.item.id, season));
check('claim does not repeat', S.claim(1, season, nov).reason === 'claimed');
const rolled = S.pass(season, dec);
check('season rolls on the London month', rolled.month === '2026-12' && rolled.xp === 0 && rolled.claimed.length === 0 && rolled.banner === true, JSON.stringify(rolled));
check('claimed cloth survives the new season', S.owned(claimed.item.id, season));
const againXp = S.noteProgress({ chamber: 0, stars: 3 }, season, dec);
check('new season xp starts clean', againXp.gained === S.XP_STAR * 3 && againXp.xp === S.XP_STAR * 3);
const dup = S.claim(1, season, dec);
check('already-owned tier pays the published embers', dup.ok === true && dup.duplicate === true && dup.embers === 50, JSON.stringify(dup));
S.dismissBanner(season, dec);
check('banner can be dismissed', S.pass(season, dec).banner === false);

const dailyXp = S.noteProgress({ daily: '2026-12-02', stars: 2, streak: 3 }, season, dec);
check('xp from the daily and a streak', dailyXp.gained === S.XP_DAILY_CLEAR + S.XP_DAILY_STAR * 2 + S.XP_STREAK * 3, String(dailyXp.gained));

const junk = memory();
junk.setItem(S.EMBER_KEY, '{');
junk.setItem(S.SHOP_KEY, 'null');
junk.setItem(S.SEASON_KEY, '[]');
check('corrupt embers do not throw', S.balance(junk) === 0 && S.reconcile({ stars: { 0: 1 } }, { days: {} }, junk).gained === S.GRANT_CLEAR + S.GRANT_STAR);
check('corrupt shop does not throw', S.loadShop(junk).own.length === 0 && S.buy('nope', '2026-12-12', junk).reason === 'missing');
check('corrupt season does not throw', S.pass(junk, dec).xp === 0 && S.pass(junk, dec).tier === 0);

const oldSave = JSON.stringify({
  unlocked: 7, stars: { 0: 3, 1: 2, 2: 1 }, best: { 0: { echoes: 1, frames: 400 } },
  music: false, sfx: true, shake: true, seenHow: true, seenCoach: true, volume: 0.4, muted: true, seen: { 0: 1 }, quality: 1
});
const oldCos = JSON.stringify({ v: 1, knight: 'thorn', trail: 'violet', crest: true, crestUnlocked: true, seen: { thorn: 1 } });
const oldDaily = JSON.stringify({ v: 1, days: { '2026-12-12': { consumed: true, posted: true, cleared: true, stars: 2, score: 22000 } } });
const kept = memory();
kept.setItem('echorun.save.v1', oldSave);
kept.setItem('echorun.cosmetics.v1', oldCos);
kept.setItem('echorun.daily.v1', oldDaily);
const loadedCamp = C.loadCampaign(kept);
const loadedCos = C.loadCosmetics(kept);
const loadedDay = D.loadState(kept);
S.reconcile(loadedCamp, loadedDay, kept, new Date('2026-12-12T12:00:00Z'));
S.noteProgress({ chamber: 0, stars: 3 }, kept, new Date('2026-12-12T12:00:00Z'));
const affordable = S.shopItems('knight').find((it) => it.r === 'common');
if (S.balance(kept) >= S.quote(affordable.id, '2026-12-12', kept).price) S.buy(affordable.id, '2026-12-12', kept);
S.claim(1, kept, new Date('2026-12-12T12:00:00Z'));
check('old campaign save is unchanged', kept.getItem('echorun.save.v1') === oldSave);
check('old cosmetics save is unchanged', kept.getItem('echorun.cosmetics.v1') === oldCos);
check('old daily save is unchanged', kept.getItem('echorun.daily.v1') === oldDaily);
check('old campaign still loads', C.loadCampaign(kept).unlocked === 7 && C.loadCampaign(kept).stars[0] === 3 && C.loadCampaign(kept).music === false && C.campaignStars(C.loadCampaign(kept)) === 6);
check('old cosmetics still load', loadedCos.knight === 'thorn' && C.loadCosmetics(kept).knight === 'thorn' && C.loadCosmetics(kept).trail === 'violet' && C.loadCosmetics(kept).crest === true);
check('old daily still loads', D.loadState(kept).days['2026-12-12'].score === 22000 && D.starSum(D.loadState(kept)) === 2);
const baseLook = C.look(kept);
const worn = S.present(baseLook, kept);
check('shop cloth overlays the star look', worn.knight === affordable.id && baseLook.knight === 'thorn');

check('fourfold flag is absent', kept.getItem(S.FOURFOLD_KEY) == null && S.fourfoldLit(kept) === false);
check('fourfold cannot be worn while dark', S.equip('fourfold', kept).reason === 'locked');
kept.setItem(S.FOURFOLD_KEY, '1');
check('fourfold lights from the flag alone', S.fourfoldLit(kept) === true && S.equip('fourfold', kept).equipped === true);
check('the game does not rewrite the flag', kept.getItem(S.FOURFOLD_KEY) === '1');
const quiet = memory();
S.reconcile({ stars: { 0: 3 } }, { days: {} }, quiet);
S.buy('ashmail', '2026-12-12', quiet);
S.noteProgress({ chamber: 0, stars: 3 }, quiet, dec);
S.claim(1, quiet, dec);
check('ordinary play never writes the fourfold flag', quiet.getItem(S.FOURFOLD_KEY) == null);

const present = S.present({ knight: 'ash', trail: 'pale', crest: true, tint: null, cape: null, trailTint: null }, kept);
check('a lit fourfold crest is only visual', present.crest === true && present.crestStyle === 'four' && present.crestId === 'fourfold');

const box = memory();
box.setItem('echorun.save.v1', oldSave);
box.setItem('echorun.embers.v1', '{"v":1,"balance":10}');
const saveBefore = box.getItem('echorun.save.v1');
const emberBefore = box.getItem('echorun.embers.v1');
check('other messages do not light the crest', S.acceptFourfoldMessage({ type: 'hello', value: true }, box) === false && box.getItem(S.FOURFOLD_KEY) == null);
check('a numeric flag does not light the crest', S.acceptFourfoldMessage({ type: 'arcade-fourfold', value: 1 }, box) === false && box.getItem(S.FOURFOLD_KEY) == null);
check('a string flag does not light the crest', S.acceptFourfoldMessage({ type: 'arcade-fourfold', value: 'true' }, box) === false && box.getItem(S.FOURFOLD_KEY) == null);
check('a true fourfold message sets the flag', S.acceptFourfoldMessage({ type: 'arcade-fourfold', value: true }, box) === true && box.getItem(S.FOURFOLD_KEY) === '1' && S.fourfoldLit(box) === true);
check('a later denial leaves the flag set', S.acceptFourfoldMessage({ type: 'arcade-fourfold', value: false }, box) === false && box.getItem(S.FOURFOLD_KEY) === '1');
check('the message does not touch other saves', box.getItem('echorun.save.v1') === saveBefore && box.getItem('echorun.embers.v1') === emberBefore);
check('the crest can be worn after the message', S.equip('fourfold', box).equipped === true);
const blocked = { getItem() { return null; }, setItem() { throw new Error('blocked'); } };
check('a blocked store does not light the crest', S.acceptFourfoldMessage({ type: 'arcade-fourfold', value: true }, blocked) === false && S.fourfoldLit(blocked) === false);

function frame() {
  const listeners = [];
  const win = {
    parent: null,
    addEventListener(type, fn) { if (type === 'message') listeners.push(fn); },
    removeEventListener(type, fn) {
      if (type !== 'message') return;
      const i = listeners.indexOf(fn);
      if (i >= 0) listeners.splice(i, 1);
    },
    dispatch(ev) { listeners.slice().forEach((fn) => fn(ev)); },
    sent: 0,
    postMessage() { this.sent += 1; }
  };
  const parent = { name: 'parent', sent: 0, postMessage() { this.sent += 1; } };
  const other = { name: 'other' };
  win.parent = parent;
  return { win, parent, other };
}
const live = memory();
const host = frame();
let paints = 0;
const stop = S.installFourfoldListener(host.win, live, () => { paints += 1; });
host.win.dispatch({ source: host.other, data: { type: 'arcade-fourfold', value: true } });
check('a message from another window is ignored', live.getItem(S.FOURFOLD_KEY) == null && paints === 0);
host.win.dispatch({ source: host.parent, data: { type: 'deadspan-arcade:score', score: 10 } });
check('another message type is ignored', live.getItem(S.FOURFOLD_KEY) == null && paints === 0);
host.win.dispatch({ source: host.parent, data: { type: 'arcade-fourfold', value: true } });
check('a parent message lights the crest and refreshes', live.getItem(S.FOURFOLD_KEY) === '1' && paints === 1 && S.fourfoldLit(live) === true && S.equip('fourfold', live).equipped === true);
host.win.dispatch({ source: host.win, data: { type: 'arcade-fourfold', value: true } });
check('a message from this window is accepted and the flag stays set', live.getItem(S.FOURFOLD_KEY) === '1' && paints === 2);
check('the listener sends nothing out', host.win.sent === 0 && host.parent.sent === 0);
stop();
host.win.dispatch({ source: host.parent, data: { type: 'arcade-fourfold', value: true } });
check('removing the listener stops refresh', paints === 2);
const alone = frame();
alone.win.parent = alone.win;
const solo = memory();
let soloPaints = 0;
S.installFourfoldListener(alone.win, solo, () => { soloPaints += 1; });
alone.win.dispatch({ source: alone.other, data: { type: 'arcade-fourfold', value: true } });
check('standalone still ignores an unrelated window', solo.getItem(S.FOURFOLD_KEY) == null && soloPaints === 0 && S.equip('fourfold', solo).reason === 'locked');
const noop = S.installFourfoldListener({}, memory(), () => { paints += 1; });
check('a window without events is left alone', typeof noop === 'function' && paints === 2);
noop();

if (failed) { console.error(failed + ' failed'); process.exit(1); }
console.log('all passed');
