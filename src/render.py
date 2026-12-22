"""Render the saved model, with an optional draft pass. Example: -- 01 04 draft"""
from pathlib import Path
import bpy,sys
s=bpy.context.scene
root=Path(bpy.data.filepath).parent
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
draft='draft' in args
ids={v for v in args if v.isdecimal()}
try:
    cp=bpy.context.preferences.addons['cycles'].preferences
    cp.compute_device_type='CUDA'
    cp.get_devices()
    for d in cp.devices:
        d.use=d.type=='CUDA'
    if any(d.use for d in cp.devices):s.cycles.device='GPU'
except Exception as e: print(e)
s.cycles.samples=3 if draft else 12
s.render.resolution_percentage=52 if draft else 100
for camera in sorted((ob for ob in s.objects if ob.type=='CAMERA'),key=lambda o:o.name):
    if ids and camera.name[:2] not in ids:continue
    s.camera=camera
    s.render.resolution_x,s.render.resolution_y=camera['pixels']
    s.render.filepath=str((root.parent/'tmp'/'root' if draft else root/'views')/(camera.name+'.png'))
    bpy.ops.render.render(write_still=True)
