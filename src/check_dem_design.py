"""Check the visible GLB surfaces against the two triangle grids in dem_review.html."""
from pathlib import Path
import hashlib
import json
import struct

import numpy as np
import rasterio

ROOT = Path(__file__).resolve().parents[1]
STEP = .05  # Local XY sampling pitch in m, independent of DEM spacing.
EPS = .0001


def meshes():
    """Read the Blender export, including nested transforms, as X, downstream Y, EL."""
    raw = (ROOT / 'Bitan_Weir.glb').read_bytes()
    size, = struct.unpack_from('<I', raw, 12)
    doc = json.loads(raw[20:20 + size])

    def values(index):
        a = doc['accessors'][index]
        v = doc['bufferViews'][a['bufferView']]
        assert 'byteStride' not in v and 'sparse' not in a
        start = 28 + size + v.get('byteOffset', 0) + a.get('byteOffset', 0)
        count = a['count'] * {'SCALAR': 1, 'VEC3': 3}[a['type']]
        dtype = {5121: 'u1', 5123: '<u2', 5125: '<u4', 5126: '<f4'}[a['componentType']]
        return np.frombuffer(raw, dtype, count, start).reshape(-1, 3)

    def visit(index, parent):
        node = doc['nodes'][index]
        assert 'matrix' not in node
        x, y, z, w = node.get('rotation', (0, 0, 0, 1))
        skew = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]])
        pose = np.eye(4)
        pose[:3, :3] = (np.eye(3) + 2*(w*skew + skew @ skew)) * node.get('scale', 1)
        pose[:3, 3] = node.get('translation', 0)
        pose = parent @ pose
        if 'mesh' in node:
            p, = doc['meshes'][node['mesh']]['primitives']
            assert p.get('mode', 4) == 4
            vertices = values(p['attributes']['POSITION']) @ pose[:3, :3].T + pose[:3, 3]
            xyz = vertices[:, [0, 2, 1]] * [1, -1, 1]
            yield node['name'], xyz[values(p['indices'])]
        for child in node.get('children', []):
            yield from visit(child, pose)

    for index in doc['scenes'][0]['nodes']:
        yield from visit(index, np.eye(4))


def category(name):
    if name.startswith('Bed.'):
        return '.'.join(name.split('.')[:2]) if '.EL' in name else name
    if name.startswith(('Fish.Bedding.', 'Fish.Link.', 'Fish.Deck.')):
        return name
    if name.startswith(('Fish.Wall.', 'Fish.Turn.', 'Fish.Slot.')):
        return '.'.join(name.split('.')[:2])
    if name.endswith('.Body'):
        return name
    if name.endswith('.Cap'):
        return 'Piers'
    return None


def visible():
    """Top-down z-buffer. Other meshes hide covered points before selecting test surfaces."""
    x = np.arange(STEP/2, 216, STEP)
    y = np.arange(STEP/2, 55, STEP)
    top = np.full((len(y), len(x)), -np.inf)
    owner = np.zeros(top.shape, np.uint16)
    labels = [None]
    for name, tri in meshes():
        key = category(name)
        if key not in labels:
            labels.append(key)
        group = labels.index(key)
        normal = np.cross(tri[:, 1]-tri[:, 0], tri[:, 2]-tri[:, 0])
        tri = tri[normal[:, 2] > 1e-10]
        i, j = np.searchsorted(x, tri[:, :, 0].min(1)), np.searchsorted(x, tri[:, :, 0].max(1), 'right')
        k, l = np.searchsorted(y, tri[:, :, 1].min(1)), np.searchsorted(y, tri[:, :, 1].max(1), 'right')
        for t in np.flatnonzero((j > i) & (l > k)):
            a, b, c = tri[t]
            u, v = b-a, c-a
            rows, cols = slice(k[t], l[t]), slice(i[t], j[t])
            dx, dy = x[None, cols] - a[0], y[rows, None] - a[1]
            det = u[0]*v[1] - u[1]*v[0]
            s, r = (dx*v[1] - dy*v[0])/det, (dy*u[0] - dx*u[1])/det
            z = a[2] + s*u[2] + r*v[2]
            inside = (s >= -1e-9) & (r >= -1e-9) & (s+r <= 1+1e-9)
            higher = inside & (z > top[rows, cols])
            top[rows, cols][higher] = z[higher]
            owner[rows, cols][higher] = group
    for index, name in enumerate(labels[1:], 1):
        row, col = np.nonzero(owner == index)
        assert len(row), name
        yield name, x[col], y[row], top[row, col]


def sample(grid, col, row):
    """PlaneGeometry's diagonal joins the lower-left and upper-right corners."""
    i, j = np.floor(row).astype(int), np.floor(col).astype(int)
    assert i.min() >= 0 and j.min() >= 0 and i.max()+1 < len(grid) and j.max()+1 < grid.shape[1]
    u, v = col-j, row-i
    return np.where(u+v <= 1,
                    grid[i,j]*(1-u-v) + grid[i,j+1]*u + grid[i+1,j]*v,
                    grid[i+1,j+1]*(u+v-1) + grid[i,j+1]*(1-v) + grid[i+1,j]*(1-u))


def main():
    qa = ROOT / 'QA'
    a, b = np.array(json.loads((qa / 'dem.json').read_text(encoding='utf8'))['axis'])
    ux, uy = (b-a)/np.linalg.norm(b-a)
    east, north = (a+b)/2
    grids, inputs = {}, [ROOT / 'Bitan_Weir.glb']
    for key, suffix in [('raw', 'inferred_3826'), ('design', 'design')]:
        path = ROOT / 'Terrain' / f'bitan_5m_{suffix}.tif'
        inputs.append(path)
        with rasterio.open(path) as src:
            if grids:
                assert src.transform == transform and src.shape == grids['raw'].shape and src.crs == crs
            transform, crs = src.transform, src.crs
            grids[key] = src.read(1)
            assert np.isfinite(grids[key]).all()
    result = dict(sample_step_m=STEP, tolerance_m=EPS, method='Topmost GLB face at local XY cell '
                  'centres vs Three.js terrain triangles. Positive clearance means terrain below '
                  'surface. Excludes buried faces and features between samples.', surfaces={})
    result['sha256'] = {p.name: hashlib.sha256(p.read_bytes()).hexdigest() for p in inputs}
    result['axis'] = [a.tolist(), b.tolist()]
    total = dict.fromkeys(grids, 0)
    for name, x, y, top in visible():
        e = east + (x-108)*ux - (y-1.5)*uy
        n = north + (x-108)*uy + (y-1.5)*ux
        col, row = ~transform * (e, n)
        entry = result['surfaces'][name] = dict(samples=len(x))
        for key, grid in grids.items():
            gap = top - sample(grid, col-.5, row-.5)
            m = gap.argmin()
            count = int(np.count_nonzero(gap < -EPS))
            total[key] += count
            entry[key] = dict(covered=count, min_clearance_m=round(float(gap[m]), 5),
                              worst_local_xy_m=[round(float(v[m]), 3) for v in (x, y)])
    assert len(result['surfaces']) == 35, 'Check surface selection after GLB layout changes'
    result.update(covered_samples=total, samples=sum(v['samples'] for v in result['surfaces'].values()))
    (qa / 'dem_design_mesh.json').write_text(json.dumps(result, indent=2) + '\n', encoding='utf8')
    print(result['samples'], 'samples, covered:', total)
    if total['design']:
        raise SystemExit('Terrain crosses GLB surfaces. See QA/dem_design_mesh.json')


if __name__ == '__main__':
    main()
