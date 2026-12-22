from pathlib import Path
import csv
import numpy as np
from streak_motion import tracked_streaks

root = Path(__file__).resolve().parents[2]
rows = [['平時','門況','區域','追蹤點數','順向點數','每秒畫面水平位移中位數_px']]
for k in (5,6):
    for mode in ('Up','Down'):
        pairs = [tracked_streaks(root/'tmp/bar',str(k)+mode,i,quality=.015,spacing=4) for i in (0,2,4)]
        p,q = [np.concatenate([pair[i] for pair in pairs]) for i in (0,1)]
        w,h = pairs[0][2:]
        # Screen right points downstream in the C-zone view.
        for label,a,b in [('主槽',.40,.56),('右側淺水帶',.65,.78)]:
            ok = (p[:,0]>.45*w)&(p[:,0]<.8*w)&(p[:,1]>a*h)&(p[:,1]<b*h)
            dx = (q-p)[ok,0]
            rows.append([k,'抬升' if mode=='Up' else '全倒',label,len(dx),int(sum(dx>0)),round(float(np.median(dx)),2)])
            print(rows[-1])
            assert len(dx)>10 and (dx>0).mean()>.9
with (root/'docs/downstream/bar_motion.csv').open('w',encoding='utf-8-sig',newline='') as f:
    csv.writer(f).writerows(rows)
