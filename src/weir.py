"""Spillway geometry. All x coordinates are measured from the outside face of the left end pier."""
from math import sin,cos,tan,pi,radians,atan
import math
from mathutils import Vector
BAYS=[('FW-1',2,27,8),('FW-2',29,52,8),('FG-1',54,74,7),
      ('FG-2',76,96,7),('FG-3',98,118,7),('FG-4',120,140,7),
      ('FW-3',142,165,8),('FW-4',167,191,8),('FG-5',193,199,2)]
PIER_X=[1,28,53,75,97,119,141,166,192,200]
PIVOT_Y,PIVOT_Z=3.515,11.22
TILT=60.0
R=2.15
slope=atan(0.5)
FIX_END=1.51+(13.50-8.15)/0.5+2*R*tan(slope/2)
def basin(y):
    return [(y-R*sin(a),8.15+R*(1-cos(a))) for a in (slope*j/12 for j in range(12,-1,-1))]
def top(is_gate):
    if is_gate:
        z=8.15+(.5*(13-8.4-R*tan(slope/2)))
        return [(0,11.5),(3,11.5),(3.10,11.43),(3.215,11.43),(3.215,10.94),
                (3.565,10.94),(3.565,10.60),(4.16,z),(8.4,z)]+basin(13)
    # Quarter nose with the horizontal tangent fixed at the dimensioned crest.
    nose=[(1.51-1.51*cos(t*pi/48),11.78+1.72*sin(t*pi/48)) for t in range(25)]
    shoulder=[(1.51+R*sin(t*slope/12),13.50-R*(1-cos(t*slope/12))) for t in range(1,13)]
    return nose+shoulder+basin(FIX_END)

FOOT=[(20,3.20),(18,3.20),(16,5.20),(4,5.20),(2,3.20),(0,3.20)]
def overflow(g,tag,a,b,count):
    gate=tag.startswith('FG')
    if gate: g.layer('spill','02   |   倒伏堰基座   ·   Sills','D-102–105 / D-107 / D-109')
    else: g.layer('fixed','01   |   固定堰   ·   Fixed','D-102 / D-104–106')
    shape=top(gate)
    if tag=='FG-5':
        shape+=[(20,8.15),(41,6.60),(52,6.60),(52,1.2),(50,1.2),
                (48,3.2),(42,3.2),(41,2.2),(38,2.2),(36,4.2),(24,5.1),(22,3.2)]
    else: shape+=[(16,8.15),(19.2,9.2),(20,9.2)]
    body=g.yz(tag+'.Body',a,b,shape+FOOT,'spill' if gate else 'concrete',.026)
    body['clear_width_m']=b-a
    body['crest_EL_m']=11.5 if gate else 13.5
    body['channel_depth_m']=52 if tag=='FG-5' else 20
    # The downstream cut of each 1 m wide chute block follows the filleted basin.
    def elev(y):
        for p,q in zip(shape,shape[1:]):
            if p[0]<=y<q[0]:return p[1]+(q[1]-p[1])*(y-p[0])/(q[0]-p[0])
    y0=10.5
    outline=[(y0,elev(y0)),(y0,9.65)]
    outline+=[(13.25+.25*sin(t*pi/16),9.40+.25*cos(t*pi/16)) for t in range(9)]
    outline+=[(13.5,elev(13.5))]+[p for p in reversed(shape) if y0<p[0]<13.5]
    for j in range(count):
        cx=(a+b)/2+3*(j-(count-1)/2)
        g.yz(f'{tag}.Tooth.{j+1:02}',cx-.5,cx+.5,outline,'tooth',.025)

def piers(g):
    g.layer('pier','03   |   墩牆   ·   Piers','D-103 / D-106–109')
    for j,x in enumerate(PIER_X):
        tag=f'P{j:02}'
        # Round noses and tails only above the foundation; 1:2 drop over 4 m.
        long=x in (192,200)
        end=51 if long else 19
        pts=[(x+cos(t*pi/24),end+sin(t*pi/24)) for t in range(25)]
        cuts=[41,20,12.5,8.5] if long else [12.5,8.5]
        pts+=[(x-1,y) for y in cuts]
        pts+=[(x-cos(t*pi/24),1-sin(t*pi/24)) for t in range(25)]
        pts+=[(x+1,y) for y in reversed(cuts)]
        def height(y):return max(12,min(14,14-(y-8.5)*.5))-min(1,max(0,(y-20)/21))*3.25
        n=len(pts)
        v=[(u,y,7.85) for u,y in pts]+[(u,y,height(y)) for u,y in pts]
        faces=[tuple(reversed(range(n)))]
        faces+=[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)]
        faces+=[tuple(n+i for i in [*range(26),n-1]),tuple(range(n+24+len(cuts),2*n-len(cuts)+1))]
        faces+=[(n+25+k,n+26+k,2*n-2-k,2*n-1-k) for k in range(len(cuts)-1)]
        g.mesh(tag+'.Cap',v,faces,'wall',.06)
        g.yz(tag+'.Base',x-1,x+1,[(0,7.85),(20,7.85)]+FOOT,'wall',.018)
        if long:
            g.yz(tag+'.GuideBase',x-1,x+1,[(20,7.85),(52,7.85),(52,1.2),(50,1.2),(48,3.2),
                 (42,3.2),(41,2.2),(38,2.2),(36,4.2),(24,5.1),(22,3.2),(20,3.2)],'wall',.025)

