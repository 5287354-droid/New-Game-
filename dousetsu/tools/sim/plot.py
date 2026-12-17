# 使い方: python3 plot.py <summary.json> <outprefix>   (matplotlib 必要)
import json, sys
import matplotlib; matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib import font_manager as fm
fm.fontManager.addfont('/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf'); plt.rcParams['font.family'] = 'IPAGothic'
S = json.load(open(sys.argv[1])); pre = sys.argv[2]
names = {'good': 'うまい', 'normal': 'ふつう', 'turtle': '亀(守り)', 'lazy': 'お題無視', 'noodai': 'お題なし'}
col = {'good': '#2a9d8f', 'normal': '#1f77b4', 'turtle': '#8e6bbf', 'lazy': '#999', 'noodai': '#e76f51'}
fig, ax = plt.subplots(1, 2, figsize=(12, 4.5))
for i, t in enumerate(['1回目(村+森の入口)', '2回目(ボス配信)']):
    for k in names:
        g = S['_graphs'][k][i]; x = [j * 10 / 60 for j in range(len(g['mid']))]
        ax[i].plot(x, g['mid'], color=col[k], label=names[k]); ax[i].fill_between(x, g['lo'], g['hi'], color=col[k], alpha=.08)
    ax[i].axhline(100, color='r', ls='--', lw=.8); ax[i].set_title('同接の推移 中央値と10-90%帯 ' + t); ax[i].set_xlabel('配信時計(分)'); ax[i].set_ylabel('同接')
ax[0].legend(); plt.tight_layout(); plt.savefig(pre + '_graph.png', dpi=110); plt.close()
fig, ax = plt.subplots(1, 3, figsize=(14, 4))
ks = list(names); x = range(len(ks))
ax[0].bar(x, [S[k]['s1']['reach100'] * 100 for k in ks], .4, label='1回目で100到達', color='#1f77b4'); ax[0].bar([i + .4 for i in x], [S[k]['reach100by2'] * 100 for k in ks], .4, label='2回目までに', color='#2a9d8f')
ax[0].axhline(50, color='r', ls=':'); ax[0].axhline(85, color='r', ls='--'); ax[0].set_xticks([i + .2 for i in x]); ax[0].set_xticklabels([names[k] for k in ks]); ax[0].set_title('100到達率(%) 線: 50/85'); ax[0].legend()
ax[1].bar(x, [S[k]['boss']['win'] * 100 for k in ks], .4, label='ボス戦勝率', color='#e76f51'); ax[1].bar([i + .4 for i in x], [S[k]['boss']['winFirstTry'] * 100 for k in ks], .4, label='初回挑戦で勝つ', color='#f4a261')
ax[1].set_xticks([i + .2 for i in x]); ax[1].set_xticklabels([names[k] for k in ks]); ax[1].set_title('ボス戦の勝率(%)'); ax[1].legend()
ax[2].bar(x, [S[k]['s1']['dS'][1] for k in ks], .4, label='1回目 ΔS 中央値', color='#8e6bbf'); ax[2].bar([i + .4 for i in x], [S[k]['s2']['dS'][1] for k in ks], .4, label='2回目 ΔS 中央値', color='#aaa')
ax[2].axhline(34, color='r', ls=':'); ax[2].set_xticks([i + .2 for i in x]); ax[2].set_xticklabels([names[k] for k in ks]); ax[2].set_title('登録者の伸び ΔS(線: 仕様の例34)'); ax[2].legend()
plt.tight_layout(); plt.savefig(pre + '_summary.png', dpi=110); plt.close()
# ★別
fig, ax = plt.subplots(1, 2, figsize=(11, 4)); sts = ['1', '2', '3', '4', '5']
for k in ['good', 'normal']:
    b = S[k]['byStar']; ss = [s for s in sts if s in b]
    ax[0].plot(ss, [b[s]['clearRate'] * 100 for s in ss], 'o-', color=col[k], label=names[k]); ax[1].plot(ss, [b[s]['dVperAccept'] for s in ss], 'o-', color=col[k], label=names[k])
ax[0].set_title('★別の達成率(%)'); ax[1].set_title('★別 受けた1本あたり同接(期待値)'); ax[0].set_xlabel('★'); ax[1].set_xlabel('★'); ax[0].legend(); plt.tight_layout(); plt.savefig(pre + '_odai.png', dpi=110)
