from pathlib import Path
import csv
import numpy as np
from streak_motion import tracked_streaks
root=Path(__file__).resolve().parents[2]
rows=[['平時','門況','區段','配對數','向下游數','順流率_pct','水平位移中位數_px_per_s']]
for k in [5,6]:
    for mode in ['Up','Half','Down']:
        pairs=[tracked_streaks(root/'tmp/corridor/seam',str(k)+mode,i,quality=.018,spacing=4) for i in (0,2,4)]
        p,q=[np.concatenate([pair[i] for pair in pairs]) for i in (0,1)]
        w,h=pairs[0][2:]
        scale=max(337/w,239/h)
        y=20+(p[:,0]-w/2)*scale
        for label,a,b in [('橋墩附近',-65,-24),('堰前',-24,0),('過堰',0,20),('護床至深槽',20,146)]:
            sel=(y>=a)&(y<b)
            dx=(q-p)[sel,0]
            rows.append([k,mode,label,len(dx),int(sum(dx>0)),round(100*float(np.mean(dx>0)),1),round(float(np.median(dx)),3)])
            print(rows[-1])
with (root/'docs/downstream/corridor_motion.csv').open('w',encoding='utf-8-sig',newline='') as f:
    csv.writer(f).writerows(rows)
assert all(r[3]>10 and r[5]>90 for r in rows[1:])
