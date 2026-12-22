"""Two quasi-steady, subcritical profiles from the verified P02 HDF, SI.

The Nisa rising limb supplies only the downstream boundary and a separate
consistency check. No gate hydrograph is available. This is not a RAS rerun.
"""
import csv
import hashlib
import json
import os
from pathlib import Path

import h5py
import numpy as np
import rasterio

from check_dem_xs import verified_results
from condition_dem import weights

ROOT = Path(__file__).resolve().parents[1]
QA = ROOT / 'QA'
CASES = {5: 104.70, 6: 91.58}
G = 9.81


def plot_profile(rows):
    import matplotlib
    matplotlib.use('Agg')
    from matplotlib import pyplot as plt, font_manager
    font = Path(os.getenv('WINDIR','C:/Windows'))/'Fonts/msjh.ttc'
    if font.exists():
        font_manager.fontManager.addfont(str(font))
        plt.rcParams['font.family'] = font_manager.FontProperties(fname=str(font)).get_name()
    else:
        plt.rcParams['font.family'] = ['Noto Sans CJK TC','sans-serif']
    ink, muted, teal, orange = '#173941','#48636b','#006d73','#bd581e'
    lines = [[r for r in rows if r['case']==i and r['source']!='P02-extension'] for i in CASES]
    x = np.r_[0.,np.cumsum([r['length_to_next_m'] for r in lines[0][:-1]])]
    k = next(i for i,r in enumerate(lines[0]) if r['rs']=='5532')
    fig,axes = plt.subplots(2,1,figsize=(12.5,7.7),facecolor='white',sharex=True)
    fig.subplots_adjust(left=.095,right=.96,top=.79,bottom=.21,hspace=.24)
    fig.text(.046,.925,'碧潭堰下游　｜　兩組定量流水面與斷面平均流速',fontsize=20,weight='bold',color=ink)
    for j,(label,color) in enumerate([('平時 5　104.70 m³/s',teal),('平時 6　91.58 m³/s',orange)]):
        fig.text(.052+j*.235,.862,'●  '+label,color=color,fontsize=12,weight='bold')
    fig.text(.96,.862,'橫軸自護床工末端起算，向右為下游',ha='right',fontsize=11,color=muted)
    for ax,field,unit,ylim in zip(axes,['el_m','speed_ms'],['水位 EL（m）','斷面均速（m/s）'],[(5.88,7.10),(.13,1.52)]):
        ax.set_xlim(-18,x[-1]+23)
        ax.set_ylim(*ylim)
        ax.axvspan(0,x[k],color='#eef1e6',zorder=-1)
        ax.axvspan(x[k],x[-1],color='#f3f8f8',zorder=-1)
        ax.grid(axis='y',color='#d9e2e4',lw=.7)
        ax.spines[:].set_visible(False)
        ax.tick_params(length=0,labelsize=10,colors=muted,pad=6)
        ax.set_ylabel(unit,color=ink,fontsize=11)
        for j,(line,color) in enumerate(zip(lines,[teal,orange])):
            z=[r[field] for r in line]
            ax.plot(x[:k+1],z[:k+1],ls='--',color=color,lw=2)
            ax.plot(x[k:],z[k:],color=color,lw=2,marker='o',ms=3)
            for i in [0,k,len(z)-1]:
                ax.scatter(x[i],z[i],s=36,color=color,zorder=4,ec='white',lw=.75)
                ax.annotate(f'{z[i]:.2f}',(x[i],z[i]),xytext=(0,8 if j==0 else -16),
                            textcoords='offset points',ha='center',color=color,weight='bold',fontsize=10)
    axes[0].set_xticks([0,x[k],150,250,350,x[-1]],['護床末端','RS 5532','150 m','250 m','350 m','RS 5131'])
    fig.text(.047,.103,'虛線段採修整後的 5 m DEM 取樣。實線段使用 P02 的 12 道斷面。下游邊界取尼莎漲水段內插水位。',fontsize=10.6,color=ink)
    fig.text(.047,.056,'各組流量沿程固定，未求解閘門放倒時的變量流。流速採流量除以過水面積，無法代表護床工上方的局部射流。',fontsize=10.5,color=muted)
    fig.savefig(QA/'tailwater.png',dpi=140)
    plt.close(fig)


def key(rec, station):
    return tuple(rec[k].decode().strip() for k in ('River', 'Reach', station))


def boundary(q, h, v, target, time):
    """Only adjacent chronological samples, never extrapolate across branches."""
    k, = np.flatnonzero((q[:-1]-target)*(q[1:]-target) < 0)
    assert q[k] < target < q[k+1]
    weight = (target-q[k])/(q[k+1]-q[k])
    row = dict(lo_time=time[k].decode(), hi_time=time[k+1].decode(),
               lo_q_m3s=q[k], hi_q_m3s=q[k+1], lo_el_m=h[k], hi_el_m=h[k+1],
               fraction=weight, event_el_m=h[k]+weight*(h[k+1]-h[k]),
               event_v_ms=v[k]+weight*(v[k+1]-v[k]))
    return row


