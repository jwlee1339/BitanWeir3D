import csv,sys
from pathlib import Path
import numpy as np
from streak_motion import tracked_streaks
root=Path(__file__).resolve().parents[2]
base=root/'tmp/combined_turn'
rows=[['版本','平時','角度_deg','圖層','區域','孔','配對數','順流數','非順流數','沿流向位移中位數_px_per_s']]
for version in sys.argv[1:]:
 for k in [5,6]:
  y,*lanes=np.loadtxt(base/(version+str(k)+'.csv'),delimiter=',',skiprows=1).T
  c,s=np.cos(1.59),np.sin(1.59)
  for a in [37.45,37.5,37.55]:
   for pure in [False,True]:
    key=f'{k}_{a}'+('_pure' if pure else '')
    p,q,w,h=tracked_streaks(base/version,key,quality=.012,spacing=3)
    scale=max(386/w,253/h)
    dx=(p[:,0]-w/2)*scale
    dy=(p[:,1]-h/2)*scale
    X=94+c*dx+s*dy
    Y=145+s*dx-c*dy
    for i in range(5):
     l,x,r=lanes[3*i:3*i+3]
     sel=(X>np.interp(Y,y,l))&(X<np.interp(Y,y,r))
     slope=np.interp(Y,y,np.gradient(x,y))
     along=((q-p)[:,0]*(c*slope+s)+(q-p)[:,1]*(s*slope-c))/np.hypot(1,slope)
     for name,lo,hi in [('閘孔至出口',0,55),('礫灘',55,141),('深槽',141,310)]:
      v=along[sel&(Y>=lo)&(Y<hi)]
      rows.append([version,k,a,'粒子' if pure else '合成',name,i+1,len(v),int(sum(v>0)),int(sum(v<=0)),round(float(np.median(v)),3) if len(v) else ''])
      if sum(v<=0):print(key,name,i+1,v[v<=0].round(2)[:6])
 for layer in ['合成','粒子']:
  for name in ['閘孔至出口','礫灘','深槽']:
   hits=[r for r in rows if r[0]==version and r[3]==layer and r[4]==name]
   print(version,layer,name,sum(r[6] for r in hits),sum(r[8] for r in hits),min(r[6] for r in hits))
with (root/'docs/downstream/combined_motion.csv').open('w',encoding='utf-8-sig',newline='') as f:
 csv.writer(f).writerows(rows)
