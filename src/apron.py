"""Downstream protection. D-101, D-102, D-104, D-117 and D-118, metres.

Each row is an independent mesh. Select a linked island in edit mode to
inspect one block. The detail plan controls the final two rows by default.
"""
from math import sqrt

USE_SECTION_LEVELS = False
JOINT_RECESS = 0.50  # Typical sections C and D in D-118. General note gives 0.20.
POD_BASE = 6.00      # Approximate foundation of the reinstalled armour.


def rows():
    """Return zone, row number, top EL, y extents, and transverse block limits."""
    levels = (7.2, 7.0, 6.8, 6.6, 6.4, 6.2, 6.0) + (
        (6.2, 6.4) if USE_SECTION_LEVELS else (5.8, 6.0)
    )
    # Read upstream to downstream. Upper left of D-117 contains a closure
    # piece on row 8 between X 54.00 and 55.10.
    main = [(54.0 if i % 2 == 0 else 52.1, count, levels[i])
            for i, count in enumerate((24, 25, 24, 25, 24, 24, 23, 23, 22))]
    left = [(43.30, 5, 7.2), (42.15, 5, 7.0), (43.30, 4, 6.8),
            (42.15, 5, 6.6), (43.30, 5, 6.4), (42.15, 4, 6.2),
            (45.60, 3, 6.0), (46.75, 3, 6.0), (47.90, 2, 6.0),
            (49.05, 1, 6.0)]
    right = [(144.40, 6, 7.2), (145.55, 5, 7.2), (146.70, 5, 6.8),
             (145.55, 5, 6.8), (144.40, 6, 6.6), (147.85, 3, 6.6)]
    for zone, size, items in [('Core', 3., main), ('Left', 1.5, left), ('Right', 1.5, right)]:
        for i, (start, count, el) in enumerate(items):
            y = 20.8 + i * (size + .8)
            spans = []
            for j in range(count):
                x = start + j * (size + .8)
                x0 = max(54., x) if zone == 'Core' and i == 7 else x
                spans.append((round(x0, 4), round(x+size, 4)))
            yield zone, i+1, el, round(y, 4), round(y+size, 4), spans


def block_mesh(g, name, boxes, mat, bevel):
    verts, faces = [], []
    for x0, x1, y0, y1, z0, z1 in boxes:
        assert x0 < x1 and y0 < y1 and z0 < z1
        i = len(verts)
        verts.extend((x, y, z) for z in (z0, z1)
                     for x, y in ((x0,y0), (x1,y0), (x1,y1), (x0,y1)))
        faces.extend(((i+3, i+2, i+1, i), (i+4, i+5, i+6, i+7)))
        for j in range(4):
            a, b = j+i, (j+1)%4+i
            faces.append((a,b,b+4,a+4))
    return g.mesh(name, verts, faces, mat, bevel)


def grout():
    """Fill open strips around the staggered blocks without covering their tops."""
    # Merge the distinct row spacings with a sweep along the flow direction.
    strips = []
    prev = {}
    for zone, number, el, y0, y1, spans in rows():
        base = el-(y1-y0)
        x0, x1 = spans[0][0], spans[-1][1]
        a,b,z = prev.get(zone,(x0,x1,el))
        strips.append((round(y0-.8,4),y0,max(x0,a),min(x1,b),base,min(el,z),[]))
        strips.append((y0,y1,x0,x1,base,el,spans))
        prev[zone] = x0,x1,el
        if zone == 'Core' and number == 9:
            strips.append((y1,55.,x0,x1,base,el,[]))
    breaks = sorted({y for s in strips for y in s[:2]})
    for lo, hi in zip(breaks, breaks[1:]):
        bands = sorted(s[2:] for s in strips if s[0] <= lo and hi <= s[1])
        last = None
        for x0,x1,base,el,spans in bands:
            if last:
                end,floor,level = last
                if .001 < x0-end < 5.:
                    yield (end,x0,lo,hi,max(base,floor),min(el,level)-JOINT_RECESS)
            if spans:
                for (_, x), (xx, _) in zip(spans, spans[1:]):
                    yield (x,xx,lo,hi,base,el-JOINT_RECESS)
            else:
                yield (x0,x1,lo,hi,base,el-JOINT_RECESS)
            last = x1,base,el