def load_sections(hdf):
    dem = json.loads((QA/'dem.json').read_text(encoding='utf8'))
    a, b = np.array(dem['axis'])
    u, v = (b-a)/np.linalg.norm(b-a)
    with h5py.File(hdf, 'r') as f:
        assert f.attrs['Units System'] == b'SI Units'
        xs = f['Geometry/Cross Sections']
        series = f['Results/Unsteady/Output/Output Blocks/Base Output/Unsteady Time Series']
        times = series['Time Date Stamp'][:]
        assert len(times) == 571 and np.allclose(np.diff(series['Time'][:])*1440,10)
        out = series['Cross Sections']
        attrs = xs['Attributes'][:]
        ids = [key(rec,'RS') for rec in attrs]
        keys = [key(rec,'Station') for rec in out['Cross Section Attributes'][:]]
        first, last, outer = [ids.index(('N','Reach 1',s)) for s in ('5532','5131','4743.27')]
        assert last-first == 11 and outer-last==10
        data = []
        for i in range(first, outer+1):
            rec, tag = attrs[i], ids[i]
            j = keys.index(tag)
            assert tag[:2] == ('N','Reach 1') and keys.count(tag)==1
            s, n = xs['Station Elevation Info'][i]
            x, z = xs['Station Elevation Values'][s:s+n].astype(float).T
            l, r = rec['Left Bank'], rec['Right Bank']
            start, count = xs["Manning's n Info"][i]
            rough = xs["Manning's n Values"][start:start+count].astype(float)
            assert len(rough)==3 and np.allclose(rough[1:,0],[l,r],atol=.002)
            assert np.all(np.diff(x)>0)
            station = np.r_[l,x[(x>l)&(x<r)],r]
            bed = np.interp(station,x,z)
            p, m, _, parts = xs['Polyline Info'][i]
            xy = xs['Polyline Points'][p:p+m].astype(float)
            local = (xy-(a+b)/2) @ [[u,-v],[v,u]]+[108,1.5]
            assert parts == 1 and np.all(np.diff(local[:,0])>0)
            # End sections are straight. Middle sections have a bend at each bank.
            line = local[[0,-1]] if i in (first,last) else local
            assert np.max(np.abs(np.interp(local[:,0],*line.T)-local[:,1])) < .001
            q, h, vel = [out[field][:,j].astype(float) for field in ('Flow','Water Surface','Velocity Channel')]
            assert np.isfinite([q,h,vel]).all()
            data.append(dict(rs=tag[2],line=line.round(6).tolist(),z=bed,dx=np.diff(station),
                             n=float(rough[1,1]),length=float(rec['Len Channel']),
                             contraction=float(rec['Contr']),expansion=float(rec['Expan']),
                             refs={k:boundary(q,h,vel,total,times) for k,total in CASES.items()}))
    return data[:last-first+1],data[last-first+1:]


def outlet_sections(data, channel):
    """Short auxiliary reach on the fitted DEM. Never extend across the apron."""
    dem = json.loads((QA/'dem.json').read_text(encoding='utf8'))
    path = ROOT/'Terrain'/channel['terrain']
    with path.open('rb') as f:
        assert hashlib.file_digest(f,'sha256').hexdigest()==channel['sha256']
    with rasterio.open(path) as src:
        grid = src.read(1)
        origin = np.array(src.xy(0,0))
        assert src.res==(5,5)
    a,b = np.array(dem['axis'])
    u,v = (b-a)/np.linalg.norm(b-a)
    x = np.arange(-20,225.125,.25)
    start = channel['sections']['5532']['low_xyz_m'][1]
    ys = [55, *range(59,125,5)]
    result = []
    for y,y2 in zip(ys,ys[1:]+[start]):
        plan = np.column_stack([x-108,np.full_like(x,y-1.5)]) @ [[u,v],[-v,u]] + (a+b)/2
        ids, w = weights((plan-origin)/[5,-5],grid.shape[1])
        z = np.sum(grid.ravel()[ids]*w,axis=1)
        result.append(dict(rs='Y'+str(y),line=[[-20,y],[225,y]],z=z,dx=np.diff(x),
                           n=data[0]['n'],contraction=data[0]['contraction'],
                           expansion=data[0]['expansion'],length=y2-y))
    return result


