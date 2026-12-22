"""Build offline Bitan context layers from a local OSM /map XML export.
Usage: python Bitan3D/src/prepare_city.py tmp/bitan_map.osm
Bounds (lon/lat): 121.5283,24.9548,121.5429,24.9682. See docs/city/README.md.
"""
import sys, re, json
from pathlib import Path
import xml.etree.ElementTree as ET
from collections import Counter
from PIL import Image, ImageDraw
from pyproj import Transformer
from shapely.geometry import Polygon, LineString, Point, box
from shapely import get_parts, union_all

out = Path(__file__).resolve().parents[1] / 'QA'
raw = ET.parse(sys.argv[1]).getroot()
t = Transformer.from_crs(4326,3826,always_xy=True)
def xy(node):
    e,n=t.transform(float(node.get('lon')),float(node.get('lat')))
    return round(e-304000,2),round(n-2761000,2)
def tags(n):
    return {i.get('k'):i.get('v') for i in n.findall('tag')}
nodes={n.get('id'):xy(n) for n in raw.iter('node')}
ways={int(w.get('id')):([nodes[i.get('ref')] for i in w.findall('nd')],tags(w)) for w in raw.iter('way')}
area=box(-620,-80,780,1320)
def pieces(g,kind):
    for part in get_parts(g.intersection(area)):
        if part.geom_type==kind and not part.is_empty:
            yield part
def number(s):
    m=re.fullmatch(r'([0-9]+(?:[.][0-9]+)?)\s*m?',s or '')
    return float(m[1]) if m else 0
def coords(g):
    return [(round(x,2),round(y,2)) for x,y in g.coords]

# Keep the mapped courtyard and separate heights of mapped building parts.
footprints=[]
members=set()
for rel in raw.iter('relation'):
    d=tags(rel)
    if d.get('type')!='multipolygon' or 'building' not in d: continue
    rings=[(int(m.get('ref')),m.get('role')) for m in rel.findall('member')]
    if not all(i in ways and ways[i][0][0]==ways[i][0][-1] for i,_ in rings): continue
    for i,role in rings:
        if role!='outer': continue
        shell=Polygon(ways[i][0])
        holes=[ways[j][0] for j,r in rings if r=='inner' and shell.contains(Polygon(ways[j][0]))]
        footprints.append((-int(rel.get('id')),Polygon(shell.exterior,holes),d))
    members.update(i for i,_ in rings)

walls=[];roads=[];trees=[];bridge={}
skip={106359105,106359110,1210765357,1345153821,397792793}
widths={'motorway':15,'trunk':13,'primary':12,'secondary':10,'tertiary':8,'residential':6,
        'service':4,'living_street':5,'unclassified':5,'pedestrian':4,'cycleway':3,
        'footway':1.9,'steps':1.8,'path':1.6,'track':3}
for i,(p,d) in ways.items():
    if len(p)<2:continue
    line=LineString(p)
    if not area.intersects(line.envelope):continue
    if i not in members and ('building' in d or 'building:part' in d) and len(p)>3 and p[0]==p[-1]:
        footprints.append((i,Polygon(p).buffer(0),d))
    if i in [41612547,106304869,106308593,106308561]:
        if i in [41612547,106304869]: p=p[::-1]
        bridge[str(i)]=p
    if i==772191745:
        a,b,c,e=list(Polygon(p).minimum_rotated_rectangle.exterior.coords)[:4]
        if Point(a).distance(Point(b))>Point(a).distance(Point(e)):b,e=e,b
        axis=sorted([LineString(pair).interpolate(.5,normalized=True).coords[0] for pair in [(a,b),(c,e)]])
        bridge[str(i)]=coords(LineString(axis))
    h=d.get('highway')
    wall=d.get('barrier')=='retaining_wall'
    if wall or d.get('man_made')=='embankment' or d.get('embankment')=='dyke' or (d.get('embankment')=='yes' and h in ['cycleway','footway']):
        for g in pieces(line,'LineString'):
            walls.append([i,'wall' if wall else 'dyke',coords(g.segmentize(3))])
    if d.get('natural')=='tree_row':
        for g in pieces(line,'LineString'):
            trees.extend(coords(g.segmentize(9)))
    if not h or i in skip or str(i) in bridge or d.get('area')=='yes': continue
    if d.get('tunnel','no')!='no' or d.get('layer','').startswith('-') or d.get('indoor')=='yes':continue
    key=h.removesuffix('_link')
    if key not in widths:continue
    width=number(d.get('width')) or (number(d.get('lanes'))*3.25 or widths[key])
    if h.endswith('_link'):width=min(width,7)
    for g in pieces(line,'LineString'):
        roads.append([i,h,round(width,2),coords(g)])
for n in raw.iter('node'):
    if tags(n).get('natural')=='tree' and area.contains(Point(nodes[n.get('id')])):
        trees.append(nodes[n.get('id')])

blocks=[]
for i,geom,d in footprints:
    kind=d.get('building',d.get('building:part'))
    if kind in ('no','construction','ruins') or d.get('location')=='underground':continue
    h=number(d.get('height'))
    floors=number(d.get('building:levels'))
    if h: source='height'
    elif floors: source='levels';h=3.2*floors
    elif d.get('name')=='天闊社區': source='estimate';h=32*3.2
    else:
        source='estimate'
        h=3.2*dict(apartments=8,residential=5,office=6,hotel=6,commercial=5,school=4,
                    temple=2,house=3,warehouse=2,roof=1,hut=1,toilets=1).get(kind,3)
    for g in pieces(geom,'Polygon'):
        if g.area<3:continue
        if 'building:part' not in d and source=='estimate':
            parts=union_all([pg for _,pg,pd in footprints if 'building:part' in pd and pg.intersects(g)])
            if not parts.is_empty and g.intersection(parts).area>.45*g.area:h=min(h,6.4)
        rings=[coords(r)[:-1] for r in [g.exterior,*g.interiors]]
        blocks.append([i,round(h,1),source,kind,rings])
# Paint centerlines at 0.34 m/px. Texture coordinates match the DEM outer sample centers.
size=4096
img=Image.new('RGBA',(size,size))
draw=ImageDraw.Draw(img)
scale=size/1400
def stroke(points,w,color):
    pixels=[((x+620)*scale,(1320-y)*scale) for x,y in points]
    draw.line(pixels,fill=color,width=max(1,round(w*scale)),joint='curve')
roads.sort(key=lambda r:r[2])
for edge in [True,False]:
    for i,h,w,p in roads:
        color=('#c78262' if h=='cycleway' else '#d8cbb1' if h in ('steps','footway','pedestrian','track','path')
               else '#737d85' if w>=7 else '#979b9a')
        stroke(p,w+.85 if edge else w,'#dcd6c6' if edge else color)
for i,h,w,p in roads:
    if w>=7:stroke(p,.32,'#f4dfa1' if h in ['primary','secondary','tertiary'] else '#e5e6df')
img.save(out/'streets.png',optimize=True)
data=dict(credit='© OpenStreetMap contributors · ODbL 1.0',origin=[304000,2761000],crs=3826,
          buildings=blocks,walls=walls,bridges=bridge,roads=roads,trees=trees)
(out/'city.json').write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')),encoding='utf8')
print(len(blocks),Counter(b[2] for b in blocks),len(roads),Counter(w[1] for w in walls),len(trees))
print(bridge['772191745'])
