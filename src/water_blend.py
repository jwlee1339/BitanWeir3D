"""Apply the viewer's example water strips to a new, editable copy of Bitan_Weir.

blender -b Bitan3D/Bitan_Weir.blend --python-exit-code 1 -P Bitan3D/src/water_blend.py
Optional arguments after -- are the input JSON and output .blend paths.
"""
import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector


ROOT = Path(__file__).resolve().parents[1]
S = bpy.context.scene
FPS = 24


def water_material():
    """Distort a pair of current-aligned noise fields by the SAME advancing phase."""
    m = bpy.data.materials.new('Water | 水紋、流向與白沫')
    m.diffuse_color = (.027, .255, .29, .86)
    if not m.use_nodes:
        m.use_nodes = True
    tree = m.node_tree
    tree.nodes.clear()

    def node(kind, name, x, y):
        n = tree.nodes.new('ShaderNode' + kind)
        n.location = (x, y)
        n.label = n.name = name
        return n

    def source(n, key, v):
        if isinstance(v, bpy.types.NodeSocket):
            tree.links.new(v, n.inputs[key])
        else:
            n.inputs[key].default_value = v

    def scalar(op, name, x, y, a, b, clamp=False):
        n = node('Math', name, x, y)
        n.operation = op
        n.use_clamp = clamp
        source(n, 0, a)
        source(n, 1, b)
        return n.outputs[0]

    def mix(name, x, y, fac, c1, c2):
        n = node('MixRGB', name, x, y)
        for i, v in enumerate((fac, c1, c2)):
            source(n, i, v)
        return n.outputs[0]

    def attribute(name, x, y):
        a = node('Attribute', name, x, y)
        a.attribute_name = name
        n = node('SeparateXYZ', name+' XYZ', x+220, y)
        source(n, 0, a.outputs['Vector'])
        return tuple(n.outputs)

    x_m, s_m, speed = attribute('FlowCoordinates', -1620, 770)
    foam, depth, opacity = attribute('Appearance', -1620, -120)
    clock = node('Value', '展示時間（秒）', -1410, 475)
    clock.outputs[0].driver_add('default_value').driver.expression = f'(frame-1)/{FPS}'
    advect = scalar('MULTIPLY', '紋理偏移', -1210, 520, speed, clock.outputs[0])
    phase = scalar('SUBTRACT', 's − vt', -1020, 705, s_m, advect)
    vec = node('CombineXYZ', '順流相位', -820, 750)
    source(vec, 'X', x_m)
    source(vec, 'Y', phase)

    def noise(name, scale, y, distort):
        v = node('VectorMath', '紋理比例', -610, y)
        v.operation = 'MULTIPLY'
        source(v, 0, vec.outputs[0])
        source(v, 1, scale)
        n = node('TexNoise', name, -405, y)
        n.noise_dimensions = '3D'
        source(n, 'Vector', v.outputs[0])
        source(n, 'Scale', 1.)
        source(n, 'Detail', 4.)
        source(n, 'Roughness', .64)
        source(n, 'Distortion', distort)
        return n.outputs['Fac']

    streaks = noise('順流泡沫', (1.75, .54, 1), 870, .34)
    ripple = noise('表面漣漪', (.81, 2.65, 1), 410, .22)
    roll = scalar('MULTIPLY', '亮部變化', -160, 820, streaks, 2.65)
    froth = scalar('SUBTRACT', '白沫斑紋', 30, 820, roll, .63, True)
    froth = scalar('MULTIPLY', '局部捲氣', 220, 820, froth, foam)
    tint = mix('深淺水色', -100, -100, depth, (.046,.37,.39,1), (.007,.078,.108,1))
    surface = mix('水紋', 180, 240, ripple, tint, (.038,.285,.313,1))
    color = mix('落點白沫', 435, 750, froth, surface, (.92,.995,1.,1))
    h = mix('細部波紋', 425, 270, foam, ripple, streaks)
    bump = node('Bump', '細波法線', 645, 270)
    source(bump, 'Height', h)
    source(bump, 'Strength', .43)
    source(bump, 'Distance', .1)
    dense = scalar('MAXIMUM', '水面不透明度', 645, -50, opacity, froth)
    bsdf = node('BsdfPrincipled', '水面', 890, 750)
    source(bsdf, 'Base Color', color)
    source(bsdf, 'Roughness', .24)
    source(bsdf, 'IOR', 1.333)
    source(bsdf, 'Normal', bump.outputs['Normal'])
    source(bsdf, 'Alpha', dense)
    output = node('OutputMaterial', '材質輸出', 1190, 750)
    source(output, 'Surface', bsdf.outputs[0])
    return m