def pod_shape():
    """One closed four-leg solid, inferred from the symbols and site views."""
    # Truncate a regular tetrahedron. Its hexagons become tapered legs.
    normals = [(0.,0.,1.), (0.,sqrt(8/9),-1/3),
               (-sqrt(2/3),-sqrt(2/9),-1/3), (sqrt(2/3),-sqrt(2/9),-1/3)]
    v, f, edges = [], [], {}
    for i, a in enumerate(normals):
        for j,b in enumerate(normals):
            if i != j:
                edges[i,j] = len(v)
                v.append(tuple(-.61*(2*x+y)/3 for x,y in zip(a,b)))
    for i,n in enumerate(normals):
        a,b,c = [j for j in range(4) if j != i]
        f.append((edges[i,a],edges[i,b],edges[i,c]))
        ring = [edges[pair] for pair in ((a,b),(b,a),(b,c),(c,b),(c,a),(a,c))]
        start = ring
        for distance,scale in ((.925,.685), (.962,.595)):
            end = []
            for idx in ring:
                end.append(len(v))
                v.append(tuple(distance*q+scale*(p-.61*q/3) for p,q in zip(v[idx],n)))
            for j in range(6):
                f.append((start[j-1],start[j],end[j],end[j-1]))
            start = end
        f.append(tuple(start))
    h = min(p[2] for p in v)
    return [(x,y,z-h) for x,y,z in v], f


def build(g):
    # Only a few dozen objects for all blocks. Edges stay editable as modifiers.
    for zone, row, el, y0, y1, spans in rows():
        size = round(y1-y0,1)
        boxes = [(x0,x1,y0,y1,el-size,el) for x0,x1 in spans]
        ob = block_mesh(g, f'Bed.{zone}.R{row:02d}.EL{el:.2f}', boxes,
                        'apron2' if zone == 'Core' else 'apron', .043)
        ob['top_EL_m'] = el
        ob['block_count'] = len(spans)
        ob['nominal_side_m'] = size
        ob['drawing'] = 'D-117 / D-118'
        if zone == 'Core' and row == 8:
            ob['closure_width_m'] = 1.10
        if zone == 'Core' and row in (8,9):
            ob['section_EL_m'] = (6.2,6.4)[row-8]
            ob['plan_EL_m'] = (5.8,6.0)[row-8]
    block_mesh(g,'Bed.Grout',grout(),'gravel',0.)['joint_recess_m'] = JOINT_RECESS
    form, faces = pod_shape()
    for side,x0,x1,seed,counts in [('Left',2.5,42.15,4.6,(19,19,19,19,19)),
                                   ('Right',157.4,190.1,158.6,(16,15,16,15,16))]:
        g.box(f'Bed.{side}.Support',x0,x1,20.,31.5,4.5,POD_BASE,'gravel',.035)
        vs, fs = [], []
        for i,count in enumerate(counts):
            offset = (-1.01 if side == 'Left' else 1.01)*(i % 2)
            for j in range(count):
                x, y = seed + offset + j*2.02, 21.60 + i*1.76
                k = len(vs)
                vs.extend((x+u,y+v,POD_BASE+w) for u,v,w in form)
                fs.extend(tuple(i0+k for i0 in face) for face in faces)
        ob = g.mesh(f'Bed.{side}.Tetrapods', vs, fs, 'tetra')
        ob['drawing'] = 'D-101 / D-105'
        ob['estimated_count'] = sum(counts)
        ob['assumption'] = 'Layout and shape inferred from plan symbols. Foundation EL assumed.'
