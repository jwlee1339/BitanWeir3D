"""Test actual particle motion with the four guide lines turned off."""
import csv
from pathlib import Path
import numpy as np
from streak_motion import tracked_streaks

base = Path(__file__).resolve().parents[2]
qa = base/'docs/downstream'
with (qa/'lanes.csv').open(encoding='utf-8-sig') as table:
    lanes = list(csv.reader(table))[1:]
rows = [['情境','孔號','位置','追蹤點數','順向點數','偏離中心流向角度中位數_deg','移動距離中位數_px']]
for key in ['5Up','5Down','6Up','6Down']:
    pairs = [tracked_streaks(base/'tmp/main_gates', key, i) for i in (0,2,4)]
    w,h = pairs[0][2:]
    p,q = [np.concatenate([pair[i] for pair in pairs]) for i in (0,1)]
    scale = max(196/w, 94/h)
    # In the main view Y increases to the right. Project the nominal water
    # heights in the stilling basin, on the first rows and in the tail.
    y = (p[:,0]-w/2)*scale+80
    el = np.interp(y,[14,20,21.5,24,32],[9.46,9.46,7.4,7.4,6.93 if key[0]=='5' else 6.83])
    x = ((p[:,1]-h/2)*scale+np.cos(.86)*(el-7))/np.sin(.86)+97
    dx, dy = (q-p).T
    centres, slopes = [], []
    for i in range(4):
        track = [(float(r[2]),float(r[3])) for r in lanes if r[:2]==[key[0],f'FG-{i+1}']]
        Y, X = np.array(track).T
        centres.append(np.interp(y,Y,X))
        slopes.append(np.interp(y,Y,np.gradient(X,Y))*np.sin(.86))
    distance = abs(np.array(centres)-x)
    nearest = distance.argmin(axis=0)
    for i, slope in enumerate(slopes):
        along = dx+dy*slope
        angle = np.degrees(np.arctan2(abs(dy-dx*slope),along))
        for part, lo, hi in [('消能池出口',14,20),('護床',20,55),('轉向',55,100),('深槽',100,165)]:
            sel = (nearest==i)&(distance[i]<=7)&(y>=lo)&(y<hi)
            n = int(sel.sum())
            good = int((along[sel]>0).sum())
            data = [key,f'FG-{i+1}',part,n,good,round(np.median(angle[sel]),1) if n else '',
                    round(np.median(np.hypot(dx[sel],dy[sel])),1) if n else '']
            rows.append(data)
            print(*data)
            # Spray reduces contrast at the short stilling basin exit.
            assert n>=(3 if lo==14 else 6) and good>=n*.9 and data[5]<15
with (qa/'main_motion.csv').open('w',encoding='utf-8-sig',newline='') as f:
    csv.writer(f).writerows(rows)
