"""Run from Blender 5.3 in background. Use -- draft for a fast camera proof."""
from pathlib import Path
import bpy, bmesh, json, math, sys
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'src'))
import geometry, weir, fishway, apron
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
bpy.ops.wm.read_factory_settings(use_empty=True)
prefs=bpy.context.preferences
prefs.filepaths.save_version=0
s=bpy.context.scene
s.unit_settings.system='METRIC'
s.unit_settings.length_unit='METERS'
s['source']='Bitan Weir / Nov 2019 / D-101–112, D-117, B-001–006'
s['coordinates']='X toward right bank; Y downstream; Z design EL (m). Axis Y=1.50.'
s['status']='Geometry for review, simplified detail. No surveyed bed or water.'
g=geometry.Geometry()
hinges=weir.build(g)
g.layer('fish','05   |   魚道與平台   ·   Fishway','D-110–112 / LS-005')
fishway.build(g)
g.layer('bed','06   |   下游護床工   ·   Apron','D-117 / D-101–104')
apron.build(g)
bpy.context.view_layer.update()

def audit():
    errors=[]
    dg=bpy.context.evaluated_depsgraph_get()
    tro=0
    for o in g.objects:
        if o.type!='MESH': continue
        bm=bmesh.new()
        bm.from_object(o,dg)
        tro+=sum(len(p.verts)-2 for p in bm.faces)
        if any(not e.is_manifold for e in bm.edges) or bm.calc_volume(signed=True)<=0:
            errors.append(o.name)
        bm.free()
    # Check individual leaf faces at raised, partial and lowered positions.
    poses=[]
    def bounds(o):
        obj=o.evaluated_get(bpy.context.evaluated_depsgraph_get())
        pts=[obj.matrix_world@Vector(v) for v in obj.bound_box]
        return [[round(min(a),5),round(max(a),5)] for a in zip(*pts)]
    before=[h.matrix_world.translation.copy() for h in hinges]
    clearance=99
    base_profile=weir.top(True)
    for deg in range(0,int(weir.TILT)+1,5):
        for h in hinges: h.rotation_euler.x=math.radians(deg)
        bpy.context.view_layer.update()
        for i,h in enumerate(hinges):
            key=h.name.split('.')[0]
            assert (h.matrix_world.translation-before[i]).length<1e-4
            b=bounds(s.objects[key+'.Skin'])
            if i in (0,4):
                # Check sampled vertices of both moving leaf types against the sill profile.
                for ob in h.children:
                    if ob.type!='MESH': continue
                    for pt in ob.data.vertices:
                        _,y,z=ob.matrix_world@pt.co
                        for (u,f),(v,l) in zip(base_profile,base_profile[1:]):
                            if u<=y<=v and u<v:
                                gap=z-(f+(l-f)*(y-u)/(v-u))
                                clearance=min(clearance,gap)
                                assert gap>0, (ob.name,deg,y,z,gap)
                                break
            assert abs(b[0][1]-b[0][0]-h['panel_width_m'])<1e-3 and b[2][0]>10.25
            if deg==weir.TILT: assert abs(b[2][1]-13.5)<.002,(key,b)
            for k in range(2):
                rod=s.objects[f'{key}.Ram{k}']
                end=rod.matrix_world@Vector((0,1,0))
                assert (end-s.objects[rod['joint']].matrix_world.translation).length<.002
            poses.append(dict(id=key,degrees=deg,skin_bounds_XYZ=b,pivot=list(h.location)))
    assert sum(b-a for _,a,b,_ in weir.BAYS)+len(weir.PIER_X)*2==201
    # Rays through the downstream lateral slot, looking from the final pool towards FG-5.
    dg=bpy.context.evaluated_depsgraph_get()
    rays=0
    for z in (4.50,4.68,4.85):
        for cm in range(1,30):
            hit,_,_,_,ob,_=s.ray_cast(dg,Vector((202.5,53+cm/100,z)),Vector((-1,0,0)),distance=4)
            assert not hit, (ob.name,cm,z)
            rays+=1
        for y in (52.95,53.35):
            hit,_,_,_,ob,_=s.ray_cast(dg,Vector((202.5,y,z)),Vector((-1,0,0)),distance=4)
            assert hit and ob.name=='Fish.Slot.Outlet'
    d={'units':'m','envelope_width_nominal':216,'main_structure_width':201,'clear_width_sum':181,
       'bays_X0_X1_teeth':weir.BAYS,'pier_centres':weir.PIER_X,'poses':poses,
       'leaf_sample_min_vertical_gap_m':clearance,'outlet_clear_rays':rays,
       'outlet_slot_Y_m':[53,53.30],'outlet_EL_samples_m':[4.50,4.68,4.85],
       'mesh_count':sum(o.type=='MESH' for o in g.objects),'triangles':tro,'non_manifold_or_reversed':errors}
    (ROOT/'QA'/'geometry.json').write_text(json.dumps(d,indent=2),encoding='utf8')
    print('Geometry',d['mesh_count'],'meshes',tro,'triangles. Check:',errors[:10])
    assert not errors,errors[:10]
