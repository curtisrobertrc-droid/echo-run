import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const C = require('../challenge.js');
const B = require('../leaderboard.js');
const D = require('../daily.js');

let failed = 0;
function check(name, cond, extra) {
  if (!cond) { failed++; console.error('FAIL', name, extra === undefined ? '' : extra); }
  else console.log('ok', name);
}

const lists = B.fallbackLists();
const marks = B.AVATARS;
const today = '2026-12-14';

check('clamp low', C.clampScore(-4) === 0 && C.clampScore('nope') === 0 && C.clampScore(12.9) === 12);
check('clamp high', C.clampScore(9999999999) === 999999999);
check('format', C.formatScore(12345) === '12,345' && C.formatScore(-2) === '0');

check('listed name', C.isListNickname('Brave Finch', lists, marks));
check('listed with mark', C.isListNickname('🦊 Brave Finch', lists, marks));
check('pair shape', C.isListNickname('Brave Finch', { adjectives: lists[0], nouns: lists[1] }));
check('rejects free text', !C.isListNickname('Cool Kid', lists, marks));
check('rejects unknown mark', !C.isListNickname('💀 Brave Finch', lists, marks));
check('rejects three words', !C.isListNickname('Brave Little Finch', lists, marks));
check('someone for junk', C.safeName('<img src=x>', lists, marks) === 'Someone');
check('banner uses the list', C.bannerText(34000, '🦊 Brave Finch', lists, marks) === "🦊 Brave Finch scored 34,000 on today's Echo Run, beat it.");
check('banner hides free text', C.bannerText(10, 'Haxxor Kid', lists, marks) === "Someone scored 10 on today's Echo Run, beat it." && C.bannerText(10, '<script>', lists, marks).indexOf('<') < 0);

const good = C.readLaunch('?date=2026-12-12&score=22000&nick=' + encodeURIComponent('🦊 Brave Finch'), today, lists, marks);
check('reads a past day', good && good.date === '2026-12-12' && good.score === 22000 && good.name === '🦊 Brave Finch');
check('future date is today', C.readLaunch('?date=2099-01-01&score=10&nick=Brave+Finch', today, lists, marks).date === today);
check('invalid date is today', C.readLaunch('?date=2026-13-40&score=10&nick=Brave+Finch', today, lists, marks).date === today);
check('nonsense date is today', C.readLaunch('?date=tomorrow&score=8&nick=Nope', today, lists, marks).date === today);
check('no score is not a challenge', C.readLaunch('?date=2026-12-14&nick=Brave+Finch', today, lists, marks) === null);
check('junk nick is Someone', C.readLaunch('?score=15&nick=' + encodeURIComponent('💀 <b>hi</b>'), today, lists, marks).name === 'Someone');

const web = C.buildLink({
  protocol: 'https:', origin: 'https://play.example', pathname: '/echo/',
  date: '2026-12-14', today: today, score: 34000.8, nick: '🦊 Brave Finch', lists: lists, avatars: marks
});
const webUrl = new URL(web);
check('https origin and path', webUrl.origin === 'https://play.example' && webUrl.pathname === '/echo/');
check('only three params', [...webUrl.searchParams.keys()].join(',') === 'date,score,nick');
check('clamped score in the link', webUrl.searchParams.get('score') === '34000');
check('no tracker params', !web.includes('utm') && !web.includes('netlify.app'));
check('nick round trip', C.readLaunch(webUrl.search, today, lists, marks).name === '🦊 Brave Finch');

const junkLink = C.buildLink({
  protocol: 'https:', origin: 'https://play.example', pathname: '/',
  date: today, today: today, score: 10, nick: '<script>alert(1)</script>', lists: lists, avatars: marks
});
check('junk nick stays out of the link', junkLink.indexOf('script') < 0 && junkLink.indexOf('<') < 0 && junkLink.indexOf('nick=') < 0);

