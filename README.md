# Echo Run

A cursed knight climbs a ruined citadel. Wherever you fall, an **Echo** of you turns to stone on that exact spot. Stand on it, weigh a pressure plate with it, or hide behind it. Sacrifice on the ground to kneel, or in mid-air to leave a stone Echo hanging as a platform.

Echo Run is a free game from **Deadspan Arcade**, made beside [Deadspan](https://curtisrobertrc-droid.github.io/deadspan/) and [Deadspan: Outpost](https://curtisrobertrc-droid.github.io/deadspan-outpost/).

- 16 chambers across 4 wings, including the Pale Saint and the Drowned Bell.
- Keyboard (arrows or WASD, Space to jump, X to sacrifice, R to retry, M to mute, Esc to pause) or the on-screen pads.
- Plays in landscape and in portrait. Phones are not asked to turn sideways.
- Stars and settings stay in the browser. Nothing is loaded from a CDN in this build except the Telegram WebApp script, which the page still runs without.

Licences for the art, music, sound and fonts are in [CREDITS.md](CREDITS.md). [Privacy](privacy.html).

## Play

Open `index.html`, or from this folder:

```bash
python3 -m http.server 8000
```

This root is the **GitHub Pages** build. It has no ads and no trackers.

## Release zips

```bash
python3 tools/build_release.py
```

Both archives have `index.html` at the root. `daily.js` and `cosmetics.js` live beside it, so this command is the only build step for the itch zip and the Y8 zip.

| Zip | Who it is for | Ads |
| --- | --- | --- |
| `release/echorun-itch.zip` | itch.io, and the same files as GitHub Pages / Telegram | none |
| `release/echorun-y8.zip` | Y8 only | Y8's own SDK |

The Y8 zip sets `window.PORTAL = 'y8'` and loads `https://cdn.y8.com/minimal-sdk/2-0/y8.min.js`. Rewarded breaks (a hint, an extra Echo slot) and an interstitial on a cleared chamber call `y8.sdk().showAd` with `beforeAd` / `afterAd`, which pause and mute the game. Those calls wait until `window.Y8_APP_ID` and `window.Y8_GAME_ID` are filled in from the Y8 developer portal. Until then the SDK is loaded and `showAd` is not called.

`tools/test_chambers.mjs` checks that the four Moonwell chambers can be cleared. `tools/test_leaderboard.mjs` checks the ledger client. `tools/daily-check.mjs` checks the daily chamber. `tools/shop-check.mjs` checks Embers, the Style shop, the season pass, and that old saves still load.

```bash
node tools/daily-check.mjs
```

## Daily chamber

The main menu has **Daily #N**. Daily #1 is 2026-01-01, counted on the Europe/London calendar, so 2026-12-12 is Daily #346. The layout is chosen with a seeded PRNG and only kept if the solver clears it without a death. The first visit of a London day is the scored run. Leaving it, or clearing it, spends that attempt. Later visits are labelled **Practice** and are not posted.

A scored clear posts to the shared ledger with `game: 'echorun'`, `period: 'day'` and `date: 'YYYY-MM-DD'`. The results screen reads `GET /api/scores?game=echorun&period=day&date=YYYY-MM-DD`. The service already accepts that shape for Outpost. It still has to allow the game id `echorun`, as noted below.

Stars from a daily clear (one for finishing, one for beating the time, one for taking no hit) add to the stars already stored for the sixteen chambers. That total unlocks cloak tints, echo-trail colours, and a three-day streak crest in the **Wardrobe**. They are visual only. Nothing is sold.

Daily progress is `echorun.daily.v1`. Cosmetics are `echorun.cosmetics.v1`. The campaign save key is unchanged.

## Embers, Style shop, Season pass

Embers are this game's currency. They are earned by clearing chambers, by stars, by the daily chamber, and by streak milestones. They are not for sale, and nothing in the shop changes the climb.

The **Style shop** sells a fixed catalogue of cloaks, wakes, crests, and title frames. Prices are shown before you buy. One featured row, the same for every knight, is chosen from the London date and discounted 25%. Legendaries are only on that row. There is no random draw.

The **Season pass** is a free 24-tier track for the London month. XP comes from clears, stars, the daily chamber, and streaks. Every tier is free. Rewards are cosmetic. When the month changes, the track starts again and a banner says so. Cloth you already claimed stays in the Wardrobe.

Owned shop and season cloth is worn from the Wardrobe, beside the star-earned set. Citadel Ash, Thorn Cloak, Wellwater, Ember Cloak, Pale Wake, Violet Wake, Gilded Wake, and the Streak Crest are unchanged.

A **Fourfold Vigil** slot sits in the Wardrobe. It stays locked until `echorun.fourfold.v1` is `"1"`. Ordinary play never writes that key. When the game is inside a Deadspan Arcade frame, the parent may post `{ type: 'arcade-fourfold', value: true }`. That sets the flag. If the Wardrobe is open, the crest row refreshes. If the Style shop is open, its preview refreshes. The game does not answer the message. Played on its own (itch, Y8, GitHub Pages), with no parent, the crest stays locked unless the flag was set earlier. Once set, it stays set.

New keys, all versioned: `echorun.embers.v1`, `echorun.shop.v1`, `echorun.season.v1`. A broken or missing value falls back to an empty purse, an empty wardrobe rack, or a fresh season. The older three saves are not rewritten.

```bash
node tools/shop-check.mjs
```

## Shared ledger

Scores go to `https://deadspan-arcade.curtis-robert-rc.workers.dev`.

- `GET /api/nickname-words`
- `GET /api/scores?game=echorun&period=week|all&limit=20`
- `POST /api/scores` with `{game:'echorun', nickname, avatar, score, platform, runMs}` for a chamber, or the same body plus `period:'day'` and `date:'YYYY-MM-DD'` for the daily
- `GET /api/scores?game=echorun&period=day&date=YYYY-MM-DD` for that day's board

Nicknames are two words from that list (or the built-in copy of it). There is no text field and no chat. The platform is `web`, `itch`, `telegram`, `y8`, or `arcade`. Inside a Deadspan Arcade frame the game also posts `{type:'deadspan-arcade:score', score}` to the parent.

If the ledger rejects the game id, or cannot be reached, the chamber still ends and the best score stays on the device. **The server allow-list currently accepts only `deadspan` and `outpost`, so it needs `echorun` added.** The same service also needs `Access-Control-Allow-Origin` for this game's origins on those three routes, including the JSON preflight.

## Telegram

The Pages build calls `Telegram.WebApp.ready()` and `expand()`, reads safe-area and content safe-area insets, and uses the BackButton to leave a ledger, a pause menu, a result, a chamber, or the chamber list. It does not load the Y8 SDK.

## Store copy

Short and long descriptions, and the portal images, are in [STORE.md](STORE.md) and `assets/store/`.
