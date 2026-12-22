"""Match moving streaks in paired web captures with the same frozen surface."""
import cv2
import numpy as np


def tracked_streaks(folder, key, start=0, *, quality=.048, spacing=5, points=None, window=23):
    def read(suffix):
        return cv2.imread(str(folder/f'{key}_{suffix}.png'))
    bg = read('off')
    h, w = bg.shape[:2]
    def capture(i):
        # A paired background removes time-varying surface texture and foam.
        base=read(f'off{i}') if (folder/f'{key}_off{i}.png').exists() else bg
        return cv2.cvtColor(cv2.subtract(read(i),base),cv2.COLOR_BGR2GRAY)
    a,b=capture(start),capture(start+1)
    p = cv2.goodFeaturesToTrack(a, 5000, quality, spacing, blockSize=4) if points is None else points.reshape(-1,1,2).copy()
    opts = dict(winSize=(window, window), maxLevel=3)
    q, ok, err = cv2.calcOpticalFlowPyrLK(a, b, p, None, **opts)
    back, valid, _ = cv2.calcOpticalFlowPyrLK(b, a, q, None, **opts)
    good = (ok & valid)[:, 0].astype(bool) & (err[:, 0] < 18)
    good &= np.linalg.norm((back-p)[:, 0], axis=1) < 1.2
    p, q = p[good, 0], q[good, 0]
    return p, q, w, h
