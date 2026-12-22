"""Draw the Bitan reach, preserving original pixel centres and section vertices."""
from pathlib import Path
import h5py
import numpy as np
import rasterio
import matplotlib as mpl
mpl.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.font_manager import FontProperties
from matplotlib.patches import Rectangle, Polygon
import matplotlib.patheffects as pe
from matplotlib.ticker import FormatStrFormatter
from scipy.ndimage import gaussian_filter

ROOT = Path(__file__).resolve().parents[2]
WP = np.array([[303976.5604, 2761588.4085], [304181.5214, 2761645.7347]])
C = np.array([304080, 2761620])
EXTENT = (303377.5, 304782.5, 2760917.5, 2762322.5)
INK, MUTED, RED, LINE = '#192f3b', '#52656a', '#b43c18', '#283760'
regular = FontProperties(fname='C:/Windows/Fonts/msjh.ttc')
bold = FontProperties(fname='C:/Windows/Fonts/msjhbd.ttc')


def sections():
    result = {}
    with h5py.File(ROOT / '15_P02_GW40_FD_LPI' / 'TE1.p02.hdf', 'r') as ras:
        xs = ras['Geometry/Cross Sections']
        for i, row in enumerate(xs['Attributes'][:]):
            river, reach, rs = (row[k].strip() for k in ('River', 'Reach', 'RS'))
            if (river, reach) == (b'N', b'Reach 1') and rs in (b'6092', b'5691', b'5532', b'5131'):
                start, n, _, parts = xs['Polyline Info'][i]
                assert parts == 1
                result[int(rs)] = xs['Polyline Points'][start:start+n]
    assert len(result) == 4
    return result


def terrain():
    with rasterio.open(ROOT / '參考資料' / 'dansuie_5m.tif') as ds:
        x0, x1, y0, y1 = EXTENT
        w = ds.window(x0, y0, x1, y1)
        z = ds.read(1, window=w)
        assert ds.res == (5, 5) and z.shape == (281, 281)
        assert ds.xy(w.row_off + 140, w.col_off + 140) == tuple(C)
        assert np.isfinite(z).all() and z.min() > 0
    return z