def create_strip(strip, group, material):
    # Use metre-based coordinates: U across the stream, V along its 3D centreline.
    opts = strip.get('options') or {}
    speed = float(opts.get('speed', 1.))
    depth = float(opts.get('depth', .5))
    alpha = float(opts.get('alpha', .84))
    s = float(opts.get('offset', 0.))
    assert all(map(math.isfinite, (speed, depth, alpha, s))) and speed >= 0
    assert 0 <= depth <= 1 and 0 <= alpha <= 1
    vertices, faces, flow, look = [], [], [], []
    previous = None
    for row in strip['rows']:
        x0,y0,x1,y1,z,f = row[:6]
        assert all(map(math.isfinite, row[:6]))
        a, b = Vector((x0,y0,z)), Vector((x1,y1,z))
        middle = (a+b)*.5
        j = len(vertices)
        if j:
            s += (middle-previous).length
            faces.append((j-2, j-1, j+1, j))
        previous = middle
        vertices.extend((a,b))
        width = (b-a).length
        left = x0 if abs(y1-y0)<1e-6 and x1>x0 else -width*.5
        flow.extend(((left,s,speed),(left+width,s,speed)))
        # The studio floor is a bright backdrop with no surveyed channel upstream.
        # Keep it from showing as a pale stripe through the upstream cutaway.
        if opts.get('part')=='pool' and not opts.get('edge'):
            pool=1.
        elif strip['name'].endswith('.Approach'):
            pool=1.
        elif strip['name'].endswith('.Flow') and opts.get('crest'):
            pool=max(0.,1.-middle.y/opts['crest'])
        else:
            pool=0.
        look.extend([(min(1.,max(0.,f)),depth+pool*(.98-depth),
                      alpha+pool*(.993-alpha))]*2)
    assert faces, strip['name']
    name = 'Water.' + strip['name']
    me = bpy.data.meshes.new(name)
    me.from_pydata(vertices, [], faces)
    me.update()
    if sum(p.normal.z*p.area for p in me.polygons)<0:
        me.flip_normals()
    for p in me.polygons:
        p.use_smooth = True
    for name_attr, vals in [('FlowCoordinates',flow),('Appearance',look)]:
        attr = me.attributes.new(name_attr, 'FLOAT_VECTOR', 'POINT')
        attr.data.foreach_set('vector', [v for triple in vals for v in triple])
    me.materials.append(material)
    ob = bpy.data.objects.new(name, me)
    ob['visual_only'] = True
    ob['strip'] = strip['name']
    ob['part'] = opts.get('part','water')
    ob['texture_speed'] = speed
    ob.visible_shadow = False
    group.objects.link(ob)


def set_views():
    # Render filenames differ from the dry model, even when using render.py.
    cameras = sorted((o for o in S.objects if o.type=='CAMERA'),key=lambda o:o.name)
    for number, cam in enumerate(cameras,9):
        cam.name = f'{number:02}_Water_' + cam.name.split('_',1)[1]
        cam.data.name = cam.name
        if number not in (9,10,15):
            continue
        if number == 10:
            cam['pixels'] = [2300,1060]
        inv = cam.matrix_world.inverted()
        pts = [inv @ (o.matrix_world @ Vector(c)) for o in S.objects
               if o.type=='MESH' and o.name!='Studio.Floor' for c in o.bound_box]
        x0,x1 = min(p.x for p in pts),max(p.x for p in pts)
        y0,y1 = min(p.y for p in pts),max(p.y for p in pts)
        w,h = cam['pixels']
        cam.data.ortho_scale = max(x1-x0,(y1-y0)*w/h)*1.065
        cam.location += cam.matrix_world.to_quaternion() @ Vector(((x0+x1)/2,(y0+y1)/2,0))
    S.camera = cameras[0]
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                sp = area.spaces.active
                sp.shading.type = 'MATERIAL'
                sp.shading.use_scene_world = True
                sp.shading.use_scene_lights = True
                sp.region_3d.view_distance = S.camera.data.ortho_scale*.67
                sp.region_3d.view_location = (106,25,8)


def main():
    args = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    src, dest = map(Path, args or [ROOT/'QA'/'water.json',ROOT/'Bitan_Water.blend'])
    assert Path(bpy.data.filepath).name=='Bitan_Weir.blend'
    assert dest.resolve()!=Path(bpy.data.filepath).resolve() and dest.suffix=='.blend'
    sample = json.loads(src.read_text(encoding='utf-8-sig'))
    assert len(sample['angles'])==5 and sample['strips']
    assert S.unit_settings.system=='METRIC' and S.unit_settings.scale_length==1.
    for i, angle in enumerate(sample['angles'],1):
        assert 0<=angle<=60
        S.objects[f'FG-{i}.Pivot'].rotation_euler.x = math.radians(angle)
    S.render.fps = FPS
    S.frame_start, S.frame_end = 1, FPS*12
    S.sync_mode = 'FRAME_DROP'
    S['status'] = '水流示意，無實測流量。門位固定，水面以紋理表現流向，未進行 CFD 計算。'
    S['example_stage_EL_m'] = float(sample['stage'])
    S['example_angles_deg'] = [float(v) for v in sample['angles']]
    S.render.filepath = '//views/Water_'
    group = bpy.data.collections.new('07   |   示意水流   ·   Water')
    S.collection.children.link(group)
    material = water_material()
    for strip in sample['strips']:
        create_strip(strip, group, material)
    S.frame_set(1)
    bpy.context.view_layer.update()
    set_views()
    S.frame_set(FPS+1)
    assert abs(material.node_tree.nodes['展示時間（秒）'].outputs[0].default_value-1)<1e-5
    S.frame_set(1)
    print(f'Water: {len(group.objects)} strips, {len(sample["angles"])} gates.')
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(dest.resolve()), compress=True)


if __name__=='__main__':
    main()
