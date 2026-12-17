# 使い方: python3 mkovr.py trashHpMul trashAtkMul bossHp bossAtk bossMag scoreK [c0]
import json,sys,re
hp={'mugon':22,'arashi':18,'shiji':30,'sutema':26,'tensai':24,'samune':35,'tanuki':40,'anti':28}
atk={'mugon':7,'arashi':9,'shiji':10,'sutema':6,'tensai':11,'samune':9,'tanuki':8,'anti':9}
a=sys.argv[1:]; o={}
for k in hp: o[f'ENEMIES.{k}.hp']=round(hp[k]*float(a[0])); o[f'ENEMIES.{k}.atk']=round(atk[k]*float(a[1]))
o['ENEMIES.doutou.hp']=int(a[2]); o['ENEMIES.doutou.atk']=int(a[3]); o['ENEMIES.doutou.mag']=int(a[4]); o['P.settle.scoreK']=float(a[5])
if len(a)>6: o['P.settle.c0']=float(a[6])
print(json.dumps(o))
