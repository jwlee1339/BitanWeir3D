"""Right-bank display variant for Bitan. No change to flow data, raw grids or C."""
import csv, hashlib, json, subprocess
from pathlib import Path
import h5py
import numpy as np
from c_zone import QA, ROOT, load_sections, ramp, section_surface
from check_dem_xs import verified_results, read_section

# PHOTO2 interpretation, EPSG:3826. Riverward edge, vegetated edge, visual
# half-band in metres. The grey-white riffle in A is not classified as dry.
GUIDES = [
 (2762120,303915,303925,10),(2762130,303907,303915,10),
 (2762140,303900,303910,10),(2762150,303893,303908,10),
 (2762160,303885,303901,10),(2762170,303878,303894,10),
 (2762180,303872,303888,10),(2762190,303865,303878,10),
 (2762200,303858,303865,5),(2762210,303849,303855,5),
 (2762220,303840,303848,5),(2762230,303832,303840,5),
 (2762240,303823,303837,5),(2762250,303815,303828,5),
 (2762260,303810,303820,5),(2762270,303799,303809,5),
 (2762280,303790,303803,10),(2762290,303785,303795,10),
 (2762300,303779,303787,10),(2762310,303775,303780,10),
 (2762320,303765,303770,10)]
def digest(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()

def controls():
    downstream=load_sections()
    with h5py.File(verified_results()) as f:
        xy,chain,st,z,(l,r),_=read_section(f['Geometry/Cross Sections'],'5131')
    q=np.array([st[0],l,(l+r)/2,r,st[-1]])
    pts=np.column_stack([np.interp(q,chain,v) for v in xy.T])
    assert np.max(abs(np.interp(xy[:,0],*pts.T)-xy[:,1]))<.001
    return [('5131',pts,q,st,z),*downstream]

def baseline():
    # Use the actual browser smoother, without a second implementation in Python.
    script="""
const fs=require('node:fs');
const bank=new Function(fs.readFileSync('src/display_bank.js','utf8')+';return displayBank')();
const h=new Float32Array(Uint8Array.from(fs.readFileSync(0)).buffer);
const out=bank({first:[303380,2762320],size:281,spacing:5},h);
for(const [i,z] of JSON.parse(fs.readFileSync('QA/c_zone.json','utf8')).rows)out[i]=z;
process.stdout.write(Buffer.from(out.buffer));
"""
    import rasterio
    with rasterio.open(ROOT/'Terrain/bitan_5m_channel.tif') as src:
        assert src.shape==(281,281) and src.xy(0,0)==(303380,2762320) and src.res==(5,5)
        buf=src.read(1).astype('<f4').tobytes()
    data=subprocess.run(['node','-e',script],input=buf,capture_output=True,check=True,cwd=ROOT).stdout
    return np.frombuffer(data,dtype='<f4').reshape(281,281)

def smooth(a):
    return np.convolve(np.pad(a,3,mode='edge'),[1/16,2/16,3/16,4/16,3/16,2/16,1/16],'valid')

def build():
    cfile=QA/'c_zone.json'
    c=json.loads(cfile.read_text())
    assert digest(ROOT/'Terrain/bitan_5m_channel.tif')==c['source_sha256']
    previous=baseline()
    protected=np.zeros_like(previous,bool)
    for i,z in c['rows']:
        protected.flat[i]=True
        assert previous.flat[i]==np.float32(z)
    sections=controls()
    row,col=np.mgrid[0:41,65:124]
    e,n=303380+col*5,2762320-row*5
    h=previous[row,col].astype(float)
    g,edge,veg,_=np.array(GUIDES).T
    # Keep part of the gravel fringe submerged, more conservatively in A.
    edge,veg=[np.interp(n[:,0],g,vector) for vector in (edge,veg)]
    bend=ramp((n[:,0]-2762170)/40)
    # Use two fifths of the interpreted fringe at A, one third at B, as a visual guide only.
    aim=smooth(edge+(.4*(1-bend)+bend/3)*(veg-edge))
    offset=e-aim[:,None]
    # Follow the low-bank slope break in P02, not a selected case's water level.
    ref=section_surface(sections,e,n)
    rise=ref[:,2:]-ref[:,:-2]
    valid=np.isfinite(rise)&(abs(offset[:,1:-1])<32)&(ref[:,1:-1]>=4.8)&(ref[:,1:-1]<=6.7)
    pick=np.argmax(np.where(valid,rise,-np.inf),axis=1)+1
    at=e[np.arange(len(e)),pick]
    use=valid.any(axis=1)
    move=smooth(np.interp(row[:,0],row[use,0],(at-aim)[use]))
    move=np.clip(move,-15,20)
    query=e+move[:,None]
    model=section_surface(sections,query,n)
    # Only where there is a downstream model section on each side. Keep every
    # triangle intersected by the 5131 line and every previous C vertex fixed.
    y0=np.interp(e,*sections[0][1].T)
    yq=np.interp(query,*sections[0][1].T)
    west=303380+5*np.max(np.where(protected,np.arange(281),-1),axis=1)
    w=ramp((e-west[row])/14)*ramp((offset+20)/15)*ramp((37-offset)/35)
    w*=ramp((n-y0-10)/52)*ramp((n-yq-1)/13)
    assert np.all(np.isfinite(model[w>0]))
    final=np.where(w>0,h+w*(model-h),h).astype('<f4')
    # Average in a narrow strip parallel to the bank to reduce the influence
    # of steep sub-grid turns on the 5 m triangular mesh. Never filter C or RS 5131.
    total=np.zeros_like(h);mass=np.zeros_like(h)
    for dr in range(-5,6):
        for dc in range(-6,7):
            rr=np.clip(row+dr,0,h.shape[0]-1)
            cc=np.clip(col-col.min()+dc,0,h.shape[1]-1)
            q=np.exp(-.5*(((offset[rr,cc]-offset)/4.25)**2+(dr/2)**2))
            q*=((row+dr)>=0)&((row+dr)<h.shape[0])
            total+=q*final[rr,cc]
            mass+=q
    strength=ramp(w/.30)*ramp((29-abs(offset))/17)
    final=(final+np.clip(total/mass-final,-.50,.50)*strength).astype('<f4')
    changed=abs(final-h)>.0001
    assert not np.any(protected[row,col]&changed)
    assert np.min((n-y0)[changed])>10 and not changed[:,[0,-1]].any()
    records=[[int(i),round(float(z),5)] for i,z in zip((row*281+col)[changed],final[changed])]
    patch=dict(source_sha256=c['source_sha256'],c_sha256=digest(cfile),bank_sha256=digest(ROOT/'src/display_bank.js'),rows=records)
    (QA/'ab_zone.json').write_text(json.dumps(patch,separators=(',',':'))+'\n')
    with (QA/'ab_zone_cells.csv').open('w',encoding='utf-8-sig',newline='') as f:
        writer=csv.writer(f)
        writer.writerow(['E (m)','N (m)','previous display EL (m)','P02 EL (m)','P02 sample E (m)','local reference EL (m)','weight','new EL (m)','delta (m)'])
        for values in zip(*[v[changed] for v in (e,n,h,ref,query,model,w,final,final-h)]):
            writer.writerow([round(float(v),5) for v in values])
    with (QA/'ab_photo_guide.csv').open('w',encoding='utf-8-sig',newline='') as f:
        writer=csv.writer(f)
        writer.writerow(['N (m)','river edge E (m)','vegetation E (m)','interpretation half-band (m)'])
        writer.writerows(GUIDES)
    print('count',len(records),'min/max',(final-h).min(),(final-h).max())
    print('N guide P02 slope break and reference shift',np.c_[n[::2,0]-2762000,aim[::2]-303000,at[::2]-303000,move[::2]].round(1))
if __name__=='__main__':build()





