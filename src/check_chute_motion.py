import csv,sys
from pathlib import Path
import numpy as np
from streak_motion import tracked_streaks
root=Path(__file__).resolve().parents[2]
base=root/'tmp/chute_turn'
rows=[['版本','平時','角度_deg','圖層','區域','配對數','順流數','非順流數','沿流向位移中位數_px_per_half_s']]
for version in sys.argv[1:]:
 for k in [5,6]:
  y,l,x,r=np.loadtxt(base/(version+str(k)+'.csv'),delimiter=',',skiprows=1).T
  c,s=np.cos(2.17),np.sin(2.17)
  for a in [37.45,37.5,37.55]:
   for pure in [False,True]:
    key=f'{k}_{a}'+('_pure' if pure else '')
    p,q,w,h=tracked_streaks(base/version,key,quality=.012,spacing=3)
    scale=max(192/w,91/h)
    dx=(p[:,0]-w/2)*scale
    dy=(p[:,1]-h/2)*scale
    X=151+c*dx+s*dy
    Y=69+s*dx-c*dy
    sel=(X>np.interp(Y,y,l))&(X<np.interp(Y,y,r))
    slope=np.interp(Y,y,np.gradient(x,y))
    along=((q-p)[:,0]*(c*slope+s)+(q-p)[:,1]*(s*slope-c))/np.hypot(1,slope)
    for name,lo,hi in [('閘面及消能齒',0,20),('溢槽',20,52),('出口',52,68),('礫灘',68,86),('深槽',86,141)]:
     v=along[sel&(Y>=lo)&(Y<hi)]
     rows.append([version,k,a,'粒子' if pure else '合成',name,len(v),int(sum(v>0)),int(sum(v<=0)),round(float(np.median(v)),3) if len(v) else ''])
 for layer in ['合成','粒子']:
  for name in ['閘面及消能齒','溢槽','出口','礫灘','深槽']:
   hits=[r for r in rows if r[0]==version and r[3]==layer and r[4]==name]
   print(version,layer,name,sum(r[5] for r in hits),sum(r[7] for r in hits),min(r[5] for r in hits))
with (root/'docs/downstream/chute_motion.csv').open('w',encoding='utf-8-sig',newline='') as f:
 csv.writer(f).writerows(rows)
