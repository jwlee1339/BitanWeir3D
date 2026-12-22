import csv
from pathlib import Path
from streak_motion import tracked_streaks
import numpy as np
root=Path(__file__).resolve().parents[2]
base=root/'tmp/release/motion'
rows=[['版本','視角','平時','門角_deg','粒子背景','孔','間隔_s','配對數','非順流數','最小位移_px','中位位移_px','位移90百分位_px','距堰範圍_m']]
folder=base/'after/fine'
for k in [5,6]:
    for suffix,label in [('', '合成'), ('_pure', '純粒子')]:
        p,q,w,h=tracked_streaks(folder,f'{k}_37.5'+suffix,quality=.012,spacing=3)
        scale=max(92/w,16/h)
        X=97+(p[:,0]-w/2)*scale
        Y=22-(p[:,1]-h/2)*scale
        for i in range(4):
            rel=X-(64+22*i)
            for lo,hi in [(16,20),(20,22.36),(22.36,26),(26,30)]:
                sel=(abs(rel)<10)&(Y>=lo)&(Y<hi)
                v=(p[:,1]-q[:,1])[sel]
                assert len(v), (k,label,i+1,lo)
                rows.append(['after_fine','放大',k,37.5,label,i+1,.12,len(v),int(sum(v<=0)),
                             round(min(v),3),round(np.median(v),3),round(np.percentile(v,90),3),f'{lo}–{hi}'])
with (root/'docs/downstream/acceptance/particle_motion.csv').open('w',encoding='utf-8-sig',newline='') as f:
    csv.writer(f).writerows(rows)
print('tracked',sum(r[7] for r in rows[1:]),'non-forward',sum(r[8] for r in rows[1:]))
assert not any(r[8] for r in rows[1:])
