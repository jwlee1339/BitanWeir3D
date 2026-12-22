from pathlib import Path
import csv
import numpy as np
from streak_motion import tracked_streaks
root=Path(__file__).resolve().parents[2]
arm='fwy'

rows=[['平時','門況','區域','配對數','順流數','朝堰位移中位數_px_per_s','相對中央_pct']]
for k in (5,6):
 for mode in ('Up','Down'):
    pairs=[tracked_streaks(root/'tmp'/arm,str(k)+mode,i,quality=.018,spacing=4) for i in (0,2,4)]
    p,q=[np.concatenate([pair[i] for pair in pairs]) for i in (0,1)]
    w,h=pairs[0][2:]
    scale=max(520/w,238/h)
    xx=(p[:,0]-w/2)*scale
    yy=(p[:,1]-h/2)*scale
    x=57+np.cos(1.31)*xx+np.sin(1.31)*yy
    d=245-np.sin(1.31)*xx+np.cos(1.31)*yy
    zone=(d>=205)&(d<=383)
    rel=x-(53-.245*(d-284))
    groups=[('中央',zone&(abs(rel)<20)),('左側',zone&(rel<-48)),('右側',zone&(rel>48)),('5號墩附近',(d>218)&(d<282)&(rel<-41)),('4號墩附近',(d>300)&(d<366)&(rel>32)),('往碧潭大橋',(d>85)&(d<205))]
    for label,sel in groups:
        dx=(q-p)[sel,0]/6
        if label=='中央':mid=np.median(dx)
        rows.append([k,mode,label,len(dx),int(sum(dx>0)),round(float(np.median(dx)),3),round(float(np.median(dx)/mid)*100,1)])
        print(rows[-1])
with (root/'docs/downstream'/f'{arm}_motion.csv').open('w',encoding='utf-8-sig',newline='') as f:
    csv.writer(f).writerows(rows)
assert all(r[3]>5 and r[4]/r[3]>.9 for r in rows[1:])
assert all(0<r[-1]<100 for r in rows[1:] if r[2] in ('左側','右側'))
