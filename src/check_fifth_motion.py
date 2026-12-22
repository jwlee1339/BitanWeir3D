"""Track unmarked FG-5 water particles from the enlarged bend view."""
from pathlib import Path
import csv
from streak_motion import tracked_streaks
import numpy as np

base = Path(__file__).resolve().parents[2]
qa = base / 'docs/downstream'
with (qa/'lanes.csv').open(encoding='utf-8-sig') as table:
    lanes = [row for row in csv.reader(table) if row[1] == 'FG-5']
rows = [['情境', '位置', '追蹤點數', '順向點數', '偏離中心流向角度中位數_deg', '移動距離中位數_px']]
for key in ['5Up', '5Down', '6Up', '6Down']:
    p, q, w, h = tracked_streaks(base/'tmp/fifth', key)
    scale = max(116/w, 56/h)
    # Project the FG-5 centreline into the near-vertical orthographic camera.
    # Ignore sub-metre EL changes when selecting the 3 m neighbourhood.
    points = [(196., 30.)]+[(float(r[3]), float(r[2])) for r in lanes if r[0] == key[0]]
    x, y = np.array(points).T
    c, s = np.cos(2.43), np.sin(2.43)
    centre = np.column_stack((c*(x-164)+s*(y-75), np.sin(1.37)*(s*(x-164)-c*(y-75))))/scale+[w/2, h/2]
    tangents = np.diff(centre, axis=0)
    delta = p[:, None, :]-centre[:-1]
    frac = np.clip((delta*tangents).sum(2)/(tangents**2).sum(1), 0, 1)
    dist = np.linalg.norm(delta-frac[..., None]*tangents, axis=2)
    j = np.argmin(dist, axis=1)
    near = dist.min(axis=1)*scale <= 3
    Y = y[j]+np.diff(y)[j]*frac[np.arange(len(p)), j]
    v, d = q-p, tangents[j]
    speed = np.linalg.norm(v, axis=1)
    dot = (v*d).sum(1)
    angle = np.degrees(np.arctan2(abs(v[:,0]*d[:,1]-v[:,1]*d[:,0]), dot))
    for name, lo, hi in [('溢槽', 32, 52), ('出口', 52, 64), ('礫灘外緣', 64, 80), ('匯入深槽', 80, 115)]:
        sel = near & (Y >= lo) & (Y < hi)
        n = int(sel.sum())
        forward = int((dot[sel] > 0).sum())
        row = [key, name, n, forward, round(np.median(angle[sel]), 1), round(np.median(speed[sel]), 1)]
        print(*row)
        rows.append(row)
        assert n >= 3 and forward >= .85*n and row[4] < 25
with (qa/'fifth_motion.csv').open('w', encoding='utf-8-sig', newline='') as f:
    csv.writer(f).writerows(rows)
