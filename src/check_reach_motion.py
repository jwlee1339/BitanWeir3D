from pathlib import Path
import csv,sys
arm="reach_sweep" if "sweep" in sys.argv else "reach"
import numpy as np
from streak_motion import tracked_streaks
root=Path(__file__).resolve().parents[2]
rows=[['平時','門況','區域','配對點數','順流點數','水平位移中位數_px_per_s']]
for k in (5,6):
    for mode in (('Up','Half','Down') if arm=='reach_sweep' else ('Up','Down')):
        pairs=[tracked_streaks(root/'tmp'/arm,str(k)+mode,i,quality=.02,spacing=4) for i in (0,2,4)]
        p,q=[np.concatenate([pair[i] for pair in pairs]) for i in (0,1)]
        w,h=pairs[0][2:]
        scale=max(1330/w,490/h)
        xx=(p[:,0]-w/2)*scale
        yy=(p[:,1]-h/2)*scale
        x=-64+np.cos(1.94)*xx+np.sin(1.94)*yy
        y=535+np.sin(1.94)*xx-np.cos(1.94)*yy
        for label,sel in [('出流',(y>3)&(y<90)),('匯流',(y>=90)&(y<230)),('深槽',(y>=230)&(y<760)),('洲頭',(y>=760)&(y<885)),('左汊',(y>=885)&(y<965)&(x<-166-.67*(y-885))),('右汊',(y>=885)&(y<965)&(x>=-166-.67*(y-885))),('洲尾至出口',(y>=965)&(y<1089))]:
            dx=(q-p)[sel,0]
            rows.append([k,'抬升' if mode=='Up' else '半倒' if mode=='Half' else '全倒',label,len(dx),int(sum(dx>0)),round(float(np.median(dx)/3),2)])
            print(rows[-1])
            assert len(dx)>10 and (dx>0).mean()>.90
with (root/'docs/downstream'/f'{arm}_motion.csv').open('w',encoding='utf-8-sig',newline='') as f:
    csv.writer(f).writerows(rows)
