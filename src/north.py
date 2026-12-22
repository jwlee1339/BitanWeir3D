import sys,json,h5py,numpy as np
ROOT=__import__('pathlib').Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'src'))
from estimate_tailwater import verified_results,key,boundary,CASES
from pathlib import Path
dem=json.loads((ROOT/'QA/dem.json').read_text())
a,b=np.array(dem['axis']);u,v=(b-a)/np.linalg.norm(b-a)
def local(xy):return (xy-(a+b)/2)@[[u,-v],[v,u]]+[108,1.5]
S=[]
with h5py.File(verified_results()) as f:
 xs=f['Geometry/Cross Sections'];series=f['Results/Unsteady/Output/Output Blocks/Base Output/Unsteady Time Series']
 out=series['Cross Sections'];keys=[key(r,'Station') for r in out['Cross Section Attributes'][:]]
 for i in range(630,643):
  r=xs['Attributes'][i];tag=key(r,'RS');j=keys.index(tag)
  p,m,_,parts=xs['Polyline Info'][i];xy=xs['Polyline Points'][p:p+m].astype(float)
  s,n=xs['Station Elevation Info'][i];st,z=xs['Station Elevation Values'][s:s+n].astype(float).T
  q,h,V=[out[field][:,j].astype(float) for field in ('Flow','Water Surface','Velocity Channel')]
  vals={}
  for k,t in CASES.items():
   row=boundary(q,h,V,t,series['Time Date Stamp'][:]);vals[k]=[row['event_el_m'],row['event_v_ms']]
  chain=np.r_[0,np.cumsum(np.linalg.norm(np.diff(xy,axis=0),axis=1))]
  assert abs(st[-1]-chain[-1])<.1
  S.append(dict(rs=tag[2],xy=xy.tolist(),line=local(xy).round(5).tolist(),z=z.tolist(),st=st.tolist(),chain=(chain*st[-1]/chain[-1]).tolist(),vals=vals))
  print(tag[2],local(xy)[2].round(),np.round(vals[6],2),z.min(),np.diff(local(xy)[:,0]).min())

import rasterio
from c_zone import section_surface, ramp
# PHOTO2 z17, local Y, left and right vegetation/water edges in metres.
banks=np.array([[740,-70,-6],[760,-79,-10],[780,-91,-17],[800,-103,-29],[820,-120,-48],[850,-149,-78],[870,-174,-101],[890,-198,-117],[910,-220,-135],[930,-239,-153],[950,-257,-170],[970,-277,-194],[990,-295,-214],[1010,-314,-232],[1040,-347,-256],[1100,-410,-315]])
# Gravel perimeter digitised from the same image; tips in the flow direction.
isle=np.array([[886,-165,-165],[893,-173,-160],[901,-185,-160],[910,-190,-162],[920,-198,-165],[930,-204,-175],[943,-211,-190],[954,-217,-201],[963,-220,-213],[967,-220,-220]])
# Use the verified HDF section geometry for the original bed and the
# section-specific rising-limb stages as an independent water surface.
sec=[(r['rs'],*[np.array(r[t]) for t in ['xy','chain','st','z']]) for r in S]
with rasterio.open(ROOT.parent/'參考資料/dansuie_5m.tif') as src:
 i,j=src.index(303380,2762550)
 assert src.xy(i,j)==(303380,2762550)
 Z=src.read(1,window=rasterio.windows.Window(j,i,281,46)).astype(float)[::-1].copy()
e,n=np.meshgrid(np.arange(303380,304781,5),np.arange(2762325,2762551,5))
x,y=local(np.stack([e,n],axis=-1)).transpose(2,0,1)
l,r=[np.interp(y,banks[:,0],col) for col in banks.T[1:]]
# Ground image at 10 m intervals. The shadowed strip on the river side
# of the bank is connected water, not the edge of the floodplain.
right=np.array([[780,-17],[790,-19],[800,-21],[810,-22],[820,-23],[830,-25],
 [840,-28],[850,-32],[860,-38],[870,-44],[880,-51],[890,-58],[900,-66],
 [910,-74],[920,-83],[930,-91],[940,-100],[950,-109],[960,-119],
 [970,-128],[980,-138],[990,-148],[1000,-157],[1010,-166],
 [1020,-176],[1040,-197],[1100,-256]])
r=np.interp(y,right[:,0],right[:,1])
# PHOTO2 z17, left edge of open water. Soften tree shadows and
# blend back into the original bank outside the C bar.
left=np.array([[820,-120],[830,-130],[840,-138],[850,-145],[860,-155],
 [870,-170],[880,-188],[890,-204],[900,-215],[910,-226],[920,-235],
 [930,-242],[940,-247],[950,-255],[960,-263],[970,-273],[980,-285],
 [990,-295],[1010,-314]])
