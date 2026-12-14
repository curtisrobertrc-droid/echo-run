#!/usr/bin/env python3
"""Build the portal zips. The repository root stays the GitHub Pages build: no ad SDK.

- release/echorun-itch.zip — itch.io / Telegram / web, index.html at the archive root, no ads
- release/echorun-y8.zip — same files, plus Y8's SDK and window.PORTAL = 'y8'

Paste the Y8 app id and game id into the injected snippet (window.Y8_APP_ID / window.Y8_GAME_ID)
before expecting ads. Until those are set, the Y8 build loads the SDK and does not call showAd.
"""
import re
import shutil
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RELEASE = ROOT / 'release'
ITCH = RELEASE / 'itch'
Y8 = RELEASE / 'y8'
ITCH_ZIP = RELEASE / 'echorun-itch.zip'
Y8_ZIP = RELEASE / 'echorun-y8.zip'
SDK = 'https://cdn.y8.com/minimal-sdk/2-0/y8.min.js'
SKIP_DIRS = {'release', 'tools', 'assets', '.git', 'node_modules'}
SKIP_FILES = {'.git', '.gitignore'}


def copy_game(dest: Path) -> None:
    if dest.exists():
        shutil.rmtree(dest)
    dest.mkdir(parents=True)
    for path in ROOT.iterdir():
        if path.name in SKIP_DIRS or path.name in SKIP_FILES or path.name.startswith('.'):
            if path.name != '.nojekyll':
                continue
        if path.is_dir():
            continue
        shutil.copy2(path, dest / path.name)
    nojekyll = ROOT / '.nojekyll'
    if nojekyll.exists():
        shutil.copy2(nojekyll, dest / '.nojekyll')


def inject_sdk() -> None:
    html_path = Y8 / 'index.html'
    html = html_path.read_text()
    if 'y8.min.js' in html or "window.PORTAL" in html:
        raise SystemExit('refusing to inject: source index.html already mentions Y8')
    snippet = (
        '<head>\n'
        "<script>window.PORTAL='y8';window.Y8_APP_ID='';window.Y8_GAME_ID='';</script>\n"
        f'<script src="{SDK}" async></script>\n'
    )
    if '<head>' not in html:
        raise SystemExit('index.html has no <head>')
    html = html.replace('<head>', snippet, 1)
    html_path.write_text(html)
    if html.count('y8.min.js') != 1 or html.count("window.PORTAL='y8'") != 1:
        raise SystemExit('SDK snippet did not land once')


def local_refs(html: str) -> list:
    found = []
    for raw in re.findall(r'''(?:src|href)=["']([^"']+)["']''', html):
        found.append(raw)
    for raw in re.findall(r'''url\(\s*['"]?([^'")]+)['"]?\s*\)''', html):
        found.append(raw)
    return found


def assert_present(names: list, html: str, label: str) -> None:
    missing = []
    for raw in local_refs(html):
        path = raw.split('?', 1)[0].split('#', 1)[0]
        if not path or path.startswith(('http://', 'https://', '//', 'data:', 'mailto:')):
            continue
        if path not in names:
            missing.append(path)
    if missing:
        raise SystemExit(f'{label} is missing {", ".join(missing)}')


def make_zip(src: Path, dest: Path) -> tuple:
    if dest.exists():
        dest.unlink()
    with zipfile.ZipFile(dest, 'w', compression=zipfile.ZIP_DEFLATED) as zf:
        for path in sorted(src.rglob('*')):
            if path.is_file():
                zf.write(path, path.relative_to(src).as_posix())
    with zipfile.ZipFile(dest) as zf:
        names = zf.namelist()
        if 'index.html' not in names:
            raise SystemExit(f'{dest.name} is missing index.html at the root')
        if any(n.startswith(('release/', 'tools/', 'y8/', 'itch/')) or n.startswith('/') for n in names):
            raise SystemExit(f'{dest.name} paths are not rooted at index.html')
        html = zf.read('index.html').decode('utf-8')
    return names, html


if __name__ == '__main__':
    RELEASE.mkdir(exist_ok=True)
    copy_game(ITCH)
    itch_names, itch_html = make_zip(ITCH, ITCH_ZIP)
    assert_present(itch_names, itch_html, 'itch zip')
    if 'y8.min.js' in itch_html or 'window.PORTAL' in itch_html:
        raise SystemExit('itch zip picked up a Y8 reference')
    if 'sad.adsgram' in itch_html or 'googletag' in itch_html or 'google-analytics' in itch_html:
        raise SystemExit('itch zip picked up a tracker or a third-party ad')
    print(f'wrote {ITCH_ZIP} ({ITCH_ZIP.stat().st_size} bytes, {len(itch_names)} files)')

    copy_game(Y8)
    inject_sdk()
    y8_names, y8_html = make_zip(Y8, Y8_ZIP)
    if y8_html.count('y8.min.js') != 1 or y8_html.count("window.PORTAL='y8'") != 1:
        raise SystemExit('Y8 zip is missing the SDK snippet')
    assert_present(y8_names, y8_html, 'Y8 zip')
    print(f'wrote {Y8_ZIP} ({Y8_ZIP.stat().st_size} bytes, {len(y8_names)} files)')