def plot():
    z = terrain()
    xs = sections()
    fig = plt.figure(figsize=(12, 10), dpi=165, facecolor='#f9faf7')
    ax = fig.add_axes([.092, .115, .635, .762])
    def caption(x, y, s, size=11, color=INK, heavy=False):
        fig.text(x, y, s, fontproperties=bold if heavy else regular, fontsize=size,
                 color=color, va='center')

    caption(.091, .949, '碧潭堰周邊地形與河道斷面', 22, heavy=True)
    caption(.093, .902, '新店溪   /   5 m 數值高程模型     ·     281 × 281 格     ·     HEC-RAS   N / Reach 1', 11, MUTED)
    levels = [0, 5, 10, 12.5, 15, 18, 20, 22, 25, 30, 40, 60, 90, 130, 170]
    colors = ['#515949', '#747d5a', '#919f6a', '#b0b975', '#c6ce8d', '#d8d8a2',
              '#e9e0b1', '#f2e7c6', '#e8cca4', '#d9ad81', '#c38a5f', '#a96545',
              '#8a5645', '#623f3b']
    cmap = mpl.colors.ListedColormap(colors)
    rgb = cmap(mpl.colors.BoundaryNorm(levels, len(colors))(z))[..., :3]
    relief = mpl.colors.LightSource(azdeg=315, altdeg=40).hillshade(
        gaussian_filter(z, .65), dx=5, dy=5)
    rgb = np.clip(rgb * (.62 + .56 * relief[..., None]), 0, 1)
    ax.imshow(rgb, extent=EXTENT, origin='upper', interpolation='none')
    ax.contour(np.arange(303380, 304781, 5), np.arange(2762320, 2760919, -5), z,
               levels=np.arange(25, 170, 25), colors='#513d32', alpha=.45, linewidths=.4)
    ax.set_xticks(np.arange(303400, 304781, 200))
    ax.set_yticks(np.arange(2761000, 2762321, 200))
    for axis in (ax.xaxis, ax.yaxis):
        axis.set_major_formatter(FormatStrFormatter('%d'))
    ax.tick_params(labelsize=8.5, colors=MUTED)
    ax.grid(color='white', lw=.65, alpha=.4, linestyle=':')
    for border in ax.spines.values():
        border.set_color('#85938f')
    caption(.015, .89, '北距 (m)', 9, MUTED)
    caption(.68, .066, '東距 (m)', 9, MUTED)

    def mark(points, text, offset, color, lw):
        ax.plot(*points.T, color=color, lw=lw, zorder=4, solid_capstyle='round',
                path_effects=[pe.Stroke(linewidth=lw+2.1, foreground='white'), pe.Normal()])
        ax.scatter(*points[[0,-1]].T, s=29, c=color, edgecolor='white', lw=1, zorder=5)
        anchor = points[0 if offset[0] < 0 else -1]
        ax.annotate(text, xy=anchor, xytext=C+offset, va='center', ha='center', color='white',
                    fontproperties=bold, fontsize=10, zorder=6,
                    bbox=dict(boxstyle='round,pad=.33', fc=color, ec='white', lw=.7),
                    arrowprops=dict(arrowstyle='-', color=color, lw=1.25, shrinkB=3))
    for rs, pos in [(6092, (309,-455)), (5691, (-427,-136)),
                    (5532, (284,189)), (5131, (-517,339))]:
        mark(xs[rs], f'RS {rs}', pos, LINE, 1.9)
    mark(WP, '碧潭堰軸', (293, 52), RED, 3.8)
    # North symbol and segmented metric bar are drawn in map units.
    def label(x,y,s,size):
        ax.text(* (C+[x,y]), s, ha='center', va='center', fontsize=size, color=INK,
                fontproperties=bold, path_effects=[pe.withStroke(linewidth=2, foreground='white')])
    label(596,616,'N',12)
    ax.add_patch(Polygon(C+[[596,585],[568,482],[596,505],[624,482]],
                         fc='white',ec=INK,lw=1.2))
    ax.add_patch(Polygon(C+[[596,585],[568,482],[596,505]],fc=INK))
    for j in range(2):
        ax.add_patch(Rectangle(C+[393+100*j,-640],100,13,fc=('white',INK)[j],ec=INK))
    for j,t in enumerate(['0','100','200 m']):
        label(393+100*j,-598,t,9)

    caption(.765,.85,'地形高程 (m)',14,heavy=True)
    caption(.765,.811,f'區內 {z.min():.2f} 至 {z.max():.2f} m',10,MUTED)
    for i,c in enumerate(colors):
        y=.411+i*.026
        fig.add_artist(Rectangle((.766,y),.046,.0261,transform=fig.transFigure,fc=c,ec='none'))
        caption(.826,y+.013,f'{levels[i]} – {levels[i+1]}',9.2)
    caption(.765,.381,'陰影輔助辨識坡面',9.5,MUTED)
    caption(.765,.335,'圖面標記',13,heavy=True)
    for i,(name,c) in enumerate([('設計堰軸   WP1–WP2',RED),('一維河道斷面',LINE)]):
        y=.297-.034*i
        fig.add_artist(Rectangle((.765,y-.0025),.028,.005,transform=fig.transFigure,fc=c))
        caption(.802,y,name,10)
    caption(.765,.209,'套圖限制',13,heavy=True)
    caption(.765,.171,'推定 EPSG:3826',10)
    caption(.765,.139,'高程基準及測期待查',10)
    caption(.765,.107,'非現況測深或淹水範圍',10,RED,True)
    caption(.092,.032,'資料來源    dansuie_5m.tif    /    細部設計圖 A-003    /    TE1.p02.hdf 斷面平面線',9,MUTED)
    fig.savefig(ROOT/'Bitan3D/views/13_DEM.png')
    plt.close(fig)


if __name__ == '__main__':
    plot()
