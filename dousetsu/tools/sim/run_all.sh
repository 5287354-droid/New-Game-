#!/bin/bash
# 5 腕前 × 2000 回(1000 ずつ 2 分割)を 4 並列で。使い方: run_all.sh <outdir> [N=2000]  環境変数 SIM_OVR で上書き
D=$(cd "$(dirname "$0")" && pwd); O=$1; N=${2:-2000}; mkdir -p "$O"
for s in good normal turtle lazy noodai; do for h in 0 1; do
  echo "$s $((h*N/2+1)) $(((h+1)*N/2+1)) $O/$s.$h.jsonl"; done; done | xargs -P4 -L1 node "$D/sim.mjs"
