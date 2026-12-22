#!/usr/bin/env python3
"""パレットスワップ: 元ファイル + swaps.json の色の対応表 -> assets/swap/<id>/ と index.json。
使い方: python3 dousetsu/tools/swap/swap.py   (リポジトリのどこからでも可)
絵は描かない。画素の色を表どおりに置きかえるだけ(アルファはそのまま)。"""
import json, os, sys
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.normpath(os.path.join(HERE, '..', '..', 'assets'))
NA = os.path.join(ASSETS, 'na'); OUT = os.path.join(ASSETS, 'swap')
cfg = json.load(open(os.path.join(HERE, 'swaps.json'), encoding='utf-8'))
hx = lambda p: '%02x%02x%02x' % p[:3]
pal = {hx(p) for p in Image.open(os.path.join(HERE, cfg['palette'])).convert('RGBA').getdata() if p[3]}
pal |= set(cfg['extraAllowed'])
index = {}; bad = 0
for e in cfg['enemies']:
    for k, v in e['map'].items():
        if v not in pal: print('ERROR 対応先がパレット外', e['id'], v); bad += 1
    mp = {k: tuple(int(v[i:i+2], 16) for i in (0, 2, 4)) for k, v in e['map'].items()}
    od = os.path.join(OUT, e['id']); os.makedirs(od, exist_ok=True)
    for f in e['files']:
        im = Image.open(os.path.join(NA, e.get('root', 'Actor'), e['from'], f)).convert('RGBA'); px = im.load()
        for y in range(im.height):
            for x in range(im.width):
                p = px[x, y]
                if p[3] and hx(p) in mp: px[x, y] = mp[hx(p)] + (p[3],)
        im.save(os.path.join(od, f))
        left = {hx(p) for p in im.getdata() if p[3]} - pal
        if left: print('note: パレット外の色が元から残る', e['id'], f, sorted(left))
    index[e['id']] = {'name': e['name'], 'from': 'assets/na/%s/%s' % (e.get('root', 'Actor'), e['from']),
                      'files': {f: 'assets/swap/%s/%s' % (e['id'], f) for f in e['files']}}
# 地形のタイル(敵ではないので index.json には入れない。SHEETS が道すじを直に持つ)
for e in cfg.get('tiles', []):
    for v in e['map'].values():
        if v not in pal: print('ERROR 対応先がパレット外', e['id'], v); bad += 1
    mp = {k: tuple(int(v[i:i+2], 16) for i in (0, 2, 4)) for k, v in e['map'].items()}
    od = os.path.join(OUT, e['id']); os.makedirs(od, exist_ok=True)
    for f in e['files']:
        im = Image.open(os.path.join(ASSETS, 'na', e['from'], f)).convert('RGBA'); px = im.load(); hit = set()
        for y in range(im.height):
            for x in range(im.width):
                p = px[x, y]
                if p[3] and hx(p) in mp: hit.add(hx(p)); px[x, y] = mp[hx(p)] + (p[3],)
        if hit != set(mp): print('ERROR 元の色が見つからない', e['id'], sorted(set(mp) - hit)); bad += 1
        im.save(os.path.join(od, f))
json.dump(index, open(os.path.join(OUT, 'index.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
sys.exit(1 if bad else 0)
