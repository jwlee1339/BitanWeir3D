"""Cut the native terrain below the exposed design surfaces, in metres.

The two DEMs have identical sample positions. The GLB retains the narrow slots,
steps and walls that cannot be represented as heights on a 5 m lattice.
"""
import json
from dataclasses import dataclass

import numpy as np
import rasterio as rio

import apron
import fishway


GAP = .05  # Display clearance below a finished face, not a construction tolerance.
LIMIT = 20.  # Outer limit of the assumed terrain tie-in, measured in plan.
ALLOWANCE = .15  # Limit the extra lowering beneath any active constraint.


@dataclass
class Strip:
    """Trapezoid with a linear longitudinal profile, in local plan coordinates."""
    zone: str
    left: float
    right: float
    start: float
    end: float
    high: float
    low: float
    end_right: float = None

    def corners(self):
        return np.array([[self.left, self.start], [self.right, self.start],
                         [self.end_right or self.right, self.end], [self.left, self.end]])

    def evaluate(self, x, y):
        yy = np.clip(y, self.start, self.end)
        t = (yy-self.start)/(self.end-self.start)
        edge = self.right + t*((self.end_right or self.right)-self.right)
        distance = np.hypot(y-yy, x-np.clip(x, self.left, edge))
        return distance, self.high + t*(self.low-self.high)


def surfaces():
    # D-102–105, D-113–116. Lower envelope of the sill and fixed spillway.
    # Keep the foundation and buried toe embedded. Treat the long FG-5 separately.
    profile = [(0, 11.50), (3, 11.50), (3.565, 10.15), (8.4, 10.15),
               (12, 8.15), (20, 8.15), (41, 6.60), (52, 6.60)]
    for (a, za), (b, zb) in zip(profile, profile[1:]):
        yield Strip('FG-5' if a >= 20 else '堰體', 191 if a >= 20 else 0, 201, a, b, za, zb)

    # D-117 plan and D-118 joint recess. Include the 0.8 m joints and closures.
    for zone, _, el, a, b, spans in apron.rows():
        yield Strip('護床塊 '+zone, spans[0][0], spans[-1][1], a, b, el, el)
    for x0, x1, a, b, _, el in apron.grout():
        yield Strip('護床填縫', x0, x1, a, b, el, el)
    for x0, x1 in [(2.5, 42.15), (157.4, 190.1)]:
        yield Strip('鼎塊支承', x0, x1, 20, 31.5, apron.POD_BASE, apron.POD_BASE)

    # D-110–112. Extend across divider walls so both sides of each turn clear.
    for name, (x, profile) in fishway.REACHES.items():
        for (a, za), (b, zb) in zip(profile, profile[1:]):
            yield Strip('魚道 '+name, x-.5, x+2.5, a, b, za, zb)
    yield Strip('魚道側出口', 201, 204, 51, 54, 4.44, 4.44)
    yield Strip('魚道側出口', 199.5, 201, 53, 53.30, 4.44, 4.44)
    yield Strip('魚道端牆', 204, 209, 0, .5, 11.33, 11.33)
    yield Strip('魚道端牆', 201, 206.5, 21.5, 22, 12.63, 12.63)
    yield Strip('魚道端牆', 203.5, 209, 42, 42.5, 8.86, 8.86)
    for (a, za), (b, zb) in zip(fishway.DECK, fishway.DECK[1:]):
        yield Strip('觀魚平台', 209, 209+fishway.deck_width(a), a, b,
                    za, zb, 209+fishway.deck_width(b))


def crossing_points(corners):
    """Intersect the footprint edges with every row, column and mesh diagonal."""
    points = [corners]
    for a, b in zip(corners, np.roll(corners, -1, axis=0)):
        for normal in [(1, 0), (0, 1), (1, 1)]:
            i, j = a @ normal, b @ normal
            if abs(i-j) < 1.e-10:
                continue
            lines = np.arange(np.ceil(min(i, j)), max(i, j))
            points.append(a + ((lines-i)/(j-i))[:, None]*(b-a))
    return np.concatenate(points)


