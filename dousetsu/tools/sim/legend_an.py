import json,sys,statistics as st
for f in sys.argv[1:]:
    R=[json.loads(l) for l in open(f) if l.strip()]; R=[r for r in R if 'error' not in r]
    by={}
    for r in R: by.setdefault(r['seed'],{})[r['mode']]=r
    d=[(v['legend']['S']-v['win']['S']) for v in by.values() if len(v)==2]
    lg=[v['legend'] for v in by.values() if 'legend' in v]
    lstream=[s for r in lg for s in r['streams'] if s['legend']]
    print(f,'pairs',len(d),'S legend-route minus win-route: median',st.median(d),'mean',round(st.mean(d),1),'pos%',round(100*sum(x>0 for x in d)/len(d)))
    print('  legend streams',len(lstream),'dS med',st.median(s['dS'] for s in lstream),'win-route boss dS med',st.median(r['streams'][1]['dS'] for r in [v['win'] for v in by.values() if 'win' in v]),'legend triggered %',round(100*len(lstream)/len(lg)))
    print('  win S med',st.median(v['win']['S'] for v in by.values()),'legend S med',st.median(v['legend']['S'] for v in by.values()))
