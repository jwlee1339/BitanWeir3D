"""Local coordinates in metres. Z is the design elevation."""
import bpy, bmesh, math
from mathutils import Vector

# Material colours are specified in sRGB, Blender stores linear values.
PALETTE = {
    'concrete': ('C6BEB0',0,.78), 'wall': ('DBD5C9',0,.72),
    'spill': ('B5C3C6',0,.68), 'fish': ('8DB8B4',0,.69),
    'tooth': ('EBE4D7',0,.74), 'slab': ('ADACA3',0,.79),
    'gravel': ('888476',0,.98), 'apron': ('AAA492',0,.8),
    'apron1': ('AAA492',0,.8), 'apron2': ('B7B09C',0,.77), 'apron3': ('C9C1AD',0,.8),
    'tetra': ('7C8887',0,.77),'steel': ('769297',.47,.38),
    'dark': ('364953',.36,.47), 'accent': ('DB9149',.35,.42),
    'gate': ('187D83',.32,.34), 'rib': ('28565D',.55,.38),
    'chrome': ('C4D5D5',.7,.25), 'brass': ('CB7637',.4,.46),
    'ground': ('E4E8E7',0,.86)
}
def linear(h):
    def component(s):
        v=int(s,16)/255
        return v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4
    return tuple(component(h[i:i+2]) for i in (0,2,4))+(1.,)

class Geometry:
    def __init__(self):
        self.mats={}
        self.parent=None
        self.collections={}
        self.objects=[]
        for name,(h,metal,rough) in PALETTE.items():
            m=bpy.data.materials.new(name)
            m.diffuse_color=linear(h)
            m.use_nodes=True
            nt=m.node_tree
            bs=nt.nodes.get("Principled BSDF")
            bs.inputs['Base Color'].default_value=m.diffuse_color
            bs.inputs['Roughness'].default_value=rough
            bs.inputs['Metallic'].default_value=metal
            if not metal and name!='ground':
                noise=nt.nodes.new("ShaderNodeTexNoise")
                noise.inputs["Scale"].default_value=7.2
                noise.inputs["Detail"].default_value=3.5
                noise.location=(-650,-160)
                coords=nt.nodes.new("ShaderNodeTexCoord")
                coords.location=(-900,-160)
                nt.links.new(coords.outputs["Object"],noise.inputs["Vector"])
                bump=nt.nodes.new("ShaderNodeBump")
                bump.inputs["Strength"].default_value=.23
                bump.inputs["Distance"].default_value=.019
                bump.location=(-360,-160)
                nt.links.new(noise.outputs["Fac"],bump.inputs["Height"])
                nt.links.new(bump.outputs["Normal"],bs.inputs["Normal"])
            self.mats[name]=m

    def layer(self,key,name,source):
        self.parent=None
        if key not in self.collections:
            c=bpy.data.collections.new(name)
            bpy.context.scene.collection.children.link(c)
            self.collections[key]=c
        self.current=key
        self.group=self.collections[key]
        self.source=source

    def link(self,o):
        self.group.objects.link(o)
        o['part']=self.current
        o['drawing']=self.source
        if self.parent: o.parent=self.parent
        self.objects.append(o)
        return o

    def empty(self,name,pos):
        o=self.link(bpy.data.objects.new(name,None))
        o.location=pos
        o.empty_display_type='PLAIN_AXES'
        o.empty_display_size=.45
        return o

    def mesh(self,name,verts,faces,mat,bevel=0.0):
        # Keep each part editable around its own physical centre.
        v=[Vector(p) for p in verts]
        center=sum(v,Vector())/len(v)
        me=bpy.data.meshes.new(name)
        me.from_pydata([p-center for p in v],[],faces)
        me.validate()
        bm=bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
        bm.to_mesh(me)
        bm.free()
        me.update()
        me.materials.append(self.mats[mat])
        ob=self.link(bpy.data.objects.new(name,me))
        ob.location=center
        if bevel:
            mod=ob.modifiers.new('Edge radius','BEVEL')
            mod.width=bevel
            mod.segments=2
            mod.limit_method='ANGLE'
            mod.angle_limit=.36
            mod.harden_normals=True
        return ob

    def prism(self,name,side1,side2,mat,bevel):
        n=len(side1)
        faces=[tuple(reversed(range(n))),tuple(range(n,n*2))]
        for j in range(n):
            k=(j+1)%n
            faces.append((j,k,k+n,j+n))
        return self.mesh(name,side1+side2,faces,mat,bevel)

    def yz(self,name,x0,x1,points,mat,bevel=.03):
        assert x1>x0, name
        return self.prism(name,[(x0,y,z) for y,z in points],[(x1,y,z) for y,z in points],mat,bevel)

    def xy(self,name,points,z0,z1,mat,bevel=.03):
        assert z1>z0, name
        return self.prism(name,[(x,y,z0) for x,y in points],[(x,y,z1) for x,y in points],mat,bevel)

    def box(self,name,x0,x1,y0,y1,z0,z1,mat,bevel=.03):
        assert x1>x0 and y1>y0 and z1>z0, (name,x0,x1,y0,y1,z0,z1)
        return self.xy(name,[(x0,y0),(x1,y0),(x1,y1),(x0,y1)],z0,z1,mat,bevel)

    def cyl(self,name,p1,p2,r,mat,sides=16):
        a,b=Vector(p1),Vector(p2)
        direction=(b-a).normalized()
        u=direction.orthogonal().normalized()*r
        w=direction.cross(u)
        ring=[math.cos(i*math.tau/sides)*u+math.sin(i*math.tau/sides)*w for i in range(sides)]
        return self.prism(name,[a+p for p in ring],[b+p for p in ring],mat,0)
