"""Fit the P02 channel profiles on the native grid, independently on each side of the weir."""
import hashlib
import json
from pathlib import Path

import h5py
import numpy as np
import rasterio

from check_dem_xs import SECTIONS, read_section, verified_results
from condition_dem import weights

ROOT = Path(__file__).resolve().parents[1]
BASE = ROOT / 'Terrain/bitan_5m_design.tif'
OUT = BASE.with_name('bitan_5m_channel.tif')


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def smooth(t):
    s = np.clip(t, 0, 1)
    return s*s*(3-2*s)


class Profile:
    """Straight P02 section in local coordinates. Preserve its surveyed point order."""
    def __init__(self, x, y, z, limit):
        assert np.all(np.diff(x) > 0)
        # These four polylines are straight to sub-millimetre precision.
        self.slope, self.intercept = np.polyfit(x, y, 1)
        assert np.max(np.abs(self.y(x)-y)) < .001
        k = z.argmin()
        self.x, self.z = x, z
        self.core = x[k]
        # Trace outwards from the thalweg to the low-bank shoulders. Do not
        # warp the floodplain into the low-flow channel at the next section.
        l = np.where(z[:k] >= limit)[0][-1]
        r = np.where(z[k:] >= limit)[0][0]+k
        self.left = np.interp(limit, z[[l+1,l]], x[[l+1,l]])
        self.right = np.interp(limit, z[[r-1,r]], x[[r-1,r]])

    def y(self, x):
        return self.intercept+self.slope*x

    def sample(self, w):
        x = self.core+w*np.where(w < 0, self.core-self.left, self.right-self.core)
        return np.interp(x, self.x, self.z)


def fit(a, b, x, y):
    """Invert a ruled strip between two oblique sections, split at both minima."""
    lo, hi = np.zeros_like(x), np.ones_like(x)
    def at(t):
        center = a.core+(b.core-a.core)*t
        left = a.left+(b.left-a.left)*t
        right = a.right+(b.right-a.right)*t
        w = np.clip((x-center)/np.where(x < center, center-left, right-center), -1, 1)
        ax = a.core+w*np.where(w < 0, a.core-a.left, a.right-a.core)
        bx = b.core+w*np.where(w < 0, b.core-b.left, b.right-b.core)
        return (1-t)*a.y(ax)+t*b.y(bx), w, np.minimum(x-left, right-x)
    for _ in range(21):
        mid = (lo+hi)/2
        below = at(mid)[0] < y
        lo, hi = np.where(below, mid, lo), np.where(below, hi, mid)
    t = (lo+hi)/2
    _, w, margin = at(t)
    return (1-t)*a.sample(w)+t*b.sample(w), smooth(margin/9)


