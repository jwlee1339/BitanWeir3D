"""C-zone display experiment. No modification of HEC-RAS, DEM or tailwater."""
import csv, json, hashlib
from pathlib import Path
import numpy as np
import h5py, rasterio
from check_dem_xs import verified_results

ROOT = Path(__file__).resolve().parents[1]
QA = ROOT/'QA'
# PHOTO2 Z18: approximate transition from left-bank vegetation to open channel.
# A guide for the blending corridor, not observations of water level or depth.
GUIDE = [(2762130,303832),(2762140,303825),(2762180,303790),(2762220,303756),
         (2762260,303724),(2762280,303706),(2762300,303690),(2762320,303675)]

def ramp(x):
    q=np.clip(x,0,1)
    return q*q*(3-2*q)

def load_sections():
    path=verified_results()
    tail=json.loads((QA/'tailwater.json').read_text())
    names=[s['rs'] for s in tail['stations'][-10:]]
    out=[]
    with h5py.File(path) as f:
        xs=f['Geometry/Cross Sections']
        for i,a in enumerate(xs['Attributes'][:]):
            river,reach,name=(a[k].strip().decode() for k in ('River','Reach','RS'))
            if (river,reach)!=('N','Reach 1') or name not in names:continue
            assert b'Interpolated' in a['Description']
            p,m,_,parts=xs['Polyline Info'][i]
            s,n=xs['Station Elevation Info'][i]
            xy=xs['Polyline Points'][p:p+m].astype(float)
            st,z=xs['Station Elevation Values'][s:s+n].astype(float).T
            chain=np.r_[0,np.cumsum(np.linalg.norm(np.diff(xy,axis=0),axis=1))]
            assert parts==1 and m==5 and np.all(np.diff(xy[:,0])>0)
            assert st[0]==0 and abs(chain[-1]-st[-1])<.02
            # Scale cumulative length to station span (about 1.4 cm discrepancy).
            q=chain*(st[-1]/chain[-1])
            assert np.max(abs(q[[1,3]]-[a['Left Bank'],a['Right Bank']]))<.002
            out.append((name,xy,q,st,z))
    assert [s[0] for s in out]==names
    return out

def section_surface(sections,e,n):
    # Blend at common fractional distance along corresponding polyline legs.
    z=np.full(e.shape,np.nan)
    for a,b in zip(sections,sections[1:]):
        valid=(n>=np.interp(e,*a[1].T))&(n<np.interp(e,*b[1].T))
        for j in range(4):
            x,y=e[valid],n[valid]
            lo,hi=np.zeros_like(x),np.ones_like(x)
            for _ in range(24):
                t=(lo+hi)*.5
                x0,y0=a[1][j];x1,y1=a[1][j+1]
                x2,y2=b[1][j];x3,y3=b[1][j+1]
                left=x0+t*(x2-x0)
                w=(x-left)/(x1+t*(x3-x1)-left)
                ny=(1-t)*(y0+(y1-y0)*w)+t*(y2+(y3-y2)*w)
                lo,hi=np.where(ny<y,t,lo),np.where(ny<y,hi,t)
            def height(v):
                return np.interp(v[2][j]+w*(v[2][j+1]-v[2][j]),v[3],v[4])
            mask=(w>=-1e-6)&(w<=1.000001)&(abs(ny-y)<1.e-4)
            z[valid]=np.where(mask,(1-t)*height(a)+t*height(b),z[valid])
    return z

def make():
    src=ROOT/'Terrain/bitan_5m_channel.tif'
    digest=hashlib.sha256(src.read_bytes()).hexdigest()
    assert digest==json.loads((QA/'channel.json').read_text())['sha256']
    with rasterio.open(src) as dem:
        base=dem.read(1)
        assert base.shape==(281,281) and dem.xy(0,0)==(303380.,2762320.) and dem.res==(5,5)
    # Work in absolute grid coordinates; never translate the DEM, UVs or water levels.
    sections=load_sections()
    row,col=np.mgrid[0:39,38:109]
    e=303380+col*5
    n=2762320-row*5
    h=base[row,col].astype(float)
    ref=section_surface(sections,e,n)
    guide=np.interp(n,*zip(*GUIDE))
    distance=e-guide
    # At distinct bends, align the steep part of the model's left bank to the
    # approximate photo margin. Pick the largest 10 m drop along E near that margin.
    d10=ref[:,:-2]-ref[:,2:]
    peaks=np.argmax(np.where((abs(distance[:,1:-1])<=35)&(ref[:,1:-1]<6.8)&(ref[:,1:-1]>4.5)&np.isfinite(d10),d10,-np.inf),axis=1)+1
    crest=e[np.arange(len(e)),peaks]
    delta=np.clip(guide[:,0]-crest,-30,30)
    delta=np.convolve(np.pad(delta,3,mode='edge'),np.array([1,2,3,4,3,2,1])/16,'valid')
    # Approach the existing DEM bank break at the upstream join so the
    # transition does not create a spur between the two left-bank locations.
    drops=h[:,:-2]-h[:,2:]
    pick=np.argmax(np.where((distance[:,1:-1]<0)&(distance[:,1:-1]>-60)&(h[:,1:-1]<8),drops,-np.inf),axis=1)+1
    old=e[np.arange(len(e)),pick]
    gap=np.convolve(np.pad(guide[:,0]-old,3,mode='edge'),np.array([1,2,3,4,3,2,1])/16,'valid')
    south=ramp((n-2762130)/105)
    delta-=gap*(1-south[:,0])
    delta=np.clip(delta,-36,30)
    # Taper the alignment inside the main channel, retaining positive along-row spacing.
    query=e-delta[:,None]*ramp((62-distance)/62)*ramp((distance+80)/80)
    assert np.all(np.diff(query,axis=1)>0)
    model=section_surface(sections,query,n)
    # A broad feather ties into unaltered floodplain, channel and upstream bed.
    weight=ramp((n-2762130)/55)*ramp((distance+73)/55)*ramp((74-distance)/59)
    weight*=ramp((n-np.interp(query,*sections[0][1].T)-2)/28)
    assert np.all(np.isfinite(model[weight>0]))
    final=np.where(weight>0,h+weight*(model-h),h).astype('float32')
    change=(final!=h)
    assert not np.any(change[:,[0,-1]])
    patch=[[int(i),round(float(z),5)] for i,z in zip((row*281+col)[change],final[change])]
    data=dict(source_sha256=digest,rows=patch)
    (QA/'c_zone.json').write_text(json.dumps(data,separators=(',',':'))+'\n')
    with (QA/'c_zone_cells.csv').open('w',encoding='utf-8-sig',newline='') as file:
        writer=csv.writer(file)
        writer.writerow(['E (m)','N (m)','original EL (m)','P02 unshifted EL (m)','P02 local reference EL (m)','blend weight','display EL (m)','change (m)'])
        for v in zip(*(a[change] for a in (e,n,h,ref,model,weight,final,final-h))):
            writer.writerow([round(float(x),5) for x in v])
    print('nodes',len(patch),'min/max',np.min(final-h),np.max(final-h))
    print('bank alignment [N, guide E, bank E, adjusted offset m]',np.c_[n[::4,0],guide[::4,0],crest[::4],delta[::4]])
if __name__=='__main__':
    make()