def smooth_edge(Y):
 weights=np.exp(-.5*(np.arange(-15,16)/5)**2)
 return sum(w*np.interp(Y+offset,*left.T) for offset,w in zip(range(-15,16),weights))/sum(weights)
leftMix=ramp((y-828)/21)*ramp((1000-y)/21)
l+=leftMix*(smooth_edge(y)-l)
d=np.minimum(x-l,r-x)
bed=section_surface(sec,e,n)
stage=np.zeros_like(y)
for j in range(1,len(S)):
 def line(k):return np.interp(x,*np.array(S[k]['line']).T)
 lo,hi=line(j-1),line(j)
 w=np.clip((y-lo)/np.maximum(.01,hi-lo),0,1)
 stage=np.where(y>=lo,S[j-1]['vals'][6][0]*(1-w)+S[j]['vals'][6][0]*w,stage)
stage[stage==0]=S[0]['vals'][6][0]
base=np.where(np.isfinite(bed),bed,Z)
# Shape the bank toe and two wetted arms. Retain section relief and
# bound the inferred depth by the nearby P02 channel depths.
ref=np.interp(y,[local(r[1])[2,1] for r in sec],[s['vals'][6][0]-min(s['z']) for s in S])
depth=np.clip(.44*(stage-base)+.56*ref,.52,ref*1.12)
# Fade out toward the shallow outer bank without changing the left arm.
outer=ramp((x-r+39)/31)*ramp((y-790)/50)
depth*=1-.40*outer
depth*=ramp(np.maximum(d,0)/18)**.55
z=stage-depth+np.maximum(0,-d)*.14
il,ir=[np.interp(y,isle[:,0],col) for col in isle.T[1:]]
dist=np.minimum.reduce([x-il,ir-x,(y-886)*.72,(967-y)*.72])
# Island crest height is illustrative; PHOTO2 gives no elevation.
bar=stage+.09+np.clip(dist*.115,-2.5,.82)
# Round the downstream gravel tip: remove single-cell saddle next to the tip.
# Use the two sloping flanks rather than clamping X to the final tip.
# A smooth minimum prevents a second spur on the last 5 m triangles.
tip=-1.4*np.logaddexp(-(x+211+.43*(y-943))/1.4,-(-190-1.23*(y-943)-x)/1.4)
tipZ=stage+.09+np.clip(tip*.115,-2.5,.82)
bar+=(tipZ-bar)*ramp((y-943)/9)
# Relax the angular corner of the bar on the left only. Stay on the
# island side of the left bank and keep the right channel unchanged.
nose=ramp((y-888)/11)*ramp((931-y)/18)*ramp((il+5-x)/5)
lip=np.interp(y,[888,895,900,905,910,915,920,930],[-166,-174,-179,-184,-189,-193,-197,-204])
bar+=nose*(stage+.09+np.clip((x-lip)*.115,-2.5,.82)-bar)
z=np.where(dist>-22,np.maximum(z,bar),z)
z+=ramp((-d-3)/10)*np.maximum(0,base-z)
# Keep one continuous signed bank slope across the zero-depth contour.
# This avoids aliasing when a diagonal waterline cuts the 5 m triangles.
edge=ramp((y-803)/33)*ramp((x-r+15)/8)*ramp((r+16-x)/9)
z+=(stage-.065*(r-x)-z)*edge
# Linear slope through the wet/dry intersection avoids serrated
# contours from blending shallow bed and steep bank triangles.
toe=leftMix*ramp((l+15-x)/8)*ramp((x-l+16)/9)
z+=(stage-.075*(x-l)-z)*toe
weight=ramp((d+24)/16)*ramp((n-2762320)/14)
# Taper to the original C-zone grid at the shared row.
Z=Z*(1-weight)+z*weight
assert np.isfinite(Z).all()
leftGuide=np.interp(right[:,0],banks[:,0],banks[:,1])
leftGuide+=ramp((right[:,0]-828)/21)*ramp((1000-right[:,0])/21)*(smooth_edge(right[:,0])-leftGuide)
rows=[dict(rs=r['rs'],line=r['line'],vals=r['vals']) for r in S[5:]]
export=dict(firstN=2762325,step=5,rows=Z.round(3).tolist(),stations=rows,banks=np.column_stack([right[:,0],leftGuide.round(3),right[:,1]]).tolist(),isle=isle.tolist())
(ROOT/'QA/north.json').write_text(json.dumps(export,separators=(',',':')))
