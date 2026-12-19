#!/usr/bin/env python3
"""Build docs/spoon-cast-jump.zip (what the download site hands out) and docs/version.json.

Run from anywhere:  python3 scripts/build_zip.py
The zip holds one folder, spoon-cast-jump/, with only the files Chrome needs.
"""
import json, pathlib, zipfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
INCLUDE = ['manifest.json', 'options.html', 'welcome.html', 'LICENSE', 'README.md', 'icons', '_locales', 'src']

def files():
    for name in INCLUDE:
        p = ROOT / name
        if p.is_dir():
            yield from sorted(x for x in p.rglob('*') if x.is_file() and x.name != '.DS_Store')
        elif p.is_file():
            yield p

def main():
    version = json.loads((ROOT / 'manifest.json').read_text())['version']
    out = ROOT / 'docs' / 'spoon-cast-jump.zip'
    with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
        for f in files():
            z.write(f, 'spoon-cast-jump/' + f.relative_to(ROOT).as_posix())
    (ROOT / 'docs' / 'version.json').write_text(json.dumps({'version': version, 'size': out.stat().st_size}) + '\n')
    print(f'{out.relative_to(ROOT)}  v{version}  {out.stat().st_size // 1024} KB')

if __name__ == '__main__':
    main()
