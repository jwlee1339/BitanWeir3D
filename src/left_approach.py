"""Conform the left approach to RS 5691 with a narrow bank breakline.
The original 5 m terrain, hydraulic inputs and HEC-RAS files remain unchanged.
"""
import json
import numpy as np
import shapely as sh
import rasterio
import h5py
from fit_channel import ROOT, digest, smooth
from check_dem_xs import read_section, verified_results
from condition_dem import weights

QA=ROOT/'QA'
tif=ROOT/'Terrain/bitan_5m_channel.tif'
sha=digest(tif)
assert sha==json.loads((QA/'channel.json').read_text())['sha256']
a,b=np.array(json.loads((QA/'dem.json').read_text())['axis'])
u,v=(b-a)/np.linalg.norm(b-a)
rot=np.array([[u,-v],[v,u]])
def local(p):
    return (p-(a+b)/2)@rot+[108,1.5]

with h5py.File(verified_results()) as f:
    xy,ch,st,z,banks,_=read_section(f['Geometry/Cross Sections'],'5691')
p=local(np.column_stack([np.interp(st,ch,w) for w in xy.T]))
k=np.argmin(abs(st-banks[0]))
assert abs(st[k]-banks[0])<.001
profile=np.c_[p[k:k+4],z[k:k+4]]
crest,toe,bed,outer=profile
assert np.allclose(profile[:,[0,2]],[[1.08,18.75],[2.35,11.71],[11.08,11.68],[20.95,11.79]],atol=.005)
with rasterio.open(tif) as src:
    h=src.read(1)
    origin=np.array(src.xy(0,0))
    assert src.res==(5,5) and h.shape==(281,281)
w=len(h)
def old(p):
    ij,wt=weights(((p-[108,1.5])@rot.T+(a+b)/2-origin)/[5,-5],w)
    return (h.ravel()[ij]*wt).sum(axis=1)

# Retain every original triangle edge, splitting locally where a breakline crosses it.
r,c=np.indices(h.shape)
nodes=local(origin+np.column_stack([5*c.ravel(),-5*r.ravel()]))
ids=(r*w+c)[:-1,:-1].ravel()
faces=(ids[:,None,None]+np.array([[0,w,1],[w,w+1,1]])).reshape(-1,3)
assert np.all((nodes[faces[0]]-nodes[faces[0,0]])[1:,1]<=0)
sel=np.nonzero((nodes[:,0]>-8)&(nodes[:,0]<29)&(nodes[:,1]>-64)&(nodes[:,1]<8))[0]
ix=np.flatnonzero(np.isin(faces,sel).any(axis=1))
lines=list(sh.linearrings(nodes[faces[ix]]))
# At the cross section use its actual oblique alignment.
def axis(x):
    return np.interp(x,profile[:,0],-profile[:,1])
ds=np.array([0,1,2,3,5,8,12,17,21,23.4,-toe[1],30,33,36,39,42,45,48,51,54,56])
# The nominal apron meets the existing approach near RS 5691. Transition
# placement beyond the control is inferred, terminating before RS 5727.45.
offsets=2.7*smooth((ds-28)/25)
def row(d,offset):
    xx=np.array([-.8,crest[0]+offset,toe[0]+offset,6.5+offset,bed[0],15.,20.])
    return np.c_[xx,-(axis(xx) if d==-toe[1] else np.full_like(xx,d))]
