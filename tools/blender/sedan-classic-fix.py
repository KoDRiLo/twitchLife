"""A one-off fix, in Blender, of the Player's sedan as Forma made it (tools/forma/sedan-classic.forma).

Takes off the cabin's round pillars and its roof slab and builds it again as a car's: flat pillars (A, B, C), frames
round the windows and a roof, lying on the glass; brings the seats' backs down below the windows and lightens the
inside; makes the hubcaps plain silver. Everything else (the lower body, lights, wheels, their names) stays as it is.

usage: blender -b --factory-startup -P tools/blender/sedan-classic-fix.py -- IN.glb OUT.glb
"""
import sys

import bmesh
import bpy
from mathutils import Vector

src, out = sys.argv[sys.argv.index('--') + 1:][:2]

# The model is at the Car Kit's (toy) scale; the shapes below are in metres. Blender: nose towards -Y, left +X, Z up.
SX, SL = 1 / 1.385, 1 / 1.647
def toy(p):
    return Vector((p[0] * SX, p[1] * SL, p[2] * SL))

# The glass cabin's corners (m), left side; the right mirrors it.
BELT, TOP = 0.855, 1.40
FL, RL = Vector((0.82, -0.80, BELT)), Vector((0.82, 1.20, BELT))
TFL, TRL = Vector((0.70, -0.10, TOP)), Vector((0.70, 0.75, TOP))
CENTRE = Vector((0, 0.2, 1.1))

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
body = bpy.data.objects['body']
materials = {m.name: m for m in body.data.materials}

bm = bmesh.new()
bm.from_mesh(body.data)
slot = {m.name: i for i, m in enumerate(body.data.materials)}

# 1. Off with the round pillars and the roof: every painted face above the waist (the lower body is lower).
waist = 0.878 * SL
gone = [f for f in bm.faces if f.material_index == slot['paint'] and max(v.co.z for v in f.verts) > waist]
bmesh.ops.delete(bm, geom=gone, context='FACES')
# Where the pillars stood on the body, close what is left open.
open_edges = [e for e in bm.edges if e.is_boundary]
if open_edges:
    filled = bmesh.ops.holes_fill(bm, edges=open_edges, sides=0)
    for f in filled['faces']:
        f.material_index = slot['paint']
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)

# 2. The seats' backs: lower, so they do not fill the windows (front ones to 1.22 m, the rear bench's to 1.12 m).
for v in bm.verts:
    if not any(f.material_index == slot['interior'] for f in v.link_faces):
        continue
    real_y, real_z = v.co.y / SL, v.co.z / SL
    if real_z > 1.2 and 0.2 < real_y < 0.36:
        v.co.z = 1.22 * SL
    elif real_z > 1.1 and 0.78 < real_y < 0.92:
        v.co.z = 1.12 * SL

# 3. The new cabin frame: thin plates lying on the glass, each from a quad on a face of it (m), out from it.
def plate(quad, lift=0.004, thick=0.022):
    centre = sum(quad, Vector()) / 4
    normal = (quad[1] - quad[0]).cross(quad[3] - quad[0]).normalized()
    if normal.dot(centre - CENTRE) < 0:
        normal = -normal
    inner = [bm.verts.new(toy(p + normal * lift)) for p in quad]
    outer = [bm.verts.new(toy(p + normal * (lift + thick))) for p in quad]
    faces = [bm.faces.new(outer), bm.faces.new(list(reversed(inner)))]
    for i in range(4):
        j = (i + 1) % 4
        faces.append(bm.faces.new([inner[i], inner[j], outer[j], outer[i]]))
    for f in faces:
        f.material_index = slot['paint']
    bmesh.ops.recalc_face_normals(bm, faces=faces)

def side_x(z):
    """The side window's plane: how far out it is at height z (m)."""
    return FL.x + (TFL.x - FL.x) * (z - BELT) / (TOP - BELT)

def front_y(z):
    return FL.y + (TFL.y - FL.y) * (z - BELT) / (TOP - BELT)

def back_y(z):
    return RL.y + (TRL.y - RL.y) * (z - BELT) / (TOP - BELT)

def on_side(y, z, mirror):
    return Vector((mirror * side_x(z), y, z))

dy = lambda d: Vector((0, d, 0))
dx = lambda d: Vector((d, 0, 0))
for m in (1, -1):
    f = lambda p: Vector((p.x * m, p.y, p.z))
    fl, rl, tfl, trl = f(FL), f(RL), f(TFL), f(TRL)
    # A pillar, on the side along the windscreen, and round the corner onto it.
    plate([fl, fl + dy(0.09), tfl + dy(0.07), tfl])
    plate([fl, tfl, tfl - dx(0.07 * m), fl - dx(0.09 * m)])
    # C pillar: broad, as the nineties had them, on the side and onto the rear window.
    plate([rl - dy(0.30), rl, trl, trl - dy(0.18)])
    plate([rl, rl - dx(0.10 * m), trl - dx(0.08 * m), trl])
    # B pillar, between the doors' windows.
    plate([on_side(0.19, BELT, m), on_side(0.31, BELT, m), on_side(0.31, TOP, m), on_side(0.19, TOP, m)])
    # The rail under the roof, and the sill along the waist, where the glass meets the body.
    z = TOP - 0.06
    plate([on_side(front_y(z), z, m), on_side(back_y(z), z, m), trl, tfl])
    z = BELT + 0.05
    plate([fl, rl, on_side(back_y(z), z, m), on_side(front_y(z), z, m)])
# The windscreen's and the rear window's frames, top and bottom.
def across(y_of, z0, z1):
    return [Vector((side_x(z0), y_of(z0), z0)), Vector((-side_x(z0), y_of(z0), z0)),
            Vector((-side_x(z1), y_of(z1), z1)), Vector((side_x(z1), y_of(z1), z1))]
plate(across(front_y, TOP - 0.07, TOP))
plate(across(front_y, BELT, BELT + 0.05))
plate(across(back_y, TOP - 0.07, TOP))
plate(across(back_y, BELT, BELT + 0.06))
# The roof: over the glass's top, a little proud of it all round.
o = 0.02
plate([Vector((TFL.x + o, TFL.y - o, TOP)), Vector((-TFL.x - o, TFL.y - o, TOP)),
       Vector((-TRL.x - o, TRL.y + o, TOP)), Vector((TRL.x + o, TRL.y + o, TOP))], lift=0.0, thick=0.045)

bm.normal_update()
bm.to_mesh(body.data)
bm.free()

# 4. Colours: a lighter inside, so its seats read as seats; plain silver hubcaps that do not mirror the sunset.
def base(name, rgba, metallic=None, roughness=None):
    shader = bpy.data.materials[name].node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = rgba
    if metallic is not None:
        shader.inputs['Metallic'].default_value = metallic
    if roughness is not None:
        shader.inputs['Roughness'].default_value = roughness
base('interior', (0.12, 0.105, 0.09, 1), roughness=0.95)
base('hubcap', (0.55, 0.56, 0.58, 1), metallic=0.15, roughness=0.4)

bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=True, export_apply=False)
