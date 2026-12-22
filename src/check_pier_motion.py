from pathlib import Path
import csv,sys
import numpy as np
from streak_motion import tracked_streaks
root=Path(__file__).resolve().parents[2]
arm=sys.argv[1]
sweep='sweep' in sys.argv
wide=arm=='poolwide'
rows=[['平時','門況','區域','配對數','順流數','朝堰位移中位數_px_per_s','相對中央_pct']]
for k in (5,6):
 for mode in (('Up','Half','Down') if sweep else ('Up','Down')):
    pairs=[tracked_streaks(root/'tmp'/('up_sweep' if sweep else '.')/arm,str(k)+mode,i,quality=.018,spacing=4) for i in (0,2,4)]
    p,q=[np.concatenate([pair[i] for pair in pairs]) for i in (0,1)]
    w,h=pairs[0][2:]
    scale=max(729/w,304/h) if wide else max(235/w,105/h)
    xx=(p[:,0]-w/2)*scale
    yy=(p[:,1]-h/2)*scale
    if wide:
        x=55+np.cos(1.39)*xx+np.sin(1.39)*yy
        d=272-np.sin(1.39)*xx+np.cos(1.39)*yy
        zone=(d>95)&(d<530)
        # Define lateral thirds from the particles present at each transect.
        rel=np.zeros_like(d)
        for a in range(90,531,20):
            take=(d>=a)&(d<a+20)
            if take.any():
                lo,hi=np.percentile(x[take],[1,99])
                rel[take]=(x[take]-lo)/max(1,hi-lo)
        groups=[('中央',zone&(rel>.36)&(rel<.64)),('左側',zone&(rel<.2)),('右側',zone&(rel>.8))]
        if sweep:groups.extend([('兩橋之間',(d>85)&(d<200)),('吊橋至國道橋',(d>395)&(d<540))])
    else:
        x=104+xx
        d=44+yy
        zone=(d>10)&(d<85)
        groups=[('中央',zone&(x>78)&(x<126)),('左側',zone&(x>8)&(x<35)),('右側',zone&(x>170)&(x<198)),('橋下',zone&(d>31)&(d<57)),('堰前',(d>1)&(d<26))]
    for label,sel in groups:
        dx=((q-p)[sel,0] if wide else (p-q)[sel,1])/6
        if label=='中央':mid=np.median(dx)
        rows.append([k,mode,label,len(dx),int(sum(dx>0)),round(float(np.median(dx)),3),round(float(np.median(dx)/mid)*100,1)])
        print(rows[-1])
with (root/'docs/downstream'/(f'{arm}_sweep_motion.csv' if sweep else f'{arm}_motion.csv')).open('w',encoding='utf-8-sig',newline='') as f:
    csv.writer(f).writerows(rows)
assert all(r[3]>5 and r[4]/r[3]>.9 for r in rows[1:])
assert all(0<r[-1]<100 for r in rows[1:] if r[2] in ('左側','右側'))
