"""Check saved Blender and GLB versions. Use --refresh to run the skill inventory first."""
from pathlib import Path
import argparse
import csv
import hashlib
import json
import math
import struct
import subprocess
import tempfile

root = Path(__file__).resolve().parents[1]
qa = root/'QA'
skill = Path.home()/'.codex/skills/dam-weir-3d-builder/scripts/inventory.py'
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--refresh', action='store_true')
parser.add_argument('--blender', default='D:/AI/blender-5.3.1-windows-x64/blender.exe')
opts = parser.parse_args()
files = {ext: root/('Bitan_Weir.'+ext) for ext in ('blend','glb')}
digest = {k:hashlib.sha256(v.read_bytes()).hexdigest() for k,v in files.items()}

def inventory(ext):
    dest = qa/f'inventory_{ext}.json'
    if opts.refresh:
        with tempfile.TemporaryDirectory(dir=qa) as folder:
            out = Path(folder)/dest.name
            subprocess.run([opts.blender,'-b','--factory-startup','--python-exit-code','1',
                            '-P',str(skill),'--',str(files[ext]),str(out)], check=True)
            data = json.loads(out.read_text(encoding='utf8'))
            data['sha256'] = digest[ext]
            dest.write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf8')
    data = json.loads(dest.read_text(encoding='utf8'))
    assert digest[ext] == data['sha256'], f'{ext} changed. Run check.py --refresh.'
    assert data['units']=='METRIC' and data['scale']==1
    return {x['name']:x for x in data['objects']}

blend, glb = map(inventory,files)
audit = json.loads((qa/'geometry.json').read_text(encoding='utf8'))
assert not audit['non_manifold_or_reversed'] and audit['outlet_clear_rays']==87
assert {(p['id'],p['degrees']) for p in audit['poses']} == {
    (f'FG-{i}',a) for i in range(1,6) for a in range(0,61,5)}
assert glb.keys()=={n for n,o in blend.items() if o['type'] in ('MESH','EMPTY') and n!='Studio.Floor'}
delta = 0
for name, ob in glb.items():
    ref = blend[name]
    assert (ob['type'],ob['parent'])==(ref['type'],ref['parent']),name
    for p,q in zip([ob['origin']]+ob['bounds'],[ref['origin']]+ref['bounds'],strict=True):
        delta = max(delta,*(abs(a-b) for a,b in zip(p,q,strict=True)))
assert delta<.001,delta

raw = files['glb'].read_bytes()
magic,version,total,size,kind = struct.unpack_from('<4sIII4s',raw)
assert (magic,version,total,kind)==(b'glTF',2,len(raw),b'JSON')
doc = json.loads(raw[20:20+size])
assert len(doc['nodes'])==len(glb)
assert {o['name'] for o in doc['nodes']}==glb.keys()
assert len(doc['meshes'])==audit['mesh_count']
def values(i):
    acc=doc['accessors'][i]
    view=doc['bufferViews'][acc['bufferView']]
    assert 'byteStride' not in view
    start=28+size+view.get('byteOffset',0)+acc.get('byteOffset',0)
    count=acc['count']*{'SCALAR':1,'VEC3':3}[acc['type']]
    code={5121:'B',5123:'H',5125:'I',5126:'f'}[acc['componentType']]
    return struct.unpack_from(f'<{count}{code}',raw,start)
triangles=0
for mesh in doc['meshes']:
    p,=mesh['primitives']
    attr=p['attributes']
    xyz=values(attr['POSITION'])
    normals=values(attr['NORMAL'])
    assert len(normals)==len(xyz) and all(map(math.isfinite,xyz+normals))
    idx=values(p['indices'])
    assert p.get('mode',4)==4 and len(idx)%3==0 and max(idx)<len(xyz)//3
    triangles+=len(idx)//3
assert triangles==audit['triangles']
with (qa/'objects.csv').open('w',newline='',encoding='utf-8-sig') as f:
    w=csv.writer(f)
    w.writerow(['name','type','part','drawing','parent','material','X_min_m','X_max_m',
                'Y_min_m','Y_max_m','EL_min_m','EL_max_m'])
    for o in sorted(doc['nodes'],key=lambda o:o['name']):
        obj=glb[o['name']]
        info=o['extras']
        mat=''
        if 'mesh' in o:
            m=doc['meshes'][o['mesh']]['primitives'][0]['material']
            mat=doc['materials'][m]['name']
        bounds=obj['bounds'] or [[v,v] for v in obj['origin']]
        w.writerow([o['name'],obj['type'],info['part'],info['drawing'],obj['parent'] or '',mat,
                    *(round(x,5) for pair in bounds for x in pair)])
report=dict(sha256=digest,objects=len(glb),meshes=len(doc['meshes']),triangles=triangles,
            max_origin_or_bounds_difference_m=delta,poses=len(audit['poses']),
            outlet_clear_rays=audit['outlet_clear_rays'])
(qa/'checks.json').write_text(json.dumps(report,indent=2),encoding='utf8')
print('PASS', report)
