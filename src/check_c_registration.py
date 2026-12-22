"""Check registration math separately from station elevations and map dating."""
from pathlib import Path
import json,re
import numpy as np
import rasterio
from pyproj import Transformer
from c_zone import ROOT, QA, load_sections

def run():
    terrain=ROOT/'Terrain'
    with rasterio.open(terrain/'bitan_5m_channel.tif') as f:
        z=f.read(1)
        e,n=np.meshgrid(303380+np.arange(f.width)*5,2762320-np.arange(f.height)*5)
        assert tuple(f.xy(0,0))==(303380,2762320)
    region=(e>=303630)&(e<=303820)&(n>=2762240)
    for name in ('inferred_3826','design'):
        with rasterio.open(terrain/f'bitan_5m_{name}.tif') as f:
            assert np.array_equal(f.read(1)[region],z[region])
    photo=(ROOT/'src/photo.js').read_text(encoding='utf-8-sig')
    coeffs=[np.array(r.split(','),float) for r in re.findall(r'const [xy]=mix\(([^)]+)\)',photo)]
    u=(e-303380)/1400
    v=(2762320-n)/1400
    def mix(a,b,c,d): return (1-v)*((1-u)*a+u*b)+v*((1-u)*c+u*d)
    x,y=[mix(*c) for c in coeffs]
    tr=Transformer.from_crs(3857,3826,always_xy=True)
    R=np.pi*6378137
    ex,ny=tr.transform(((x+109783)/65536-1)*R,(1-(y+56143)/65536)*R)
    err=np.hypot(ex-e,ny-n)
    assert err.max()<.02
    # Compare 2 points on the actual HDF polylines against the 5 m triangular mesh.
    samples=[]
    for name,xy,q,st,h in load_sections():
        if name not in ('4859.59','4898.36'):continue
        E,N=[np.interp(st,q,values) for values in xy.T]
        i=np.argmin(h) if name=='4898.36' else np.argmin(np.hypot(E-303678,N-2762279))
        x,y=(E[i]-303380)/5,(2762320-N[i])/5
        a,b=int(x),int(y)
        dx,dy=x-a,y-b
        v00,v10=z[b,a:a+2].astype(float)
        v01,v11=z[b+1,a:a+2].astype(float)
        dem=(v00*(1-dx-dy)+v10*dx+v01*dy if dx+dy<=1 else
             v11*(dx+dy-1)+v10*(1-dy)+v01*(1-dx))
        samples.append(dict(rs=name,E_m=E[i],N_m=N[i],p02_interp_EL_m=h[i],DEM_EL_m=dem,DEM_minus_P02_m=dem-h[i]))
    report=dict(status='Projection formula check only, not surveyed accuracy',assumed_CRS='EPSG:3826',
                photo2_zoom=17,grid_samples=int(e.size),max_projection_residual_m=err.max(),
                unchanged_input_cells_in_C=int(region.sum()),p02_interpolated_samples=samples)
    print(report)
    (QA/'c_zone_registration.json').write_text(json.dumps(report,indent=2)+'\n')
if __name__=='__main__':run()
