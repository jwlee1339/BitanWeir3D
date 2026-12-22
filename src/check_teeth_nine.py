from pathlib import Path
import numpy as np
import csv
from streak_motion import tracked_streaks
root=Path(__file__).resolve().parents[2]
base=root/'tmp/teeth'
rows=[['平時','門角_deg','距堰_m','原合成_px','原純粒子_px','原水紋無泡沫_37.5_px','原泡沫無水紋背景_37.5_px','修正合成_px','修正純粒子_px']]
axis=np.array([np.sin(1.59),-np.cos(1.59)])
original=root/'tmp/combined_turn/after'
for k in [5,6]:
 for a in [37.45,37.5,37.55]:
  key=f'{k}_{a}'
  p,q,w,h=tracked_streaks(original,key,quality=.012,spacing=3)
  u=(p-[w/2,h/2])*max(386/w,253/h)
  x=94+u@np.array([np.cos(1.59),np.sin(1.59)])
  y=145+u@axis
  mask=(abs(x-196)<1)&(y>=10.5)&(y<=13.5)&((q-p)@axis<0)
  def at(folder,name):
   r,s,_,_=tracked_streaks(folder,name,points=p[mask])
   assert np.array_equal(r,p[mask])
   return (s-r)@axis
  cols=[y[mask],(q-p)[mask]@axis,at(original,key+'_pure')]
  cols.extend(at(base/'layers/wide',f'{k}_37.5_'+s) for s in ['ripple','foam'])
  cols.extend(at(base/'after/wide',key+s) for s in ['','_pure'])
  for values in zip(*cols):
   rows.append([k,a,*np.round(values,3)])
   print(rows[-1])
assert len(rows)==10
with (root/'docs/downstream/teeth_nine.csv').open('w',encoding='utf-8-sig',newline='') as f:csv.writer(f).writerows(rows)