check('file origin falls back', C.shareBase({ protocol: 'file:', origin: 'null', pathname: '/tmp/index.html' }) === C.FALLBACK_ORIGIN);
check('netlify origin falls back', C.buildLink({
  protocol: 'https:', origin: 'https://echo-run.netlify.app', pathname: '/',
  date: today, today: today, score: 10, nick: 'Brave Finch', lists: lists, avatars: marks
}).startsWith(C.FALLBACK_ORIGIN + '?') && C.buildLink({
  protocol: 'https:', origin: 'https://echo-run.netlify.app', pathname: '/',
  date: today, today: today, score: 10, nick: 'Brave Finch', lists: lists, avatars: marks
}).indexOf('netlify.app') < 0);
check('y8 is copy only', C.shareOutbound('y8') === false && C.shareOutbound('') === true && C.shareOutbound('itch') === true);

let shared = 0;
let copied = '';
const y8 = await C.shareChallenge({
  protocol: 'https:', origin: 'https://www.y8.com', pathname: '/games/echo',
  date: today, today: today, score: 22000, nick: 'Brave Finch', lists: lists, avatars: marks,
  portal: 'y8',
  navigator: {
    share: function () { shared++; return Promise.resolve(); },
    clipboard: { writeText: function (s) { copied = s; return Promise.resolve(); } }
  }
});
check('y8 never calls share', shared === 0 && y8.method === 'copy' && y8.ok && copied.indexOf('https://www.y8.com/games/echo?') === 0);

copied = '';
const webShare = await C.shareChallenge({
  protocol: 'http:', origin: 'http://127.0.0.1:8766', pathname: '/',
  date: today, today: today, score: 18000, nick: 'Brave Finch', lists: lists, avatars: marks,
  portal: '',
  navigator: {
    share: function (data) {
      shared++;
      if (data.url.indexOf('utm') >= 0 || data.text.indexOf('<') >= 0) throw new Error('bad');
      return Promise.resolve();
    },
    clipboard: { writeText: function () { copied = 'no'; return Promise.resolve(); } }
  }
});
check('web uses the share sheet', shared === 1 && webShare.method === 'share' && webShare.ok && copied === '');

const aborted = await C.shareChallenge({
  protocol: 'https:', origin: 'https://play.example', pathname: '/',
  date: today, today: today, score: 10, nick: 'Brave Finch', lists: lists, avatars: marks,
  navigator: {
    share: function () { return Promise.reject(Object.assign(new Error('cancel'), { name: 'AbortError' })); },
    clipboard: { writeText: function () { copied = 'copied'; return Promise.resolve(); } }
  }
});
check('cancel does not copy', aborted.aborted === true && copied !== 'copied');

copied = '';
const fell = await C.shareChallenge({
  protocol: 'https:', origin: 'https://play.example', pathname: '/index.html',
  date: today, today: today, score: 10, nick: 'Brave Finch', lists: lists, avatars: marks,
  navigator: {
    share: function () { return Promise.reject(new Error('unavailable')); },
    clipboard: { writeText: function (s) { copied = s; return Promise.resolve(); } }
  }
});
check('share failure copies the link', fell.method === 'copy' && fell.ok && copied.indexOf('score=10') > 0);

const date = '2026-12-14';
const fromLink = C.readLaunch('?date=' + date + '&score=34000&nick=Brave+Finch', date, lists, marks);
const seeded = D.chamberForDate(fromLink.date);
const normal = D.chamberForDate(date);
check('challenge date matches that daily', fromLink.date === date && seeded.date === normal.date);
check('challenge seed matches the daily seed', D.structure(seeded) === D.structure(normal) && D.hashSeed('echorun-daily-v2|' + fromLink.date + '|0') === D.hashSeed('echorun-daily-v2|' + date + '|0'));

if (failed) {
  console.error(failed + ' failed');
  process.exit(1);
}
console.log('challenge checks passed');