strip=np.stack([row(d,o) for d,o in zip(ds,offsets)])
lines.extend(sh.linestrings(strip))
lines.extend(sh.linestrings(strip.transpose(1,0,2)))
network=sh.union_all(lines,grid_size=1e-6)
polys=sh.get_parts(sh.polygonize(sh.get_parts(network)))
tri=sh.get_parts(sh.constrained_delaunay_triangles(polys))
tri=sh.get_coordinates(tri).reshape(-1,4,2)[:,:3,:]
area=np.linalg.det(tri[:,1:]-tri[:,:1])*.5
assert abs(abs(area).sum()-12.5*len(ix))<.001
tri[area<0]=tri[area<0,::-1]
coords,inv=np.unique(tri.reshape(-1,2),axis=0,return_inverse=True)
lookup={tuple(nodes[i].round(6)):int(i) for i in np.unique(faces[ix])}
new=[]
mapping=[]
for pt in coords:
    key=tuple(pt)
    if key not in lookup:
        lookup[key]=len(nodes)+len(new)
        new.append(pt)
    mapping.append(lookup[key])
idx=np.array(mapping)[inv].reshape(-1,3)
# No gaps, duplicate faces or hanging nodes at patch boundary.
def border(t):
    edges=np.sort(np.concatenate([t[:,[i,(i+1)%3]] for i in range(3)]),axis=1)
    e,n=np.unique(edges,axis=0,return_counts=True)
    assert n.max()==2
    return e[n==1]
assert np.array_equal(border(idx),border(faces[ix]))
positions=np.vstack([nodes,new])
use=np.unique(idx)
x,y=positions[use].T
d=-y
base=old(positions[use])
o=np.interp(d,ds,offsets)
xc,xt=crest[0]+o,toe[0]+o
# D-102, D-113, D-124. Use the 11.50 m sill for the apron tie-in,
# not as an observation of the as-built apron or of sediment thickness.
channel=np.interp(x,profile[1:,0],profile[1:,2])
ref=11.5+(channel-11.5)*smooth((d-23.4)/(axis(x)-23.4))
toe_z=11.5+(toe[2]-11.5)*smooth((d-23.4)/(-toe[1]-23.4))
top=old(np.c_[xc,y])
top+=smooth(1-abs(d+crest[1])/9)*(crest[2]-top)
left=np.where(x<xc,base+(top-old(np.c_[xc,y]))*smooth((x+.8)/(xc+.8)),
              top+(toe_z-top)*np.clip((x-xc)/(xt-xc),0,1))
target=np.where(x<=xt+1e-6,left,np.minimum(base,ref))
# Avoid cutting into the weir. The taper ends at the upstream face.
blend=smooth(d/3)*smooth((56-d)/15)*smooth((20-x)/9)
result=base+blend*(target-base)
result=np.where(d<7.1,np.minimum(result,base),result)
result=np.where((x<-.8)|(d<=0)|(d>=56),base,result)
assert np.all(np.isfinite(result))
assert np.max(np.abs(result[np.isin(use,border(idx))]-base[np.isin(use,border(idx))]))<.00001
values=np.r_[h.ravel(),np.zeros(len(new))]
values[use]=result
changed=use[(use<len(nodes))&(abs(result-base)>.00001)]
# Separate the steep face normals at the two breaklines. The copies have
# identical coordinates and water connectivity is welded by plan position.
centre=positions[idx].mean(axis=1)
dc=-centre[:,1]
across=centre[:,0]-np.interp(dc,ds,offsets)
wall=(dc>3)&(dc<45)&(across>crest[0])&(across<toe[0])
crease=np.intersect1d(idx[wall],idx[~wall])
dup=np.arange(len(positions))
dup[crease]=len(positions)+np.arange(len(crease))
idx[wall]=dup[idx[wall]]
extra=np.c_[new,values[len(nodes):]]
extra=np.vstack([extra,np.c_[positions[crease],values[crease]]])
patch={'source_sha256':sha,'control':profile.round(7).tolist(),'omit':ix.tolist(),
       'faces':idx.flatten().tolist(),'rows':[[int(i),round(float(values[i]),6)] for i in changed],
       'extra':extra.round(6).tolist()}
(QA/'left_approach.json').write_text(json.dumps(patch,separators=(',',':'))+'\n')
print(len(changed),len(new),len(ix),len(idx),'delta',min(result-base),max(result-base))
