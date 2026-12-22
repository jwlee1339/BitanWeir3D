"""Compare native 5 m DEM cells against the four P02 cross sections, read-only."""

import csv
import hashlib
import os
from pathlib import Path

import h5py
import matplotlib
import numpy as np
import rasterio
from rasterio.windows import Window

matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib import font_manager
from matplotlib.lines import Line2D
from matplotlib.patches import Patch


ROOT = Path(__file__).resolve().parents[2]
P02 = ROOT / "15_P02_GW40_FD_LPI"
DEM = ROOT / "參考資料/dansuie_5m.tif"
QA = ROOT / "Bitan3D/QA"
SECTIONS = {"6092": "上游入口", "5691": "近堰上游", "5532": "近堰下游", "5131": "下游出口"}


def verified_results():
    path = P02 / "TE1.p02.hdf"
    with (P02 / "SHA256.csv").open(encoding="utf-8-sig") as f:
        row = next(r for r in csv.DictReader(f) if r["Path"] == path.name)
    with path.open("rb") as f:
        digest = hashlib.file_digest(f, "sha256").hexdigest()
    if path.stat().st_size != int(row["Bytes"]) or digest.lower() != row["SHA256"].lower():
        raise ValueError(f"HDF differs from manifest: {path}")
    return path


def read_section(xs, rs):
    attrs = xs["Attributes"][:]
    i, = [i for i, rec in enumerate(attrs)
          if tuple(rec[k].strip() for k in ("River", "Reach", "RS")) == (b"N", b"Reach 1", rs.encode())]
    p, n, _, parts = xs["Polyline Info"][i]
    s, m = xs["Station Elevation Info"][i]
    xy = xs["Polyline Points"][p:p+n]
    # RS 6092 repeats one vertex. Remove only exact, consecutive duplicates.
    xy = xy[np.r_[True, np.any(np.diff(xy, axis=0) != 0, axis=1)]]
    station, z = xs["Station Elevation Values"][s:s+m].astype(float).T
    banks = np.array([attrs[i]["Left Bank"], attrs[i]["Right Bank"]], dtype=float)
    # A polyline can include extra vertices. Match by length from its first
    # point, never by row number. Require all surveyed stations to coincide
    # with vertices to within a millimetre in this specific dataset.
    chain = station[0] + np.r_[0, np.cumsum(np.linalg.norm(np.diff(xy, axis=0), axis=1))]
    mismatch = np.abs(station[:, None] - chain).min(axis=1).max()
    if (parts != 1 or np.any(np.diff(station) <= 0) or np.any(np.diff(chain) <= 0)
            or not station[0] < banks[0] < banks[1] < station[-1]
            or mismatch > .001 or abs(chain[-1] - station[-1]) > .001):
        raise ValueError(f"Review station mapping at RS {rs}")
    return xy, chain, station, z, banks, mismatch


def compare(dem, xs, rs):
    xy, chain, station, z, banks, mismatch = read_section(xs, rs)
    # Break the profile at every pixel edge, HEC-RAS station and bank.
    # Keep each intersected cell's original value; integrate by transect width.
    pixel_xy = np.column_stack((~dem.transform) * tuple(xy.T))
    cuts = [station, banks]
    for j, axis in enumerate(pixel_xy.T):
        if np.any(np.diff(axis) == 0) or not (np.all(np.diff(axis) > 0) or np.all(np.diff(axis) < 0)):
            raise ValueError(f"Axis {j} of RS {rs} is not monotonic")
        direction = 1 if axis[-1] > axis[0] else -1
        edges = np.arange(np.floor(axis.min()) + 1, axis.max())
        cuts.append(np.interp(edges, axis[::direction], chain[::direction]))
    cuts = np.unique(np.clip(np.concatenate(cuts), station[0], station[-1]))
    mid = (cuts[1:] + cuts[:-1]) / 2
    col, row = [np.floor(np.interp(mid, chain, axis)).astype(int) for axis in pixel_xy.T]
    if min(row) < 0 or min(col) < 0 or max(row) >= dem.height or max(col) >= dem.width:
        raise ValueError(f"Missing coverage at RS {rs}")
    rect = Window(col.min(), row.min(), np.ptp(col)+1, np.ptp(row)+1)
    raster = dem.read(1, window=rect, masked=True)
    values = raster[row-row.min(), col-col.min()].astype(float).filled(np.nan)
    if not np.all(np.isfinite(values) & (values > -100) & (values < 500)):
        raise ValueError(f"Potential nodata at RS {rs}")
    reference = np.interp(cuts, station, z)
    d0, d1 = values - reference[:-1], values - reference[1:]
    signed = (d0+d1)/2
    absolute = (np.abs(d0)+np.abs(d1))/2
    # Split the area at the crossing if the difference changes sign.
    cross = d0*d1 < 0
    absolute[cross] = (d0[cross]**2 + d1[cross]**2)/(2*np.abs(d0[cross]-d1[cross]))
    main = (mid >= banks[0]) & (mid <= banks[1])
    dz = np.diff(cuts)
    assert np.isclose(dz[main].sum(), banks[1] - banks[0])
    in_channel = (cuts >= banks[0]) & (cuts <= banks[1])
    ras_index = np.argmin(np.where(in_channel, reference, np.inf))
    ras_min = reference[ras_index]
    dem_min = values[main].min()
    low = np.flatnonzero(main & (values == dem_min))
    first_end = low[np.where(np.diff(low) > 1)[0][0]] if np.any(np.diff(low) > 1) else low[-1]
    detail = {
        "RS": rs, "位置": SECTIONS[rs],
        "首點_E_m": xy[0, 0], "首點_N_m": xy[0, 1], "末點_E_m": xy[-1, 0], "末點_N_m": xy[-1, 1],
        "斷面全長_m": station[-1] - station[0], "樁距對應最大偏差_m": mismatch,
        "左岸樁距_m": banks[0], "右岸樁距_m": banks[1],
        "主槽經過像元數": len(set(zip(row[main], col[main]))),
        "主槽最低_DEM_m": dem_min, "主槽最低_P02_m": ras_min,
        "DEM最低首段起樁_m": cuts[low[0]], "DEM最低首段終樁_m": cuts[first_end+1],
        "P02最低首樁_m": cuts[ras_index],
        "兩最低值相減_DEM減P02_m": dem_min-ras_min,
    }
    for label, mask in (("主槽", main), ("主槽外", ~main)):
        detail[label+"平均差_DEM減P02_m"] = np.average(signed[mask], weights=dz[mask])
        detail[label+"平均絕對差_m"] = np.average(absolute[mask], weights=dz[mask])
    detail["DEM平面基準假設"] = "EPSG:3826"
    detail["垂直基準"] = "待確認"
    return detail, station, z, banks, cuts, values


