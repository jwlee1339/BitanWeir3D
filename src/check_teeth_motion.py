import csv,sys
from pathlib import Path
from streak_motion import tracked_streaks
import numpy as np
root=Path(__file__).resolve().parents[2]
base=root/'tmp/teeth'
rows=[['版本','視角','平時','門角_deg','粒子背景','間隔_s','配對數','非順流數','最小位移_px','中位位移_px','非順流位置_Y_m']]
for version in sys.argv[1:]:
 for wide in [True,False]:
  if version=='layers' and not wide:continue
  folder=base/version/('wide' if wide else 'detail')
  if wide and version=='before':folder=root/'tmp/combined_turn/after'
  for k in [5,6]:
   for a in ([37.5] if version=='layers' else [37.45,37.5,37.55]):
    for suffix,label in ([('_ripple','水紋'),('_foam','泡沫')] if version=='layers' else [('','合成'),('_pure','純粒子')]):
     p,q,w,h=tracked_streaks(folder,f'{k}_{a}'+suffix,quality=.012,spacing=3)
     cx,cy,yaw,scale=(94,145,1.59,max(386/w,253/h)) if wide else (196,12,np.pi/2,max(19/w,10/h))
     c,s=np.cos(yaw),np.sin(yaw)
     dx,dy=(p[:,0]-w/2)*scale,(p[:,1]-h/2)*scale
     X,Y=cx+c*dx+s*dy,cy+s*dx-c*dy
     sel=(abs(X-196)<1)&(Y>=10.5)&(Y<=13.5)
     v=((q-p)@np.array([s,-c]))[sel]
     rows.append([version,'全景' if wide else '近景',k,a,label,1 if wide else .05,len(v),sum(v<=0),round(min(v),3) if len(v) else '',round(np.median(v),3) if len(v) else '', ' '.join(str(round(z,2)) for z in Y[sel][v<=0])])
     if a==37.5:print(rows[-1][:10])
if 'after' in sys.argv:
 with (root/'docs/downstream/teeth_motion.csv').open('w',encoding='utf-8-sig',newline='') as f:csv.writer(f).writerows(rows)
