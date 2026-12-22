from pathlib import Path
import csv,sys
import numpy as np
from streak_motion import tracked_streaks
root=Path(__file__).resolve().parents[2]
rows=[['版本','平時','門角_deg','圖層','孔號','區段','配對','順向','非順向','順向位移中位數_px_per_half_s']]
for version in sys.argv[1:]:
 for k in [5,6]:
  for a in [37.5,37.45,37.55]:
   for pure in [False,True]:
    folder=root/'tmp/basin_turn'/version
    key=f'{k}_{a}'+('_pure' if pure else '')
    p,q,w,h=tracked_streaks(folder,key,quality=.012,spacing=3)
    scale=max(103/w,76/h)
    y=31-(p[:,1]-h/2)*scale
    x=97+(p[:,0]-w/2)*scale
    for gate in range(1,5):
     mid=64+(gate-1)*22
     for name,lo,hi in [('閘面',0,8),('消能池',8,20),('護床',20,55),('護床後',55,68)]:
      take=(abs(x-mid)<10)&(y>=lo)&(y<hi)
      dy=(p-q)[take,1]
      rows.append([version,k,a,'粒子' if pure else '合成',gate,name,len(dy),int(sum(dy>0)),int(sum(dy<=0)),round(float(np.median(dy)),3) if len(dy) else ''])
for v in sys.argv[1:]:
 for layer in ['合成','粒子']:
  for region in ['閘面','消能池','護床','護床後']:
   r=[row for row in rows[1:] if row[0]==v and row[3]==layer and row[5]==region]
   print(v,layer,region,sum(t[6] for t in r),sum(t[8] for t in r),min([t[-1] for t in r if t[6]] or [0]))
with (root/'docs/downstream/basin_motion.csv').open('w',encoding='utf-8-sig',newline='') as f:
 csv.writer(f).writerows(rows)
