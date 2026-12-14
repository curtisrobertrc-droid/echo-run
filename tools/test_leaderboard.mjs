import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const B = require('../leaderboard.js');

let failed = 0;
function check(name, cond) {
  if (!cond) { failed++; console.error('FAIL', name); }
  else console.log('ok', name);
}

const lists = B.listsFromPayload({ adjectives: ['Brave', 'Swift'], nouns: ['Finch', 'Fox'] });
check('lists pair', lists[0].includes('Brave') && lists[1].includes('Fox'));
check('rejects free string', B.listsFromPayload({ name: 'typed name' }).length === 0);
check('rejects one list', B.listsFromPayload({ adjectives: ['Brave'] }).length === 0);
check('drops junk words', !B.listsFromPayload({ adjectives: ['<script>'], nouns: ['Fox'] }).length);
check('nickname from lists', B.nicknameFromLists(lists, '', () => 0).nickname === 'Brave Finch');
check('rejects free text', !B.isListedNickname('Cool Kid', lists) && !B.isListedNickname('Brave', lists));
const again = B.nicknameFromLists(lists, 'Brave Finch', () => 0.99);
check('reroll changes name', again.nickname !== 'Brave Finch' && B.isListedNickname(again.nickname, lists));
check('fallback has no free text', B.isListedNickname('Brave Finch', B.fallbackLists()) && !B.isListedNickname('My Name', B.fallbackLists()));

check('platform itch', B.platformFrom({ host: 'html-classic.itch.zone' }) === 'itch');
check('platform y8', B.platformFrom({ portal: 'y8', host: 'cdn.example.com' }) === 'y8');
check('platform telegram', B.platformFrom({ host: 'curtisrobertrc-droid.github.io', inTelegram: true }) === 'telegram');
check('platform web', B.platformFrom({ host: 'curtisrobertrc-droid.github.io' }) === 'web');
check('platform arcade', B.platformFrom({ host: 'github.io', search: '?arcade=1' }) === 'arcade');
check('arcade frame', B.arcadeFrame({ inFrame: true, ancestors: ['https://deadspan-arcade.curtis-robert-rc.workers.dev'] }));
check('no arcade post when top level', !B.arcadeFrame({ inFrame: false, search: '?arcade=1' }));

const body = B.buildScoreBody({ nickname: 'Brave Finch', avatar: '🦊', score: 12.9, platform: 'web', runMs: 1500.2 });
check('body shape', body.game === 'echorun' && body.score === 12 && body.runMs === 1500 && body.avatar === '🦊' && !('initData' in body) && !('period' in body) && !('date' in body));
const dayBody = B.buildScoreBody({ nickname: 'Brave Finch', avatar: '🦊', score: 34000, platform: 'web', runMs: 8000, period: 'day', date: '2026-12-12' });
check('day body', dayBody.game === 'echorun' && dayBody.period === 'day' && dayBody.date === '2026-12-12' && dayBody.score === 34000);
const badDay = B.buildScoreBody({ nickname: 'Brave Finch', avatar: '🦊', score: 10, platform: 'web', runMs: 10, period: 'day', date: 'tomorrow' });
check('rejects free-text date', !('period' in badDay) && !('date' in badDay));
const bare = B.buildScoreBody({ nickname: 'Brave Finch', avatar: '<img>', score: -4, platform: 'web', runMs: -10 });
check('drops unsafe avatar', bare.avatar === undefined && bare.score === 0 && bare.runMs === 0);

const board = B.normalizeBoard({ weekKey: '2026-W50', entries: [{ nickname: 'A', score: 10, platform: 'itch' }, { nickname: 'B', score: 50 }] });
check('sorts board', board.entries[0].nickname === 'B' && board.weekKey === '2026-W50');
check('bad payload empty', B.normalizeBoard(null).entries.length === 0);

const mem = { m: {}, getItem(k) { return Object.prototype.hasOwnProperty.call(this.m, k) ? this.m[k] : null; }, setItem(k, v) { this.m[k] = String(v); } };
B.writeNick(mem, { nickname: 'Brave Finch', avatar: '🦊' });
check('nick roundtrip', B.readNick(mem).nickname === 'Brave Finch' && B.readNick(mem).avatar === '🦊');

const calls = [];
globalThis.fetch = function (url, init) {
  calls.push({ url: String(url), method: (init && init.method) || 'GET', body: init && init.body });
  return Promise.resolve({
    ok: true, status: 200,
    json: function () { return Promise.resolve({ entries: [{ nickname: 'Swift Finch', score: 20 }] }); }
  });
};
const client = B.createBoard('https://ledger.test');
Promise.resolve()
  .then(function () { return client.scores('day', '2026-12-12'); })
  .then(function (got) {
    check('day read url', calls[0] && calls[0].url.indexOf('game=echorun') >= 0 && calls[0].url.indexOf('period=day') >= 0 && calls[0].url.indexOf('date=2026-12-12') >= 0);
    check('day read entries', got.ok && got.entries[0].nickname === 'Swift Finch');
    calls.length = 0;
    return client.scores('day', 'not-a-date');
  })
  .then(function (bad) {
    check('bad date skips fetch', bad.ok === false && calls.length === 0);
    return client.scores('week');
  })
  .then(function () {
    check('week url unchanged', calls.some(function (c) { return c.url.indexOf('period=week') >= 0 && c.url.indexOf('date=') < 0; }));
    calls.length = 0;
    return client.submit({ nickname: 'Brave Finch', avatar: '🦊', score: 34000, platform: 'web', runMs: 8000, period: 'day', date: '2026-12-12' });
  })
  .then(function (posted) {
    var sent = calls[0] && JSON.parse(calls[0].body);
    check('day post', posted.ok && calls[0].method === 'POST' && sent.period === 'day' && sent.date === '2026-12-12' && sent.game === 'echorun');
    return client.submit({ nickname: 'Brave Finch', avatar: '🦊', score: 10, platform: 'web', runMs: 10, period: 'day', date: 'nope' });
  })
  .then(function (refused) {
    check('day post refuses bad date', refused.local && calls.length === 1);
    if (failed) { console.error(failed + ' failed'); process.exit(1); }
    console.log('all passed');
  })
  .catch(function (err) { console.error(err); process.exit(1); });
