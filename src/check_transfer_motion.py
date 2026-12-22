from pathlib import Path
import csv,sys
apron="apron-sweep" in sys.argv
import numpy as np
from streak_motion import tracked_streaks
root=Path(__file__).resolve().parents[2]
rows=[['平時','門角_deg','位置','配對數','朝下游數','朝下游位移中位數_px_per_s']]
for k in [5,6]:
    for mode in ([38.3,37.55,37.5,37.45,36.8] if apron else [40,37.8,37,36.9,20,0] if k==5 else [40,39,38.2,38.1,20,0]):
        p,q,w,h=tracked_streaks(root/('tmp/both_turn/frames' if apron else 'tmp/transfer/frames'),f'{k}_{mode}',0,quality=.012,spacing=3)
        scale=max(248/w,174/h)
        y=16-(p[:,1]-h/2)*scale
        x=101+(p[:,0]-w/2)*scale
        areas=[('左岸堰前',(x<75)&(y>-52)&(y<0)),('右岸堰前',(x>119)&(y>-52)&(y<0)),('五孔與護床',(y>=0)&(y<55))]
        if apron:areas=areas[:2]+[('過堰與消能池',(y>=0)&(y<20)),('護床',(y>=20)&(y<55)),('護床後',(y>=55)&(y<96))]
        for label,mask in areas:
            dy=(p-q)[mask,1]
            rows.append([k,mode if apron else round(40-int((40-mode)*25+.5)/25,2),label,len(dy),int(sum(dy>0)),round(float(np.median(dy)),3)])
            print(rows[-1])
with (root/'docs/downstream'/('both_turn_motion.csv' if apron else 'transfer_motion.csv')).open('w',encoding='utf-8-sig',newline='') as f:
    csv.writer(f).writerows(rows)
assert all(r[3]>5 and r[5]>0 for r in rows[1:])
