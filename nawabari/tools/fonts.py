# 画面で使う文字だけを抜き出して fonts/*.woff2 を作る。 python3 tools/fonts.py <DelaGothicOne.ttf> <ZenMaruGothic-Bold.ttf>
import sys, glob, os
from fontTools import subset
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
t = ''.join(open(f, encoding='utf8').read() for f in [root + '/index.html', root + '/js/ui.js', root + '/js/cats.js'])
t = ''.join(sorted(set(t) | set(map(chr, range(32, 127)))))
for src, out in zip(sys.argv[1:], ['dela', 'maru']):
    subset.main([src, '--text=' + t, '--flavor=woff2', '--layout-features=*', f'--output-file={root}/fonts/{out}.woff2'])
