"""Optical flow of the visible streaks between matched, frozen water frames."""
import csv
import cv2
from pathlib import Path
import numpy as np
root = Path(__file__).resolve().parents[2]
frames = root / 'tmp/downstream'
rows = [['情境','部位','追蹤數','往下游比例_pct','下游位移中位數_px','向右岸位移中位數_px','移動距離中位數_px']]
for key in ['5Up','5Down','6Up','6Down']:
    def shot(name):
        return cv2.imread(str(frames/f'{key}_{name}.png'))
    bg = shot('off')
    h,w = bg.shape[:2]
    scale = max(460/w,215/h)
    a,b=[cv2.cvtColor(cv2.subtract(shot(i),bg),cv2.COLOR_BGR2GRAY) for i in [0,1]]
    u=cv2.goodFeaturesToTrack(a,8000,.055,4,blockSize=4)
    v,ok,err=cv2.calcOpticalFlowPyrLK(a,b,u,None,winSize=(15,15),maxLevel=3)
    back,valid,_=cv2.calcOpticalFlowPyrLK(b,a,v,None,winSize=(15,15),maxLevel=3)
    keep=(ok[:,0]==1)&(valid[:,0]==1)&(err[:,0]<19)&(np.linalg.norm(back-u,axis=2)[:,0]<1.15)
    x=(u[:,0,1]-h/2)*scale/np.sin(1.18)+99
    y=(u[:,0,0]-w/2)*scale+204
    def sample(name,x0,x1,y0,y1):
        mask=keep&(x>=x0)&(x<x1)&(y>=y0)&(y<y1)
        d=(v-u)[mask,0]
        dx,dy=d.T
        med=np.median(np.linalg.norm(d,axis=1))
        data=[key,name,len(dx),round(np.mean(dx>0)*100,1),*np.round([np.median(dx),np.median(dy),med],2)]
        rows.append(data)
        print(*data)
        return data
    main=sample('深槽',82,115,210,285)
    left=sample('左岸',48,65,210,285)
    right=sample('右岸礫灘',134,149,210,285)
    jet=sample('主閘',55,139,33,65)
    fifth=sample('第五孔轉彎',140,197,59,81)
    assert min(main[3],jet[3])>85 and main[2]>=12 and jet[2]>=8
    assert fifth[5]<0 and fifth[4]>0
    assert min(right[2],left[2])>=3 and 0<min(left[6],right[6]) and max(left[6],right[6])<main[6]
    # No line may emerge from the inactive fixed weirs on the apron.
    def block(x0,x1,y0,y1):
        i,j=[int(h/2+(x-99)*np.sin(1.18)/scale) for x in (x0,x1)]
        l,r=[int(w/2+(y-204)/scale) for y in (y0,y1)]
        return a[i:j,l:r].max()
    if key.endswith('Down'):
        assert max(block(17,46,6,30),block(151,183,6,30))<=2
    else:
        assert min(block(17,46,6,30),block(151,183,6,30))>6
with (root/'docs/downstream/motion.csv').open('w',encoding='utf-8-sig',newline='') as f:
    csv.writer(f).writerows(rows)
