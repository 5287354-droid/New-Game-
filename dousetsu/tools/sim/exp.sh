#!/bin/bash
# 使い方: exp.sh <名前> '<OVR json>' [styles...]   小さな試走(各 200 回)。結果は out/exp/<名前>/
D=$(cd "$(dirname "$0")" && pwd); n=$1; ovr=$2; shift 2; styles=${@:-normal}
mkdir -p $D/out/exp/$n
for s in $styles; do echo "$s"; done | SIM_OVR="$ovr" xargs -P3 -I{} node $D/sim.mjs {} 1 201 $D/out/exp/$n/{}.jsonl
node $D/analyze.mjs $D/out/exp/$n > /dev/null
python3 - $D/out/exp/$n/summary.json $n <<'PY'
import json,sys
d=json.load(open(sys.argv[1]))
for k,v in d.items():
  if k[0]=='_' or v['n']==0: continue
  print(sys.argv[2],k,'s1dS',v['s1']['dS'][1],'s1reach',v['s1']['reach100'],'s2dS',v['s2']['dS'][1],'by2',v['reach100by2'],'S',v['finalS'][1],'Lv',v['finalLv'],'trashR',v['trash']['meanRounds'],v['trash']['rounds'],'bossWin',v['boss']['win'],'first',v['boss']['winFirstTry'],'bossR',v['boss']['rounds'][1],'allyHP',v['boss']['allyHpLeftOnWin'],'tries',v['boss']['tries'],'clr',v['odai']['clearRate'],'flat',v['flat3'])
PY