def gate_leaf(g,tag,a,b):
    g.layer('gate','04   |   倒伏閘門   ·   FG-1–5','B-001–006 / D-102–104')
    x=(a+b)/2
    short=tag=='FG-5'
    half=(b-a)/2-.12
    thick=.010 if short else .012
    depth=.37 if short else .62
    hinge=g.empty(tag+'.Pivot',(x,PIVOT_Y,PIVOT_Z))
    hinge['clear_width_m']=b-a
    hinge['panel_width_m']=2*half
    hinge['raised_deg']=TILT
    hinge['lowered_deg']=0.
    hinge['axis']='X'
    hinge['axis_quality']='B-003/005 approximate bearing centre'
    hinge.lock_location=(True,True,True)
    hinge.lock_rotation=(False,True,True)
    hinge.lock_scale=(True,True,True)
    angle=radians(TILT)
    hinge.rotation_euler.x=angle
    g.parent=hinge
    # Local u is distance along the leaf, H is the normal to the steel skin.
    h=.107
    end=(13.5-PIVOT_Z-h*cos(angle))/sin(angle)
    begin=end-2.486
    base=h-thick-depth
    g.box(tag+'.Skin',-half,half,begin,end,h-thick,h,'gate',.003)
    for k,u in enumerate((begin+.11,(end+begin)/2,end-.11)):
        g.box(f'{tag}.Beam{k}',-half,half,u-.03,u+.03,base,h-thick,'rib',.009)
        g.box(f'{tag}.Flange{k}',-half,half,u-.10,u+.10,base-.012,base+.008,'steel',.005)
    ribs=10 if short else 32
    for i in range(ribs+1):
        dx=(half-.035)*(2*i/ribs-1)
        g.box(f'{tag}.Rib{i:02}',dx-.024,dx+.024,begin,end,base+.012,h-thick,'rib',.005)
    n=3 if short else 11
    for j in range(n):
        dx=(j-(n-1)/2)*(1.65 if short else 1.78)
        # Fin projects vertically 0.50 m above the gate in the raised check pose.
        p=(end+.5*sin(angle), h+.5*cos(angle))
        g.yz(f'{tag}.Breaker{j+1:02}',dx-.087,dx+.087,
             [(end-.05,h-.16),(end,h),p,(p[0],p[1]-.14)],'accent',.01)
    g.box(tag+'.TopRail',-half,half,end-.04,end,base,h-thick,'brass',.006)
    g.cyl(tag+'.Hinge',(-half,0,0),(half,0,0),.142,'dark',24)
    g.parent=None
    for j,dx in enumerate(([0,-1.625,1.625,-2.65,2.65] if short else [0,-5.5,5.5,-9.35,9.35])):
        cx=x+dx
        g.box(f'{tag}.Foot{j}',cx-.215,cx+.215,3.26,3.55,10.94,11.13,'dark',.025)
        g.cyl(f'{tag}.Bearing{j}',(cx-.18,PIVOT_Y,PIVOT_Z),(cx+.18,PIVOT_Y,PIVOT_Z),.20,'steel',24)
    # Thin, schematic piston. Parent target follows the rotating assembly.
    for j,dx in enumerate(((-1.625,1.625) if short else (-5.5,5.5))):
        cx=x+dx
        g.parent=hinge
        p=(dx,.91,base-.018)
        g.cyl(f'{tag}.Roller{j}',(dx-.19,p[1],p[2]),(dx+.19,p[1],p[2]),.15,'accent',24)
        anchor=g.empty(f'{tag}.Pin{j}',p)
        g.parent=None
        start=Vector((cx,5.38,10.33))
        g.box(f'{tag}.JackSeat{j}',cx-.48,cx+.48,4.7,5.82,10.1961,10.255,'dark',.012)
        # Cylinder along +Y; stretching about the foot keeps the hinge attachment coincident.
        ob=g.cyl(f'{tag}.Ram{j}',(0,0,0),(0,1,0),.089,'chrome',16)
        for v in ob.data.vertices:v.co.y+=.5
        ob.location=start
        c=ob.constraints.new('STRETCH_TO')
        c.target=anchor
        c.rest_length=1
        c.volume='NO_VOLUME'
        ob['joint']=anchor.name
        g.cyl(f'{tag}.Trunnion{j}',(cx-.26,5.38,10.30),(cx+.26,5.38,10.30),.108,'steel',20)
    return hinge

def build(g):
    for bay in BAYS:overflow(g,*bay)
    piers(g)
    return [gate_leaf(g,tag,a,b) for tag,a,b,_ in BAYS if tag.startswith('FG')]
