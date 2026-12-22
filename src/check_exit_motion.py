from pathlib import Path
import csv,sys
arm="exit"
import numpy as np
from streak_motion import tracked_streaks
root=Path(__file__).resolve().parents[2]
rows=[['平時','門況','區域','配對點數','順流點數','水平位移中位數_px_per_s']]
for k in (5,6):
    for mode in ('Up','Down'):
        pairs=[tracked_streaks(root/'tmp'/arm,str(k)+mode,i,quality=.02,spacing=4) for i in (0,2,4)]
        p,q=[np.concatenate([pair[i] for pair in pairs]) for i in (0,1)]
        w,h=pairs[0][2:]
        scale=max(260/w,125/h)
        xx=(p[:,0]-w/2)*scale
        yy=(p[:,1]-h/2)*scale
        # 2.35 rad camera. Compute the distance to the crop planes.
        x=-262+np.cos(2.35)*xx+np.sin(2.35)*yy
        y=1025+np.sin(2.35)*xx-np.cos(2.35)*yy
        west=699.0411+.963040693*(x-108)-.269355943*(y-1.5)
        north=932.9284-.269355943*(x-108)-.963040693*(y-1.5)
        for label,sel in [('左岸側',(xx>-35)&(xx<25)&(yy>-43)&(yy<-25)),('右岸側',(xx>-34)&(xx<10)&(yy>25)&(yy<46)),('深槽',(xx>-25)&(xx<32)&(yy>-28)&(yy<2)),('西界',(west>2)&(west<14)&(north>8)),('北界',(north>2)&(north<14)&(west>8))]:
            dx=(q-p)[sel,0]
            rows.append([k,'抬升' if mode=='Up' else '全倒',label,len(dx),int(sum(dx>0)),round(float(np.median(dx)),2)])
            print(rows[-1])
            assert len(dx)>10 and (dx>0).mean()>.90
with (root/'docs/downstream'/f'{arm}_motion.csv').open('w',encoding='utf-8-sig',newline='') as f:
    csv.writer(f).writerows(rows)
