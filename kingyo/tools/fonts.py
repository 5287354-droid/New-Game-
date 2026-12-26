#!/usr/bin/env python3
# 画面に出る字だけに絞った woff2 を作り直す。要: pip install fonttools brotli
#   python3 tools/fonts.py <@fontsource のある node_modules/@fontsource の場所>
#   (npm i @fontsource/yuji-boku @fontsource/kaisei-opti)
import os, sys, glob, shutil, subprocess

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = sys.argv[1] if len(sys.argv) > 1 else os.path.join(root, 'node_modules/@fontsource')
out = os.path.join(root, 'assets/fonts')
os.makedirs(out, exist_ok=True)

chars = set(chr(c) for c in range(0x20, 0x7f))
chars |= set(chr(c) for c in range(0x3041, 0x3097)) | set(chr(c) for c in range(0x30a1, 0x30fd))
chars |= set('、。・「」『』()!?…ー〜×%:+→−　')
for pat in ['index.html', 'manifest.webmanifest', 'css/*.css', 'js/**/*.js']:
    for f in glob.glob(os.path.join(root, pat), recursive=True):
        chars |= set(c for c in open(f, encoding='utf-8').read() if ord(c) > 0x7f)
text = os.path.join(out, 'chars.txt')
open(text, 'w', encoding='utf-8').write(''.join(sorted(chars)))

for fam, pkg in [('yuji', 'yuji-boku'), ('kaisei', 'kaisei-opti')]:
    for sub, name in [('japanese', 'jp'), ('latin', 'latin')]:
        inp = os.path.join(src, pkg, 'files', f'{pkg}-{sub}-400-normal.woff2')
        dst = os.path.join(out, f'{fam}-{name}.woff2')
        subprocess.check_call([sys.executable, '-m', 'fontTools.subset', inp, f'--text-file={text}', '--flavor=woff2', f'--output-file={dst}', '--layout-features=*'])
        print(dst, os.path.getsize(dst))
    shutil.copy(os.path.join(src, pkg, 'LICENSE'), os.path.join(out, f'LICENSE-{pkg}.txt'))

# 数字は読みやすい Kaisei Opti の太字(Yuji の 1 は 7 に見える)
dst = os.path.join(out, 'num.woff2')
subprocess.check_call([sys.executable, '-m', 'fontTools.subset', os.path.join(src, 'kaisei-opti/files/kaisei-opti-latin-700-normal.woff2'),
                       '--text=0123456789+-.:×%cm', '--flavor=woff2', f'--output-file={dst}'])
print(dst, os.path.getsize(dst))
