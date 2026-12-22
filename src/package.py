"""Build a portable WebGL viewer from the same Blender-exported GLB. No network at runtime."""
from pathlib import Path
import base64,struct,json,hashlib
import rasterio
import numpy as np
root=Path(__file__).resolve().parents[1]
assets=Path.home()/'.codex/skills/dam-weir-3d-builder/assets'
html=(root/'src/review.html').read_text(encoding='utf8')
html=html.replace('@@WATER@@','\n'.join((root/'src'/name).read_text(encoding='utf8')
                  for name in ('fishwater.js','water.js','water_view.js','terrain_flow.js','gate_section.js')))
html=html.replace('@@PLAYBACK@@',(root/'src/playback.js').read_text(encoding='utf8'))
html=html.replace('@@PLAYER_CSS@@',(root/'src/playback.css').read_text(encoding='utf8'))
glb=(root/'Bitan_Weir.glb').read_bytes()
design=root/'Terrain/bitan_5m_design.tif'
terrain=root/'Terrain/bitan_5m_channel.tif'
fit=json.loads((root/'QA/channel.json').read_text(encoding='utf8'))
tail=json.loads((root/'QA/tailwater.json').read_text(encoding='utf8'))
assert tail['channel_sha256']==fit['sha256'] and set(tail['cases'])=={'5','6'}
qa=json.loads((root/'QA/dem_design_mesh.json').read_text(encoding='utf8'))
dem=json.loads((root/'QA/dem.json').read_text(encoding='utf8'))
assert not qa['covered_samples']['design'] and qa['axis']==dem['axis']
for name,raw in [('Bitan_Weir.glb',glb),(design.name,design.read_bytes())]:
    if hashlib.sha256(raw).hexdigest()!=qa['sha256'][name]:
        raise ValueError('Recheck GLB and design DEM using check_dem_design.py: '+name)
assert fit['design_sha256']==qa['sha256'][design.name]
assert hashlib.sha256(terrain.read_bytes()).hexdigest()==fit['sha256']
with rasterio.open(terrain) as src, rasterio.open(design) as base:
    assert src.transform==base.transform and src.shape==base.shape
    assert src.crs.to_epsg()==3826 and list(src.bounds)==dem['clip_bounds']
    assert src.res==(5,5) and list(src.shape)==dem['shape'] and src.width==src.height
    assert list(src.xy(src.height//2,src.width//2))==dem['grid_center']
    heights=src.read(1).astype('<f4')
    assert np.isfinite(heights).all()
    grid=dict(axis=dem['axis'],size=src.width,spacing=src.res[0],first=src.xy(0,0),
              source=terrain.name,sha256=fit['sha256'],sections=fit['sections'],axisGuide=fit['tail_axis_yx_m'],
              tailwater={'stations':tail['stations'],'cases':tail['cases']})
    for xs in tail['stations'][-tail['extension_sections']:]:
        x,y=xs['line'][2]
        assert y>grid['axisGuide'][-1][0]
        grid['axisGuide'].append([y,x])
length=struct.unpack_from('<I',glb,12)[0]
data=json.loads(glb[20:20+length])
assert all('byteStride' not in v for v in data['bufferViews'])
assert all(a['componentType'] in (5121,5123,5125,5126) for a in data['accessors'])
assert all(len(m['primitives'])==1 for m in data['meshes'])
def enc(raw):return base64.b64encode(raw).decode('ascii')
for token,content in [('LICENSE',(assets/'THREE-LICENSE.txt').read_text(encoding='utf8')),
                      ('CORE',enc((assets/'three.core.min.js').read_bytes())),
                      ('THREE',enc((assets/'three.module.min.js').read_bytes())),
                      ('GLB',enc(glb)),
                      ('DEM_GRID',json.dumps(grid,separators=(',',':'))),
                      ('DEM_EL',enc(heights.tobytes())),
                      ('FALLBACK',enc((root/'views/09_Water_Overview.png').read_bytes()))]:
    html=html.replace('@@'+token+'@@',content)
assert '@@' not in html
# Keep older offline links working with the same self-contained viewer.
for filename in ('碧潭堰_互動檢視.html','碧潭堰_航拍對照.html'):
    (root/filename).write_text(html,encoding='utf8')
from split_views import build as build_views
build_views(html)
print(len(html),'characters')