def build():
    info = json.loads((ROOT/'QA/dem.json').read_text(encoding='utf8'))
    qa = json.loads((ROOT/'QA/dem_design_mesh.json').read_text(encoding='utf8'))
    assert digest(BASE) == qa['sha256'][BASE.name]
    a, b = np.array(info['axis'])
    u, v = (b-a)/np.linalg.norm(b-a)
    rot = np.array([[u, -v], [v, u]])
    def local(xy):
        return (xy-(a+b)/2) @ rot + [108, 1.5]
    with rasterio.open(BASE) as src:
        raw, profile = src.read(1), src.profile.copy()
        origin = np.array(src.xy(0, 0))
        assert src.res == (5, 5) and src.crs.to_epsg() == 3826
    def sample(xy, raster):
        p = (xy-[108, 1.5]) @ rot.T + (a+b)/2
        ii, ww = weights((p-origin)/[5, -5], raw.shape[1])
        return (raster.ravel()[ii]*ww).sum(axis=1)
    j, i = np.indices(raw.shape)
    xy = local(origin+np.column_stack([5*i.ravel(), -5*j.ravel()]))
    original = raw.ravel().astype(float)
    bed = original.copy()
    controls = {}
    hdf = verified_results()
    with h5py.File(hdf) as f:
        assert f.attrs['Units System'] == b'SI Units'
        xs = f['Geometry/Cross Sections']
        for rs in SECTIONS:
            pts, chain, st, z, banks, _ = read_section(xs, rs)
            s = np.r_[banks[0], st[(st > banks[0]) & (st < banks[1])], banks[1]]
            line = local(np.column_stack([np.interp(s, chain, val) for val in pts.T]))
            controls[rs] = Profile(*line.T, np.interp(s, st, z), 14.5 if rs in ('6092','5691') else 7.6)
    far, near, low, end = controls.values()
    # Interpolate to the approach but never fill the protected design recess.
    sel = (xy[:,1] < -6) & (xy[:,1] > -490)
    x, y = xy[sel].T
    z, w = fit(far, near, x, y)
    w *= smooth((y-far.y(x)+35)/35)*smooth((-y-6)/7)
    w *= smooth((16.5-original[sel])/2.5)
    # Retain part of the native relief away from the two controls, with
    # diminishing weight towards the lowest part of the interpolated bed.
    interior = smooth((y-far.y(x))/75)*smooth((near.y(x)-y)/75)
    w *= 1-interior*(.10+.24*smooth((z-11.45)/.85))
    # Approach towards the sill. Preserve the design cut at the final cells.
    z += (11.38-z)*smooth((y-near.y(x))/19)
    proposed = original[sel]+(z-original[sel])*w
    bed[sel] = np.where(y > -15, np.minimum(original[sel], proposed), proposed)

    # The first natural section is ~72 m beyond the last apron row.
    # Assumed receiving pool under the central four bays, not a measured section.
    outlet = Profile(np.array([34.,45,50,65,97,126,145,151,163]),
                     np.full(9, 62.), np.array([7.8,5.65,4.98,4.76,4.62,4.76,4.98,5.65,7.8]), 7.6)
    sel = (xy[:,1] >= 51) & (xy[:,1] < 595)
    x, y = xy[sel].T
    z1, w1 = fit(outlet, low, x, y)
    # Between downstream sections, let the low part of the DEM guide the bend.
    # Estimate its centroid over 50 m bands, bound the displacement, and fade
    # it out at each oblique P02 line so the two surveyed profiles remain fixed.
    stations = np.arange(125, 556, 10)
    mass = np.clip(6.3-original[sel], 0, 1.2)*((x > -15) & (x < 185))
    centers = np.array([np.average(x, weights=mass*np.maximum(0, 1-abs(y-s)/25))
                        for s in stations])
    t = np.clip((y-low.y(x))/(end.y(x)-low.y(x)), 0, 1)
    nominal = low.core+(end.core-low.core)*t
    interior = smooth(t/.31)*smooth((1-t)/.31)
    bend = interior*np.clip(.78*(np.interp(y, stations, centers)-nominal), -26, 26)
    z2, w2 = fit(low, end, x-bend, y)
    w2 *= 1-.29*interior
    z = np.where(y < low.y(x), z1, z2)
    w = np.where(y < low.y(x), w1, w2)
    w *= smooth((end.y(x)+35-y)/35)*smooth((y-51)/4)
    w *= smooth((10-original[sel])/2)
    proposed = original[sel]+w*(z-original[sel])
    # Right-bank regulating gate to the receiving pool, behind the gravel bar.
    # Only the position and shape are inferred, not a measured flow split.
    tx = np.clip((196-x)/60, 0, 1)
    lateral = 59+15*tx+5*np.sin(tx*np.pi)
    d = np.hypot(x-(196-60*tx), y-lateral)
    side = 4.72+.045*d+.030*np.maximum(0, d-5)**2
    proposed -= np.maximum(0, proposed-side)*smooth((y-51)/4)*smooth((18-d)/6)
    bed[sel] = np.where(y < 69, np.minimum(original[sel], proposed), proposed)
    # Guide the water texture along the fitted valley rather than across banks.
    axis = [[62, 97], [low.y(low.core), low.core]]
    for s in range(150, 510, 20):
        idx = np.argmin(abs(stations-s))
        fraction = (s-axis[1][0])/(end.y(end.core)-axis[1][0])
        nominal = low.core+(end.core-low.core)*fraction
        d = np.clip(.78*(centers[idx]-nominal), -26, 26)
        axis.append([s, round(float(nominal+d*smooth(fraction/.31)*smooth((1-fraction)/.31)), 2)])
    axis.append([end.y(end.core), end.core])
    result = bed.reshape(raw.shape).astype('float32')
    assert np.isfinite(result).all()
    assert np.array_equal(raw.ravel()[(xy[:,1]>=-6)&(xy[:,1]<=51)],
                          result.ravel()[(xy[:,1]>=-6)&(xy[:,1]<=51)])
    # No fill can affect a design triangle. Its longest edge is 5*sqrt(2) m.
    raised = result.ravel() > raw.ravel()
    assert not np.any(raised & (xy[:,1] >= -8) & (xy[:,1] <= 63))
    report = {}
    for key, sec in controls.items():
        x = np.arange(sec.left, sec.right, .5)
        z = np.interp(x, sec.x, sec.z)
        channel = z < (13.0 if sec in (far, near) else 6.25)
        line = np.column_stack([x, sec.y(x)])
        def mae(grid):
            return round(float(np.mean(np.abs(sample(line, grid)[channel]-z[channel]))), 3)
        report[key] = dict(low_xyz_m=np.round([sec.core, sec.y(sec.core), min(sec.z)], 4).tolist(),
                           gradient=float(sec.slope), intercept_m=float(sec.intercept),
                           design_mae_m=mae(raw), channel_mae_m=mae(result),
                           mesh_min_m=round(float(min(sample(line, result))), 3))
    with rasterio.open(OUT, 'w', **profile) as dst:
        dst.write(result, 1)
        dst.set_band_description(1, 'P02 section-fitted terrain EL (m), illustrative')
        dst.set_band_unit(1, 'm')
        dst.update_tags(SOURCE_FILE=BASE.name, SOURCE_SHA256=digest(BASE), CRS_STATUS='inferred',
                         VERTICAL_DATUM='unknown', SECTIONS='TE1.p02.hdf N Reach 1: 6092 5691 5532 5131',
                         PURPOSE='Display only. Interpolated bed and assumed local tie-ins.')
    with rasterio.open(OUT) as dst:
        assert np.array_equal(result, dst.read(1)) and dst.transform == profile['transform']
    stats = dict(terrain=OUT.name, sha256=digest(OUT), design_sha256=digest(BASE),
                 sections=report, tail_axis_yx_m=axis,
                 cut_cells=int(np.sum(result < raw)), fill_cells=int(raised.sum()),
                 max_cut_m=round(float((raw-result).max()), 3), max_fill_m=round(float((result-raw).max()), 3),
                 notes=['5 m triangular mesh; vertical datum unverified. Not surveyed bathymetry.',
                        'MAE sampled every 0.5 local X m on profile below EL 13.0 upstream, 6.25 downstream.',
                        'Assumed approach, apron outlet and right bank confluence. No fill over the design.'])
    (ROOT/'QA/channel.json').write_text(json.dumps(stats, indent=2)+'\n', encoding='utf8')
    print(json.dumps(stats, ensure_ascii=False))


if __name__ == '__main__':
    build()
