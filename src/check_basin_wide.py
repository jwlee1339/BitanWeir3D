from pathlib import Path
from streak_motion import tracked_streaks
import csv
root=Path(__file__).resolve().parents[2]
rows=[['版本','平時','角度_deg','區段','配對數','非順向數','最小順向位移_px_per_s']]
for k in [5,6]:
 for label,folder in [('原全景','both_turn/frames'),('修正後全景','basin_turn/wide')]:
    p,q,w,h=tracked_streaks(root/'tmp'/folder,f'{k}_37.5',quality=.012,spacing=3)
    scale=max(248/w,174/h)
    y=16-(p[:,1]-h/2)*scale
    x=101+(p[:,0]-w/2)*scale
    in_gate=sum(abs(x-(64+22*i))<10 for i in range(4))>0
    for region,mask in [('四孔閘面',in_gate&(y>=0)&(y<8)),('四孔消能池',in_gate&(y>=8)&(y<20)),('原統計其餘範圍',~in_gate&(y>=0)&(y<20)),('四孔護床',in_gate&(y>=20)&(y<55))]:
        v=(p-q)[mask,1]
        rows.append([label,k,37.5,region,len(v),int(sum(v<=0)),round(float(v.min()),4) if len(v) else ''])
        print(rows[-1])
with (root/'docs/downstream/basin_wide.csv').open('w',encoding='utf-8-sig',newline='') as f:
 csv.writer(f).writerows(rows)
