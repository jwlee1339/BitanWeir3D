"""Measure displayed particle motion from registered forebay frames at 16x."""
from pathlib import Path
import cv2
import numpy as np
import csv

root = Path(__file__).resolve().parents[2]
folder = root / 'tmp/forebay'
def read(key):
    data = cv2.imread(str(folder / (key + '.png')))
    assert data is not None and data.shape[:2] == (830 if key.startswith("still") else 664, 1276), key
    return data

assert cv2.absdiff(read('still'), read('still2')).max() <= 2
rows = [['情境','部位','追蹤數','朝堰比例_%','向右位移中位數_px','朝堰位移中位數_px','速率相對中央_%']]
for key in ['5Up','5Down','6Up','6Down','long']:
    off = read('off_'+key)
    a,b = [cv2.cvtColor(cv2.subtract(read('p'+str(i)+'_'+key),off),cv2.COLOR_BGR2GRAY) for i in (0,1)]
    pts = cv2.goodFeaturesToTrack(a, 4500, .08, 6, blockSize=5)
    nxt,ok,err = cv2.calcOpticalFlowPyrLK(a,b,pts,None,winSize=(15,15),maxLevel=2)
    inv,valid,_ = cv2.calcOpticalFlowPyrLK(b,a,nxt,None,winSize=(15,15),maxLevel=2)
    ok = (ok[:,0]==1)&(valid[:,0]==1)&(err[:,0]<15)&(np.linalg.norm(inv-pts,axis=2)[:,0]<1.25)
    x,d = (pts[:,0,:]-[638,332]).T*(242/1276)+np.array([[104.5],[30]])
    # Between the crest and the upstream edge of the bridge, excluding the piers.
    stats = []
    for bank,left,right in [('中央',78,126),('左岸',7,35),('右岸',170,198)]:
        take=ok & (x>=left)&(x<=right)&(d>=3)&(d<26)
        dx,dy = (nxt[take,0,:]-pts[take,0,:]).T
        ux,uy = np.median(dx),np.median(-dy)
        stats.append(uy)
        forward = 100*np.mean(dy<0)
        rows.append([key,bank,len(dx),round(forward,2),round(ux,3),round(uy,3),round(100*uy/stats[0],1)])
        print(*rows[-1])
        assert len(dx)>=5 and forward>90 and uy>0 and abs(ux)<uy*.25
    assert max(stats[1:])<stats[0]*.6 and min(stats[1:])>stats[0]*.12
with (root/'docs/scenery/forebay.csv').open('w',newline='',encoding='utf-8-sig') as f:
    csv.writer(f).writerows(rows)

