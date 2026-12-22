"""Rasterise OSM cover classes on the existing 1.4 km terrain. No photo pixels.

Run with the same OSM XML as prepare_city.py. R/G/B = forest, lawn, built land.
"""
import sys
import json
import xml.etree.ElementTree as ET
from pathlib import Path
from collections import Counter
from PIL import Image, ImageDraw, ImageFilter
from pyproj import Transformer

root = Path(__file__).resolve().parents[1] / 'QA'
city = json.loads((root / 'city.json').read_text(encoding='utf8'))
source = ET.parse(sys.argv[1])
project = Transformer.from_crs(4326, 3826, always_xy=True)
size = 1400
nodes = {}
for node in source.iter('node'):
    e, n = project.transform(float(node.get('lon')), float(node.get('lat')))
    nodes[node.get('id')] = (round(e - 303380), round(2762320 - n))

trees = {'forest', 'wood'}
grass = {'park', 'garden', 'recreation_ground', 'golf_course', 'grass', 'meadow',
         'farmland', 'greenfield', 'common', 'dog_park', 'pitch'}
paved = {'residential', 'commercial', 'industrial', 'retail', 'parking', 'motorcycle_parking'}
shapes = []
for way in source.iter('way'):
    tags = {e.get('v') for e in way.findall('tag')
            if e.get('k') in ('landuse', 'natural', 'leisure', 'amenity')}
    color = ((255, 0, 0) if tags & trees else (0, 255, 0) if tags & grass
             else (0, 0, 205) if tags & paved else None)
    if not color:
        continue
    pts = [nodes[pt.get('ref')] for pt in way.findall('nd')]
    if len(pts) < 4 or pts[-1] != pts[0]:
        continue
    area = abs(sum(x*v-y*u for (x, y), (u, v) in zip(pts, pts[1:])))
    shapes.append((area, pts, color))

mask = Image.new('RGB', (size, size))
draw = ImageDraw.Draw(mask)
for _, points, color in sorted(shapes, reverse=True):
    draw.polygon(points, fill=color)
for _, _, _, kind, rings in city['buildings']:
    if kind == 'roof':
        continue
    points = [(round(x+620), round(1320-y)) for x, y in rings[0]]
    draw.polygon(points, fill=(0, 0, 255))
    draw.line(points+[points[0]], fill=(0, 0, 255), width=7, joint='curve')
mask.filter(ImageFilter.GaussianBlur(1.75)).save(root / 'cover.png', optimize=True)
print('OSM cover polygons', Counter(color for _, _, color in shapes))