audit()

# Cameras use orthographic projection to avoid distorting dimensions.
views=[
 ('01_Overview',(107,23,6),(.46,1,.93),229,2080,1080),
 ('02_Plan',(108,27.5,7),(0,-.01,1),229,2300,760),
 ('03_Gate',(64,7.7,11),(-.44,1,.72),29.5,1620,980),
 ('04_Fishway',(204.5,26,8),(-1,.37,1.4),65,1800,1100),
 ('05_Fixed',(30,11.8,10),(-.58,1,.95),57,1640,980),
 ('06_Apron',(107,30,7),(.33,1,1.26),138,1760,900),
 ('07_Upstream',(108,14,8),(.12,-1,.39),229,2200,660),
 ('08_FG5',(195,11,10),(-.52,1,1.12),36,1640,980)]
rig=bpy.data.collections.new('90   |   檢視鏡頭與照明   ·   Studio')
s.collection.children.link(rig)
def aim(o,target,d):
    d=Vector(d).normalized()
    o.location=Vector(target)+d*320
    o.rotation_euler=(-d).to_track_quat('-Z','Y').to_euler()
for name,ctr,dr,scale,w,h in views:
    c=bpy.data.cameras.new(name)
    ob=bpy.data.objects.new(name,c)
    rig.objects.link(ob)
    c.type='ORTHO'
    c.ortho_scale=scale
    c.clip_end=1500
    c.display_size=2
    aim(ob,ctr,dr)
    if name=='02_Plan':
        ob.location=(108,27.5,327)
        ob.rotation_euler=(0,0,0)
    ob['pixels']=[w,h]
    ob.hide_set(True)
s.camera=s.objects[views[0][0]]
world=bpy.data.worlds.new('Soft daylight')
world.use_nodes=True
world.node_tree.nodes['Background'].inputs['Color'].default_value=(.79,.87,1,1)
world.node_tree.nodes['Background'].inputs['Strength'].default_value=.50
s.world=world
sun=bpy.data.lights.new('Key','SUN')
sun.energy=3.2
sun.angle=.105
sun.color=(1,.925,.80)
light=bpy.data.objects.new('Key',sun)
rig.objects.link(light)
aim(light,(100,20,0),(-.84,.26,1))
light.hide_set(True)
g.layer('stage','91   |   展示底面   ·   Studio floor','Display only, not river terrain')
stage=g.box('Studio.Floor',-350,550,-350,400,-.4,1.1,'ground',0)
stage.hide_set(True)
stage.hide_select=True
s.render.engine='CYCLES'
s.cycles.samples=10
s.cycles.use_denoising=True
s.cycles.max_bounces=3
s.cycles.diffuse_bounces=2
s.cycles.use_adaptive_sampling=True
s.render.resolution_x=views[0][-2]
s.render.resolution_y=views[0][-1]
s.render.resolution_percentage=100
s.render.image_settings.file_format='PNG'
s.view_settings.view_transform='AgX'
s.view_settings.look='AgX - Medium High Contrast'
s.view_settings.exposure=.02
s.render.filepath='//views/'
s.render.film_transparent=False
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            sp=area.spaces.active
            sp.clip_end=3000
            sp.clip_start=.05
            sp.overlay.show_overlays=False
            sp.shading.type='SOLID'
            sp.shading.color_type='MATERIAL'
            sp.shading.show_cavity=True
            sp.shading.cavity_type='BOTH'
            sp.shading.curvature_ridge_factor=1.35
            sp.shading.curvature_valley_factor=1.55
            sp.shading.show_object_outline=False
            sp.region_3d.view_distance=149
            sp.region_3d.view_location=(107,23,6)
            sp.region_3d.view_rotation=s.camera.rotation_euler.to_quaternion()
            sp.region_3d.view_perspective='ORTHO'
bpy.context.view_layer.objects.active=hinges[0]
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'Bitan_Weir.blend'),compress=True)
# Base colours can be represented in glTF. Keep the procedural concrete bump in Blender only.
for mat in g.mats.values():
    nodes=mat.node_tree.nodes
    for node in list(nodes):
        if node.type not in ('BSDF_PRINCIPLED','OUTPUT_MATERIAL'): nodes.remove(node)
for obj in g.objects:
    obj.select_set(obj!=stage)
bpy.ops.export_scene.gltf(filepath=str(ROOT/'Bitan_Weir.glb'),use_selection=True,export_format='GLB',
                          export_yup=True,export_apply=True,export_extras=True,export_animations=False,
                          export_texcoords=False,export_cameras=False,export_lights=False)
print('Saved model.')