def weights(uv, width):
    """Barycentric weights for Three.js PlaneGeometry, row index grows south."""
    ij = np.floor(uv).astype(int)
    a, b = (uv-ij).T
    p = ij[:, 1]*width + ij[:, 0]
    return (np.column_stack((p, p+1, p+width, p+width+1)),
            np.column_stack((np.maximum(1-a-b, 0), np.minimum(a, 1-b),
                             np.minimum(b, 1-a), np.maximum(a+b-1, 0))))


def condition(raw, info, root):
    p0, p1 = np.array(info['axis'])
    u, v = (p1-p0)/info['axis_length']
    # Local X across, Y downstream. Use the same rigid transform as the viewer.
    rotate = np.array([[u, -v], [v, u]])
    pitch = info['grid_size_m']
    origin = (np.array(raw.shape[::-1])-1)/2
    shift = origin + ((p0+p1)/2-info['grid_center'])*[1, -1]/pitch
    offset = np.array([108., 1.5])
    j, i = np.indices(raw.shape)
    uv = np.column_stack((i.ravel(), j.ravel()))
    xy = (uv-shift)*[pitch, -pitch] @ rotate + offset
    # Limit computations only. Every strip plus the tie-in must fit this crop.
    which = np.flatnonzero(np.all((xy >= [-25, -25]) & (xy <= [241, 80]), axis=1))
    x, y = xy[which].T
    base = raw.ravel().astype(float)
    cut = np.zeros_like(base)
    nearest = np.full_like(x, np.inf)
    controls = {}
    for s in surfaces():
        corners = s.corners()
        assert np.all((corners >= [0, 0]) & (corners <= [216, 55]))
        grid = (corners-offset) @ rotate.T * [1, -1]/pitch + shift
        r, el = s.evaluate(x, y)
        nearest = np.minimum(nearest, r)
        # Recover toward the bank over a finite band. A tighter transition at
        # the narrow fishway avoids carving away the adjacent viewing platform.
        slope = 1.0 if s.zone.startswith('魚道') else .65
        transition = np.clip((r-pitch)/(LIMIT-pitch), 0, 1)
        blend = 1 - transition**2*(3-2*transition)
        depth = (base[which] - (el-GAP+slope*r))*blend
        cut[which] = np.maximum(cut[which], depth)
        # The largest difference between two planes occurs at a vertex of
        # their intersection. Include lattice vertices strictly inside as well.
        pts = np.vstack((crossing_points(grid), uv[which[r < 1.e-9]]))
        local = (pts-shift)*[pitch, -pitch] @ rotate + offset
        _, z = s.evaluate(*local.T)
        controls.setdefault(s.zone, []).append(np.column_stack((pts, z)))

    # A narrow strip may cross a triangle without containing any of its nodes.
    # Allow a limited extra recess at inner corners. Otherwise even a tiny
    # intersection can force a steep outer bank down to the full floor level.
    # Taking the largest required lowering per node satisfies all constraints.
    extra = np.zeros_like(base)
    checks = {}
    for zone, pieces in controls.items():
        samples = np.concatenate(pieces)
        ids, w = weights(samples[:, :2], raw.shape[1])
        top = samples[:, 2]
        dz = (base-cut)[ids] - top[:, None] + GAP
        excess = np.maximum(0, np.sum(dz*w, axis=1))
        headroom = np.where(w > 1.e-10, np.maximum(dz+ALLOWANCE, 0), 0)
        fraction = excess/np.maximum(1.e-10, np.sum(headroom*w, axis=1))
        np.maximum.at(extra, ids, np.minimum(1, fraction[:, None])*headroom)
        checks[zone] = ids, w, top
    cut += extra

    # Recover from the final edge corrections across the surrounding grid.
    # Only propagate out from lowered nodes. Keep the original outer boundary.
    reach = np.clip((LIMIT-nearest)/(2*pitch), 0, 1)
    reach = reach*reach*(3-2*reach)
    for _ in range(3):
        z = (base-cut).reshape(raw.shape)
        candidate = np.where(cut.reshape(raw.shape) > 0, z, np.inf)
        for dx, dy in [(1,0), (0,1), (1,1), (1,-1)]:
            rise = .75*pitch*np.hypot(dx, dy)
            for sign in (-1, 1):
                edge = np.roll(candidate, (dx*sign, dy*sign), axis=(1,0)).ravel()[which]
                required = np.maximum(0, base[which]-edge-rise)
                cut[which] = np.maximum(cut[which], required*reach)
    # Round off isolated shoulders in the cut depth.
    c = cut.reshape(raw.shape)
    avg = sum(np.roll(c, d, axis=axis) for axis in (0, 1) for d in (-1, 1))/4
    fade = np.clip(np.minimum(nearest, LIMIT-nearest)/pitch, 0, 1)
    cut[which] += .5*fade*np.maximum(0, avg.ravel()[which]-cut[which])
    cut[cut < 1.e-5] = 0
    design = (base-cut).astype('float32').reshape(raw.shape)
    depth = raw-design
    changed = depth > 0
    assert np.all(depth >= 0) and np.any(changed)
    mask = np.zeros_like(base, dtype=bool)
    mask[which] = nearest < LIMIT
    assert np.array_equal(raw.ravel()[~mask], design.ravel()[~mask])
    zones = {}
    for zone, (ids, w, top) in checks.items():
        before = np.sum(base[ids]*w, axis=1)-top
        after = np.sum(design.ravel()[ids]*w, axis=1)-top
        assert after.max() <= -GAP+2.e-5, (zone, after.max())
        zones[zone] = dict(points=len(top), max_original_minus_control_m=round(float(before.max()), 4),
                           min_revised_clearance_m=round(float(-after.max()), 4))

    path = root/'Terrain/bitan_5m_inferred_3826.tif'
    with rio.open(path) as src:
        profile = src.profile.copy()
        assert np.array_equal(raw, src.read(1))
        peak = np.unravel_index(depth.argmax(), raw.shape)
        e, n = src.xy(*peak)
    for name, data, desc in [('design', design, 'Design overlay terrain EL (m)'),
                             ('cut', depth, 'Original minus overlay terrain (m)')]:
        out = path.with_name('bitan_5m_'+name+'.tif')
        with rio.open(out, 'w', **profile) as dst:
            dst.write(data, 1)
            dst.set_band_description(1, desc)
            dst.set_band_unit(1, 'm')
            dst.update_tags(SOURCE_FILE=path.name, SOURCE_SHA256=info['clip_sha256'],
                            CRS_STATUS='inferred', VERTICAL_DATUM='unknown', SURVEY_DATE='unknown',
                            PURPOSE='Design overlay only. Not surveyed bathymetry or earthwork quantities.',
                            DRAWINGS='A-003, D-101 to D-105, D-110 to D-118',
                            DISPLAY_GAP_M=str(GAP), TIE_IN_LIMIT_M=str(LIMIT))
        with rio.open(out) as dst:
            assert dst.transform == profile['transform'] and dst.crs == profile['crs']
            assert np.array_equal(data, dst.read(1))
    report = dict(original_sha256=info['clip_sha256'], grid_size_m=pitch,
                  cells=int(raw.size), changed=int(changed.sum()), unchanged=int((~changed).sum()),
                  outside_tie_in_changed=0, raised=0, tie_in_limit_m=LIMIT, clearance_m=GAP,
                  corner_allowance_m=ALLOWANCE,
                  peak=dict(E_m=float(e), N_m=float(n), raw_m=round(float(raw[peak]), 3),
                            revised_m=round(float(design[peak]), 3), cut_m=round(float(depth[peak]), 3)),
                  notes=['WP1–WP2 rigid alignment, vertical datum unverified.',
                         'Finished surface clearance and transition are display assumptions.',
                         'D-117 last rows take precedence over the conflicting profiles.',
                         'Tetrapod bases and platform outlines follow the provisional GLB.'],
                  zone_controls=zones)
    (root/'QA/dem_design.json').write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding='utf8')
    print('Cut cells:', report['changed'], 'peak:', report['peak'])
    return design
