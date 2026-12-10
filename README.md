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

Both archives have `index.html` at the root.

| Zip | Who it is for | Ads |
| --- | --- | --- |
| `release/echorun-itch.zip` | itch.io, and the same files as GitHub Pages / Telegram | none |
| `release/echorun-y8.zip` | Y8 only | Y8's own SDK |

The Y8 zip sets `window.PORTAL = 'y8'` and loads `https://cdn.y8.com/minimal-sdk/2-0/y8.min.js`. Rewarded breaks (a hint, an extra Echo slot) and an interstitial on a cleared chamber call `y8.sdk().showAd` with `beforeAd` / `afterAd`, which pause and mute the game. Those calls wait until `window.Y8_APP_ID` and `window.Y8_GAME_ID` are filled in from the Y8 developer portal. Until then the SDK is loaded and `showAd` is not called.

`tools/test_chambers.mjs` checks that the four Moonwell chambers can be cleared. `tools/test_leaderboard.mjs` checks the ledger client.

## Shared ledger

Scores go to `https://deadspan-arcade.netlify.app`.

- `GET /api/nickname-words`
- `GET /api/scores?game=echorun&period=week|all&limit=20`
- `POST /api/scores` with `{game:'echorun', nickname, avatar, score, platform, runMs}`

Nicknames are two words from that list (or the built-in copy of it). There is no text field and no chat. The platform is `web`, `itch`, `telegram`, `y8`, or `arcade`. Inside a Deadspan Arcade frame the game also posts `{type:'deadspan-arcade:score', score}` to the parent.

If the ledger rejects the game id, or cannot be reached, the chamber still ends and the best score stays on the device. **The server allow-list currently accepts only `deadspan` and `outpost`, so it needs `echorun` added.** The same service also needs `Access-Control-Allow-Origin` for this game's origins on those three routes, including the JSON preflight.

## Telegram

The Pages build calls `Telegram.WebApp.ready()` and `expand()`, reads safe-area and content safe-area insets, and uses the BackButton to leave a ledger, a pause menu, a result, a chamber, or the chamber list. It does not load the Y8 SDK.

## Store copy

Short and long descriptions, and the portal images, are in [STORE.md](STORE.md) and `assets/store/`.