def hydraulic(s, h, q, n_factor):
    """Integrate partially wetted segments exactly at the two waterline crossings."""
    z = s['z']
    assert min(z)<h<min(z[0],z[-1])
    d0, d1 = h-z[:-1], h-z[1:]
    high, low = np.maximum(d0,d1), np.minimum(d0,d1)
    fraction = (high>0).astype(float)
    crossing = (low<0)&(high>0)
    fraction[crossing] = high[crossing]/(high[crossing]-low[crossing])
    width = fraction*s['dx']
    area = np.sum(width*(np.maximum(high,0)+np.maximum(low,0))*.5)
    perimeter = np.sum(fraction*np.hypot(s['dx'],np.diff(z)))
    speed = q/area
    k = area*(area/perimeter)**(2/3)/(s['n']*n_factor)
    return dict(el_m=h,area_m2=area,width_m=width.sum(),speed_ms=speed,
                conveyance=k,vhead_m=speed**2/(2*G),fr=speed/np.sqrt(G*area/width.sum()))


def solve(data, case, n_factor=1., offset=0.):
    q = CASES[case]
    h = data[-1]['refs'][case]['event_el_m']+offset
    out = [hydraulic(data[-1],h,q,n_factor)]
    for s in data[-2::-1]:
        downstream = out[-1]
        def residual(el):
            upstream = hydraulic(s,el,q,n_factor)
            dv = upstream['vhead_m']-downstream['vhead_m']
            loss = s['length']*(2*q/(upstream['conveyance']+downstream['conveyance']))**2
            loss += abs(dv)*(s['contraction'] if dv<0 else s['expansion'])
            return el-downstream['el_m']+dv-loss
        lo, hi = downstream['el_m']-.15, downstream['el_m']+.50
        assert residual(lo)<0<residual(hi)
        for _ in range(40):
            mid = (lo+hi)/2
            if residual(mid)>0:
                hi = mid
            else:
                lo = mid
        assert abs(residual(mid))<1e-9
        out.append(hydraulic(s,mid,q,n_factor))
    assert all(0<p['fr']<1 for p in out)
    return out[::-1]


def main():
    hdf = verified_results()
    ras,extension = load_sections(hdf)
    channel = json.loads((QA/'channel.json').read_text(encoding='utf8'))
    extra = outlet_sections(ras,channel)
    data = extra+ras
    rows = []
    with hdf.open('rb') as f:
        checksum = hashlib.file_digest(f,'sha256').hexdigest()
    summary = dict(hdf=hdf.name,sha256=checksum,
                   reach='N / Reach 1',event='P02 Nisa, rising limb, 10 min model time',
                   method='RS 5131 local Q-H interpolation, steady standard step upstream, alpha=1, average conveyance',
                   channel_sha256=channel['sha256'],auxiliary_sections=len(extra),
                   limits='No gate transient. Y55–Y124 are DEM sections. Beyond RS 5131 use local P02 rising Q-H. Vertical datum unverified.',
                   extension_sections=len(extension),
                   stations=[dict(rs=s['rs'],line=s['line']) for s in data+extension],cases={})
    for case,q in CASES.items():
        profile = solve(data,case)
        sensitivity = {}
        for label,f,dh in [('n_minus_5pct',.95,0),('n_plus_5pct',1.05,0),
                           ('outlet_minus_10cm',1,-.1),('outlet_plus_10cm',1,.1)]:
            test = solve(data,case,f,dh)
            sensitivity[label] = {data[i]['rs']:test[i]['el_m'] for i in (0,len(extra))}
        # Continue the display outside the backwater calculation. Match RS 5131
        # by the same local-Q interpolation, never hold its EL over the entire bend.
        for s in extension:
            profile.append(hydraulic(s,s['refs'][case]['event_el_m'],q,1.))
        series = []
        for i,(s,p) in enumerate(zip(data+extension,profile)):
            ref = s.get('refs',{}).get(case,{})
            origin='P02-extension' if i>=len(data) else 'P02' if ref else 'DEM'
            rows.append(dict(case=case,q_m3s=q,source=origin,rs=s['rs'],length_to_next_m=s['length'] if s is not extension[-1] else 0,
                             n_channel=s['n'],contraction=s['contraction'],expansion=s['expansion'],
                             **p,**ref,delta_vs_event_m=p['el_m']-ref['event_el_m'] if ref else None))
            series.append([round(float(p['el_m']),6),round(float(p['speed_ms']),6)])
        summary['cases'][case] = dict(q=q,profile_el_m_v_ms=series,
                     event_5532_m=ras[0]['refs'][case]['event_el_m'],sensitivity_m=sensitivity)
        print(case,'EL / V',series[0],series[len(extra)],series[len(data)-1],'end',series[-1])
    assert np.all(np.array(summary['cases'][5]['profile_el_m_v_ms'])[:,0]>
                  np.array(summary['cases'][6]['profile_el_m_v_ms'])[:,0])
    (QA/'tailwater.json').write_text(json.dumps(summary,indent=2)+'\n',encoding='utf8')
    with (QA/'tailwater.csv').open('w',encoding='utf-8-sig',newline='') as f:
        w=csv.DictWriter(f,fieldnames=rows[-1].keys())
        w.writeheader()
        for row in rows:
            w.writerow({k:round(v,7) if isinstance(v,float) else v for k,v in row.items()})
    plot_profile(rows)


if __name__ == '__main__':
    main()