def chart(results):
    font = Path(os.getenv("WINDIR", "C:/Windows")) / "Fonts/msjh.ttc"
    if font.exists():
        font_manager.fontManager.addfont(str(font))
        plt.rcParams["font.family"] = font_manager.FontProperties(fname=str(font)).get_name()
    else:
        plt.rcParams["font.family"] = ["Noto Sans CJK TC", "sans-serif"]
    ink, muted, blue, rust, tint = "#153346", "#466174", "#006d79", "#b64918", "#e3f4f2"
    fig, axes = plt.subplots(2, 2, figsize=(15, 9.2), facecolor="white")
    fig.subplots_adjust(left=.068, right=.977, top=.79, bottom=.195, wspace=.145, hspace=.56)
    fig.text(.047, .936, "碧潭堰上下游　｜　5 m DEM 與一維斷面高程", color=ink, fontsize=23, weight="bold")
    fig.text(.048, .890, "新店溪　N / Reach 1　　由上游往下游排列，各圖從左岸讀至右岸", color=muted, fontsize=12)
    fig.legend(handles=[
        Line2D([0],[0],color=blue,lw=2.5,label="P02 斷面"),
        Line2D([0],[0],color=rust,lw=2.5,label="5 m DEM"),
        Patch(facecolor=tint,edgecolor="#9dc7c4",label="P02 主槽")],
        loc="upper right",bbox_to_anchor=(.981,.955),ncol=3,frameon=False,fontsize=11,labelcolor=ink)
    for ax, (r, sta, z, (left, right), cuts, values) in zip(axes.flat, results):
        ax.set_title(f"RS {r['RS']}　{r['位置']}",loc="left",fontsize=14,color=ink,weight="bold",pad=12)
        ax.set_title(f"主槽平均差 {r['主槽平均差_DEM減P02_m']:+.2f} m　｜　平均絕對差 {r['主槽平均絕對差_m']:.2f} m",
                     loc="right",fontsize=10.8,color=muted,pad=12)
        ax.axvspan(left,right,color=tint,zorder=0)
        ax.set_axisbelow(True)
        ax.grid(axis="y",color="#d6e0e4",lw=.75)
        ax.plot(sta,z,color=blue,lw=2.1)
        ax.stairs(values,cuts,color=rust,baseline=None,lw=1.75)
        ax.set_xlim(sta[0],sta[-1])
        ax.set_ylim((8,34) if r["RS"] in ("6092","5691") else (2,28))
        ax.set_xlabel("斷面樁距（m）",color=muted,fontsize=10.5,labelpad=5)
        ax.set_ylabel("高程（m）",color=muted,fontsize=10.5)
        for side in ["top","right"]:
            ax.spines[side].set_visible(False)
        for side in ["bottom","left"]:
            ax.spines[side].set_color("#bdcfd5")
        ax.tick_params(axis="both",length=3,colors=muted,labelsize=9.5)
    notes = [
        "主槽平均差為 DEM 減 P02，按橫向長度加權。階梯線保留各像元原值。主槽界線採 HEC-RAS 左、右岸樁距。",
        "依斷面折線累距定位，橫軸範圍隨斷面長度變動。DEM 暫按 EPSG:3826 套合，測期與垂直基準待查，差值不能直接解讀為沖淤量。",
        "資料來源　參考資料 / dansuie_5m.tif　　15_P02_GW40_FD_LPI / TE1.p02.hdf　　Geometry / Cross Sections",
    ]
    for k,note in enumerate(notes):
        fig.text(.048,.104-.035*k,note,fontsize=10.8 if k<2 else 9.5,color=muted)
    fig.savefig(QA / "dem_sections.png", dpi=144)
    plt.close(fig)


def main():
    QA.mkdir(exist_ok=True)
    with h5py.File(verified_results(), "r") as hdf, rasterio.open(DEM) as dem:
        assert hdf.attrs["Units System"] == b"SI Units"
        assert dem.res == (5, 5) and dem.count == 1
        if dem.crs and dem.crs.to_epsg() != 3826:
            raise ValueError("Verify DEM projection before comparing")
        sections = hdf["Geometry/Cross Sections"]
        results = [compare(dem, sections, rs) for rs in SECTIONS]
    with (QA / "dem_sections.csv").open("w", encoding="utf-8-sig", newline="") as out:
        writer = csv.DictWriter(out, fieldnames=results[0][0].keys())
        writer.writeheader()
        for row, *_ in results:
            writer.writerow({k: round(v, 6) if isinstance(v, (float, np.floating)) else v for k, v in row.items()})
    chart(results)


if __name__ == "__main__":
    main()
