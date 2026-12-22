"""Clip the original DEM on native cells and package the offline terrain inspection page."""
from pathlib import Path
import base64
import csv
import hashlib
import json
import math
import struct

import h5py
import numpy as np
import rasterio as rio
from rasterio.windows import Window, from_bounds
from condition_dem import condition

ROOT = Path(__file__).resolve().parents[1]
RAS = ROOT.parent / '15_P02_GW40_FD_LPI'
SOURCE = ROOT.parent / '參考資料/dansuie_5m.tif'
ASSETS = Path.home() / '.codex/skills/dam-weir-3d-builder/assets'
P0, P1 = [303976.5604, 2761588.4085], [304181.5214, 2761645.7347]
CENTER = [304080, 2761620]
SIDE = 281


def digest(path):
    with path.open('rb') as fp:
        return hashlib.file_digest(fp, 'sha256').hexdigest()


def verify_inputs():
    with (RAS/'SHA256.csv').open(encoding='utf-8-sig') as fp:
        manifest = {r['Path'].replace('\\','/'): r['SHA256'].lower() for r in csv.DictReader(fp)}
    for name in ['TE1.p02.hdf', 'Terrain/sanchung_5m.tif']:
        if digest(RAS/name) != manifest[name]:
            raise ValueError('Recheck HEC-RAS input '+name)


def compare_grids(src):
    with rio.open(RAS/'Terrain/sanchung_5m.tif') as ref:
        assert ref.crs.to_epsg() == 3826
        window = from_bounds(*ref.bounds, transform=src.transform)
        assert src.window_transform(window).almost_equals(ref.transform)
        a, b = src.read(1, window=window), ref.read(1, masked=True)
        assert a.shape == b.shape
        keep = ~np.ma.getmaskarray(b)
        a, b = a[keep].astype('float64'), b.data[keep].astype('float64')
        same = int(np.count_nonzero(np.rint(a*128)/128 == b))
        if same != len(a):
            raise ValueError('Inferred CRS needs review. Overlap no longer agrees.')
        return dict(col=int(window.col_off), row=int(window.row_off), cells=len(a),
                    matching_after_1_128_m=same, raw_rmse_m=float(np.sqrt(np.mean((a-b)**2))),
                    max_abs_difference_m=float(np.max(np.abs(a-b))))


def section_lines():
    lines = {}
    with h5py.File(RAS/'TE1.p02.hdf') as f:
        g = f['Geometry/Cross Sections']
        for i, a in enumerate(g['Attributes'][:]):
            rs = a['RS'].decode().strip()
            if (a['River'].strip(), a['Reach'].strip()) != (b'N', b'Reach 1') or rs not in {'6092','5691','5532','5131'}:
                continue
            start, n, _, parts = g['Polyline Info'][i]
            assert parts == 1
            points = g['Polyline Points'][start:start+n]
            assert np.max(np.abs(points-CENTER)) < (SIDE-1)*2.5
            lines[rs] = points.round(4).tolist()
    assert len(lines)==4
    return lines


def clip():
    out = ROOT/'Terrain/bitan_5m_inferred_3826.tif'
    out.parent.mkdir(exist_ok=True)
    with rio.open(SOURCE) as src:
        assert src.res == (5,5) and src.count==1 and src.dtypes==('float32',)
        assert not src.crs or src.crs.to_epsg()==3826
        overlap=compare_grids(src)
        row,col=src.index(*CENTER)
        window=Window(col-SIDE//2,row-SIDE//2,SIDE,SIDE)
        raw=src.read(1,window=window)
        transform=src.window_transform(window)
        assert src.xy(row,col)==tuple(CENTER)
        assert raw.shape==(SIDE,SIDE) and np.all(np.isfinite(raw))
        assert not np.any((raw==-32767)|(raw==0)|(raw==-9999)), 'Re-evaluate possible fill values'
        info=dict(source=SOURCE.name,source_crs=str(src.crs) if src.crs else None,
                  source_shape=[src.height,src.width],source_nodata=src.nodata,source_bounds=list(src.bounds),
                  working_crs='EPSG:3826 (inferred from overlap, not embedded in source)',
                  vertical_datum=None,survey_date=None,bathymetry_verified=False,overlap=overlap,
                  source_window=[int(v) for v in window.flatten()],grid_center=CENTER,
                  grid_size_m=5,shape=list(raw.shape),z_min=float(raw.min()),z_max=float(raw.max()),
                  center_z=float(raw[SIDE//2,SIDE//2]),axis=[P0,P1],axis_length=math.dist(P0,P1),
                  xy_assumption='WP midpoint = local X 108 m, Y 1.5 m. Rotation and translation only.',
                  section_source='TE1.p02.hdf / N / Reach 1',sections=section_lines())
    if not out.exists():
        with rio.open(out,'w',driver='GTiff',width=SIDE,height=SIDE,count=1,dtype='float32',
                      crs='EPSG:3826',transform=transform,compress='deflate',predictor=3) as dst:
            dst.write(raw,1)
            dst.update_tags(SOURCE_FILE=SOURCE.name,CRS_STATUS='INFERRED from sanchung_5m.tif (EPSG:3826)',
                            VERTICAL_DATUM='unknown',SURVEY_DATE='unknown',Z_UNITS='metres (inferred)',
                            BATHYMETRY='not verified',RESAMPLING='none; native pixel window')
    with rio.open(out) as saved:
        assert saved.transform==transform and saved.crs.to_epsg()==3826
        assert np.array_equal(saved.read(1),raw)
        info['clip_bounds']=list(saved.bounds)
    info['clip_sha256']=digest(out)
    (ROOT/'QA/dem.json').write_text(json.dumps(info,indent=2,ensure_ascii=False),encoding='utf8')
    print('Verified', raw.size, 'native height samples.',overlap)
    return raw,info


def package(raw,info):
    design = condition(raw, info, ROOT)
    def enc(data):
        return base64.b64encode(data).decode('ascii')
    html=(ROOT/'src/dem_review.html').read_text(encoding='utf8')
    glb=(ROOT/'Bitan_Weir.glb').read_bytes()
    layout=json.loads(glb[20:20+struct.unpack_from('<I',glb,12)[0]])
    assert all('byteStride' not in v for v in layout['bufferViews'])
    assert all(len(m['primitives'])==1 for m in layout['meshes'])
    for token,content in {
        'INFO':json.dumps(info,separators=(',',':')),
        'DESIGN':enc(design.astype('<f4').tobytes()),
        'HEIGHTS':enc(raw.astype('<f4').tobytes()),'GLB':enc(glb),
        'LICENSE':(ASSETS/'THREE-LICENSE.txt').read_text(encoding='utf8'),
        'CORE':enc((ASSETS/'three.core.min.js').read_bytes()),
        'THREE':enc((ASSETS/'three.module.min.js').read_bytes())
    }.items():
        assert html.count('@@'+token+'@@')==1
        html=html.replace('@@'+token+'@@',content)
    (ROOT/'碧潭堰_地形檢核.html').write_text(html,encoding='utf8')


if __name__=='__main__':
    verify_inputs()
    package(*clip())
