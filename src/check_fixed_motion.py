"""Check fixed-spillway particles independently of the coloured guides."""
from pathlib import Path
import csv
import cv2
import numpy as np
from streak_motion import tracked_streaks

root = Path(__file__).resolve().parents[2]
import sys
right = 'right' in sys.argv
target = 'right_fixed' if right else 'fixed'
folder = root/'tmp'/target
spans = [('FW-3',153.5),('FW-4',179)] if right else [('FW-1',14.5),('FW-2',40.5)]
names = [a for a,b in spans]
cx,cy,yaw = (148,65,2.08) if right else (44,58,1.14)
with (folder/'centres.csv').open(encoding='utf8') as f:
    lanes = list(csv.reader(f))[1:]
rows = [['平時','門況','堰段','位置','越流區粒子亮度增量上限_0至255','追蹤點數','順向點數','偏角中位數_deg']]
for k in ('5','6'):
    for mode in ('Up','Down'):
        key = k+mode
        read = lambda suffix: cv2.imread(str(folder/f'{key}_{suffix}.png'))
        bg = read('off')
        h,w = bg.shape[:2]
        scale = max(183/w,88/h) if right else max(173/w,81/h)
        c,s = np.cos(yaw),np.sin(yaw)
        def project(x,y,el):
            across = c*(x-cx)+s*(y-cy)
            down = np.sin(1.04)*(s*(x-cx)-c*(y-cy))-np.cos(1.04)*(el-7)
            return np.column_stack([across,down])/scale+[w/2,h/2]
        # Sample the interior of each spillway between its teeth and apron.
        diff = np.maximum.reduce([cv2.subtract(read(i),bg) for i in range(6)])
        for name,mid in spans:
            x,y = np.meshgrid(np.arange(mid-8,mid+8,.1),np.arange(14,28,.1))
            xy = project(x.ravel(),y.ravel(),np.where(y.ravel()<21,9.26,7.35))
            a,b = np.rint(xy).astype(int).T
            peak = int(diff[b,a].max())
            rows.append([k,'抬升' if mode=='Up' else '全倒',name,'固定堰與護床',peak,'','',''])
            print(rows[-1])
            assert peak>10 if mode=='Up' else peak<=2
        if mode=='Down':
            continue
        # The tight side channel has fainter, closer streaks than the main jet.
        pairs = [tracked_streaks(folder,key,i,quality=.012,spacing=3) for i in (0,2,4)]
        p,q = [np.concatenate([pair[i] for pair in pairs]) for i in (0,1)]
        motion = q-p
        centres = []
        for name in names:
            y,x,z = np.array([r[2:] for r in lanes if r[:2]==[k,name]],float).T
            centres.append(project(x,y,z))
        # Assign each optical match to one trace only in the narrow bend.
        centres = np.array(centres)
        tangents = np.gradient(centres,axis=1)
        nearby = np.array([np.linalg.norm(p[:,None]-a,axis=2).argmin(1) for a in centres])
        d = np.array([np.linalg.norm(p-a[j],axis=1) for a,j in zip(centres,nearby)])*scale
        for i,name in enumerate(names):
            j = nearby[i]
            unit = tangents[i,j]
            dot = (motion*unit).sum(1)
            angle = np.degrees(np.arctan2(abs(motion[:,0]*unit[:,1]-motion[:,1]*unit[:,0]),dot))
            for label,lo,hi in [('護床',21,32),('繞灘',32,55),('原折角附近',55,80),('匯流',80,116)]:
                sel = (d.argmin(0)==i)&(d[i]<2)&(y[j]>=lo)&(y[j]<hi)
                n = int(sel.sum())
                forward = int((dot[sel]>0).sum())
                median = round(np.median(angle[sel]),2) if n else ''
                rows.append([k,'抬升',name,label,'',n,forward,median])
                print(rows[-1])
                assert n>=3 and forward>=n*.9 and median<25
with (root/'docs/downstream'/f'{target}_motion.csv').open('w',encoding='utf-8-sig',newline='') as f:
    csv.writer(f).writerows(rows)
