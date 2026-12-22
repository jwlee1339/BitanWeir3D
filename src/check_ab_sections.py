"""Intersect exported viewer shorelines with original P02 cross section axes."""
import csv
import json
import numpy as np
from ab_zone import controls, QA, ROOT

OUT = ROOT.parent / 'docs' / 'AB-zone'


def intersect(segments, xy, chain):
    """Largest station of all intersections inside the exported terrain."""
    def det(a,b):
        return a[...,0]*b[...,1]-a[...,1]*b[...,0]
    p = segments[:,0]
    r = segments[:,1]-p
    hits = []
    for i, (a,b) in enumerate(zip(xy,xy[1:])):
        s = b-a
        den = det(r,s)
        with np.errstate(divide='ignore', invalid='ignore'):
            t, u = det(a-p,s)/den, det(a-p,r)/den
        use = (t>=0)&(t<=1)&(u>=0)&(u<=1)
        hits.extend(chain[i]+u[use]*(chain[i+1]-chain[i]))
    assert len(hits)>0
    return max(hits)


def check():
    shore = json.loads((OUT/'shore.js').read_text().split('const shores=')[1].split(';')[0])
    tail = json.loads((QA/'tailwater.json').read_text())
    names = [row['rs'] for row in tail['stations']]
    points = {'5': [], '6': []}
    with (OUT/'P02-crossings.csv').open('w',newline='',encoding='utf-8-sig') as f:
        writer = csv.writer(f)
        writer.writerow(['RS','case','P02 reference WSE (m)','P02 station (m)','before station (m)',
                         'after station (m)','before minus P02 (m)','after minus P02 (m)'])
        for name,xy,chain,st,z in controls()[:6]:
            for k in ['5','6']:
                level = tail['cases'][k]['profile_el_m_v_ms'][names.index(name)][0]
                i = np.flatnonzero((z[:-1]<level)&(z[1:]>=level))[-1]
                ref = np.interp(level,z[i:i+2],st[i:i+2])
                assert np.interp(ref,chain,xy[:,1])<2762320
                a,b = [intersect(np.array(shore[key+k]),xy,chain) for key in ['Before','After']]
                if name=='5131':
                    assert abs(b-a)<.001
                e,n = [np.interp(ref,chain,v) for v in xy.T]
                points[k].append([name,*[round(v,2) for v in [e,n,a-ref,b-ref]]])
                writer.writerow([name,k,level,*[round(v,2) for v in [ref,a,b,a-ref,b-ref]]])
    (OUT/'xs.js').write_text('const xsRef='+json.dumps(points)+';\n',encoding='utf-8')


if __name__=='__main__':
    check()
