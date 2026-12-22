import csv,sys
from pathlib import Path
from streak_motion import tracked_streaks
import numpy as np
root=Path(__file__).resolve().parents[2]
base=root/'tmp/joint'
rows=[['版本','視角','平時','門角_deg','粒子背景','孔','間隔_s','配對數','非順流數','最小位移_px','中位位移_px','位移90百分位_px','距堰範圍_m']]
for version in sys.argv[1:]:
 fine=version.endswith('_fine')
 wide=version.endswith('_wide')
 folder=base/version.split('_')[0]/('fine' if fine else 'wide' if wide else 'detail')
 if version=='before_wide':folder=root/'tmp/teeth/after/wide'
 for k in [5,6]:
  for a in ([37.5] if fine or version.startswith('layers') else [37.45,37.5,37.55]):
   for suffix,label in ([('_ripple','水紋'),('_foam','泡沫')] if version.startswith('layers') else [('','合成'),('_pure','純粒子')]):
    p,q,w,h=tracked_streaks(folder,f'{k}_{a}'+suffix,quality=.012,spacing=3)
    cx,cy,yaw,scale=(94,145,1.59,max(386/w,253/h)) if wide else (97,22,0,max(92/w,16/h))
    c,s=np.cos(yaw),np.sin(yaw)
    dx,dy=(p[:,0]-w/2)*scale,(p[:,1]-h/2)*scale
    X,Y=cx+c*dx+s*dy,cy+s*dx-c*dy
    for i in range(4):
     rel=X-(64+22*i)
     for lo,hi in [(16,20),(20,22.36),(22.36,26),(26,30)]:
      sel=(abs(rel)<10)&(Y>=lo)&(Y<hi)
      v=((q-p)@np.array([s,-c]))[sel]
      rows.append([version,'放大' if fine else '四孔',k,a,label,i+1,.12 if fine else .25,len(v),int(sum(v<=0)),round(min(v),3) if len(v) else '',round(np.median(v),3) if len(v) else '',round(np.percentile(v,90),3) if len(v) else '',f'{lo}–{hi}'])
      if sum(v<=0):print(k,label,i+1,lo,len(v[v<=0]),min(v).round(2))
 for label in ['水紋','泡沫','純粒子','合成']:
  subset=[r for r in rows if r[0]==version and r[4]==label]
  if subset:
   for section in dict.fromkeys(r[-1] for r in subset):
    group=[r for r in subset if r[-1]==section]
    print(version,label,section,'n',sum(r[7] for r in group),'nonforward',sum(r[8] for r in group),'min n',min(r[7] for r in group),'median',round(np.median([r[10] for r in group if r[7]]),2))
if 'after' in sys.argv:
 with (root/'docs/downstream/joint_motion.csv').open('w',encoding='utf-8-sig',newline='') as f:csv.writer(f).writerows(rows)
