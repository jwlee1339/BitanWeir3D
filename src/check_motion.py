"""Measure motion in rendered pairs from check_scenery.cjs with a frozen gate."""
from pathlib import Path
import cv2
import numpy as np

frames = Path(__file__).resolve().parents[2] / 'tmp/landtest'

def frame(name):
    data = cv2.imread(str(frames / (name + '.png')))
    height = 830 if name.startswith('still') else 664
    assert data is not None and data.shape[:2] == (height, 1276), name
    return data

still = cv2.absdiff(frame('still'), frame('still2'))
print('Still scene, largest channel delta (0–255)', still.max())
assert still.max() <= 2

for case in (5, 6):
    base = frame(f'off_{case}')
    shots = [frame(f't{i}_{case}') for i in (0, 1)]
    # Optical flow on the particle contribution only. Exclude the gate and
    # the thin clipped ends of the DEM from the direction estimate.
    a, b = (cv2.cvtColor(cv2.subtract(img, base), cv2.COLOR_BGR2GRAY) for img in shots)
    pts = cv2.goodFeaturesToTrack(a, 500, .1, 7, blockSize=4)
    nxt, ok, error = cv2.calcOpticalFlowPyrLK(a, b, pts, None, winSize=(13,13), maxLevel=2)
    for label, left, right, limits in [('upstream', 120, 510, (2, 4)),
                                       ('downstream', 728, 1190, (5, 12))]:
        good = (ok[:,0] == 1) & (error[:,0] < 20) & (pts[:,0,0] > left) & (pts[:,0,0] < right)
        dx = (nxt[good,0,0] - pts[good,0,0])
        median = np.median(dx)
        print(f'Case {case} {label} N={len(dx)}, median dx={median:.2f} px, rightward={np.mean(dx>0):.1%}')
        assert len(dx) >= 12 and np.mean(dx > 0) > .85
        assert limits[0] < median < limits[1]
    # Fixed patches on a bridge deck, grassland and a dry bank.
    for x, y, w, h in [(555,325,15,45), (697,135,90,55), (885,396,65,19)]:
        assert a[y:y+h,x:x+w].max() <= 2
