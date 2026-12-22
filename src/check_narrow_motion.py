from pathlib import Path
import csv,sys
left="leftarm" in sys.argv
arm="leftarm" if left else "narrow"
import numpy as np
from streak_motion import tracked_streaks
root=Path(__file__).resolve().parents[2]
rows=[['平時','門況','區域','配對點數','順流點數','水平位移中位數_px_per_s']]
for k in (5,6):
    for mode in ('Up','Down'):
        pairs=[tracked_streaks(root/'tmp'/arm,str(k)+mode,i,quality=.02,spacing=4) for i in (0,2,4)]
        p,q=[np.concatenate([pair[i] for pair in pairs]) for i in (0,1)]
        w,h=pairs[0][2:]
        scale=max(179/w,83/h) if left else max(214/w,99/h)
        xx=(p[:,0]-w/2)*scale
        yy=(p[:,1]-h/2)*scale
        for label,a,b in ([('洲頭',-73,-31),('左汊',-31,25),('洲尾',25,72)] if left else [('洲頭',-88,-36),('右汊',-36,32),('洲尾',32,87)]):
            sel=(xx>a)&(xx<b)&((yy>-10)&(yy<6) if left else (yy>-7)&(yy<29))
            dx=(q-p)[sel,0]
            rows.append([k,'抬升' if mode=='Up' else '全倒',label,len(dx),int(sum(dx>0)),round(float(np.median(dx)),2)])
            print(rows[-1])
            assert len(dx)>10 and (dx>0).mean()>.90
with (root/'docs/downstream'/f'{arm}_motion.csv').open('w',encoding='utf-8-sig',newline='') as f:
    csv.writer(f).writerows(rows)
