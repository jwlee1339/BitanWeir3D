from pathlib import Path
import csv
from streak_motion import tracked_streaks
import numpy as np
root=Path(__file__).resolve().parents[2]
base=root/'tmp/baffles'
rows=[['平時','孔','齒間序號','距堰_m','原合成_px','原純粒子_px','原水紋無泡沫_px','原泡沫無水紋底色_px','修正合成_px','修正純粒子_px','原合成_45px窗_px','修正合成_45px窗_px','修正純粒子_45px窗_px']]
for k in [5,6]:
 key=f'{k}_37.5'
 p,q,w,h=tracked_streaks(base/'before/fine',key,quality=.012,spacing=3)
 scale=max(92/w,16/h)
 X,Y=97+(p[:,0]-w/2)*scale,12-(p[:,1]-h/2)*scale
 bay=np.rint((X-64)/22).astype(int)
 u=X-64-22*bay
 gap=np.floor(u/3).astype(int)+4
 sel=(bay>=0)&(bay<=3)&(gap>=1)&(gap<=6)&(abs(u-3*(gap-3.5))<1)&(Y>=10.5)&(Y<=13.5)&(q[:,1]>=p[:,1])
 if not sel.any():continue
 def track(folder,suffix,window=23):
  a,b,_,_=tracked_streaks(base/folder/'fine',key+suffix,points=p[sel],window=window)
  matches={tuple(pt):round(float(v),3) for pt,v in zip(a,(a-b)[:,1])}
  return [matches.get(tuple(pt),'') for pt in p[sel]]
 cols=[bay[sel]+1,gap[sel],np.round(Y[sel],3),np.round((p-q)[sel,1],3)]
 cols.extend(track(*mode) for mode in [('before','_pure'),('layers','_ripple'),('layers','_foam'),('after',''),('after','_pure'),('before','',45),('after','',45),('after','_pure',45)])
 for row in zip(*cols):rows.append([k,*row])
with (root/'docs/downstream/baffles_points.csv').open('w',encoding='utf-8-sig',newline='') as f:csv.writer(f).writerows(rows)
