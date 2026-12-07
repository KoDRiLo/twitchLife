"""A low-poly sports coupe, made in Blender: low and wedge-shaped, two seats, in bright yellow, with a long sloping
nose, slim headlights, a short glass cabin you see into, side intakes before its wide rear wheels, a rear wing, four
round tail lights and twin exhausts.

Made like the Kenney Car Kit's models the other Vehicles use, at their (toy) scale: the game scales every Vehicle model
by (1.385, 1.647, 1.647) back to metres, so it is drawn here in metres and shrunk by that. Nose towards -Y, left
towards +X, standing on z = 0 (in the GLB: Y up, nose towards +Z). Its four wheels are parts of their own, named as the
game looks for them (wheel-front-left ...), each turning about its own centre; its lights' materials are named
headlight and taillight, so they come on after dark.

usage: blender -b --factory-startup -P tools/blender/coupe-sports.py -- OUT.glb
"""
import math
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

out = sys.argv[sys.argv.index('--') + 1]

SX, SL = 1 / 1.385, 1 / 1.647
TO_TOY = Matrix.Diagonal((SX, SL, SL, 1))

# Real size (m): 4.3 m long, about 1.95 m wide, 1.16 m high; wheelbase 2.6 m.
AXLE_F, AXLE_B = -1.30, 1.30
WHEEL_R, WHEEL_W = 0.33, 0.26
TRACK_F, TRACK_B = 0.80, 0.82

# The glass cabin: its corners, left side (the right mirrors it), from the waist (BELT) to the roof (TOP).
BELT, TOP = 0.74, 1.13
FL, RL = Vector((0.80, -0.70, BELT)), Vector((0.80, 0.95, BELT))
TFL, TRL = Vector((0.62, 0.05, TOP)), Vector((0.62, 0.55, TOP))
CENTRE = Vector((0, 0.15, 0.9))


def side_x(z):
    return FL.x + (TFL.x - FL.x) * (z - BELT) / (TOP - BELT)


def front_y(z):
    return FL.y + (TFL.y - FL.y) * (z - BELT) / (TOP - BELT)


def back_y(z):
    return RL.y + (TRL.y - RL.y) * (z - BELT) / (TOP - BELT)


# --- Materials -----------------------------------------------------------------------------------------------------

def material(name, rgb, roughness=0.8, metallic=0.0, alpha=1.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    shader = m.node_tree.nodes['Principled BSDF']
    shader.inputs['Base Color'].default_value = (*rgb, 1)
    shader.inputs['Roughness'].default_value = roughness
    shader.inputs['Metallic'].default_value = metallic
    m.use_backface_culling = True  # one-sided, as the game draws them
    if alpha < 1:
        shader.inputs['Alpha'].default_value = alpha
        if hasattr(m, 'surface_render_method'):
            m.surface_render_method = 'BLENDED'
        if hasattr(m, 'blend_method'):
            m.blend_method = 'BLEND'
    return m


# --- Building meshes (in metres, put at toy scale when made) ----------------------------------------------------------

def mesh_object(name, verts, faces, mat, origin=Vector()):
    me = bpy.data.meshes.new(name)
    me.from_pydata([TO_TOY @ (Vector(v) - origin) for v in verts], [], faces)
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    obj = bpy.data.objects.new(name, me)
    obj.location = TO_TOY @ origin
    bpy.context.scene.collection.objects.link(obj)
    return obj


def turned(rot):
    return (Matrix.Rotation(math.radians(rot[2]), 3, 'Z') @ Matrix.Rotation(math.radians(rot[1]), 3, 'Y')
            @ Matrix.Rotation(math.radians(rot[0]), 3, 'X'))


def block(name, centre, size, mat, rot=(0, 0, 0)):
    """A box of `size` about `centre`, turned by `rot` (degrees, about X then Y then Z) round its centre."""
    hx, hy, hz = (s / 2 for s in size)
    corners = [Vector(centre) + turned(rot) @ Vector((sx * hx, sy * hy, sz * hz))
               for sx in (-1, 1) for sy in (-1, 1) for sz in (-1, 1)]
    faces = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    return mesh_object(name, corners, faces, mat)


def prism(name, outline, mat, axis=(1, 0, 0), x0=0.0, x1=1.0):
    """`outline` (points in the plane across `axis`) drawn out along `axis` from x0 to x1."""
    axis = Vector(axis)
    n = len(outline)
    verts = [Vector(p) + axis * x0 for p in outline] + [Vector(p) + axis * x1 for p in outline]
    faces = [list(range(n)), list(range(2 * n - 1, n - 1, -1))]
    faces += [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    return mesh_object(name, verts, faces, mat)


def cylinder_mesh(a, b, r, segments=12):
    a, b = Vector(a), Vector(b)
    axis = (b - a).normalized()
    u = axis.orthogonal().normalized()
    v = axis.cross(u)
    ring = [u * math.cos(2 * math.pi * i / segments) + v * math.sin(2 * math.pi * i / segments) for i in range(segments)]
    verts = [a + r * d for d in ring] + [b + r * d for d in ring]
    n = segments
    faces = [list(range(n)), list(range(2 * n - 1, n - 1, -1))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    return verts, faces


def cylinder(name, a, b, r, mat, segments=12):
    return mesh_object(name, *cylinder_mesh(a, b, r, segments), mat)


def ring(name, centre, axis, radius, thickness, mat, segments=18, sides=6):
    centre, axis = Vector(centre), Vector(axis).normalized()
    u = axis.orthogonal().normalized()
    v = axis.cross(u)
    verts, faces = [], []
    for i in range(segments):
        a = 2 * math.pi * i / segments
        outward = u * math.cos(a) + v * math.sin(a)
        for j in range(sides):
            b = 2 * math.pi * j / sides
            verts.append(centre + outward * (radius + thickness * math.cos(b)) + axis * thickness * math.sin(b))
    for i in range(segments):
        for j in range(sides):
            i2, j2 = (i + 1) % segments, (j + 1) % sides
            faces.append((i * sides + j, i2 * sides + j, i2 * sides + j2, i * sides + j2))
    return mesh_object(name, verts, faces, mat)


def boolean(target, cutter, operation='DIFFERENCE'):
    mod = target.modifiers.new('bool', 'BOOLEAN')
    mod.operation = operation
    mod.solver = 'EXACT'
    mod.object = cutter
    if hasattr(mod, 'material_mode'):
        mod.material_mode = 'TRANSFER'
    with bpy.context.temp_override(object=target, active_object=target, selected_objects=[target]):
        bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.data.objects.remove(cutter)


def cabin_solid(name, offsets, bottom, mat):
    """The glass cabin's shape, each face moved out by its offset (m): side, front, back, top; its floor at `bottom`."""
    def plane(a, b, c, d):
        n = (b - a).cross(c - a).normalized()
        if n.dot(a - CENTRE) < 0:
            n = -n
        return n, n.dot(a) + d
    m = lambda p: Vector((-p.x, p.y, p.z))
    left = plane(FL, RL, TFL, offsets['side'])
    right = plane(m(FL), m(RL), m(TFL), offsets['side'])
    front = plane(FL, m(FL), TFL, offsets['front'])
    back = plane(RL, m(RL), TRL, offsets['back'])
    top = (Vector((0, 0, 1)), TOP + offsets['top'])
    floor = (Vector((0, 0, -1)), -bottom)

    def corner(*planes):
        rows = Matrix([tuple(n) for n, _ in planes])
        return rows.inverted() @ Vector([c for _, c in planes])
    verts = [corner(floor, front, left), corner(floor, back, left), corner(floor, back, right), corner(floor, front, right),
             corner(top, front, left), corner(top, back, left), corner(top, back, right), corner(top, front, right)]
    faces = [(0, 1, 2, 3), (4, 7, 6, 5), (0, 4, 5, 1), (3, 2, 6, 7), (0, 3, 7, 4), (1, 5, 6, 2)]
    return mesh_object(name, verts, faces, mat)


# --- The model ------------------------------------------------------------------------------------------------------

bpy.ops.wm.read_factory_settings(use_empty=True)
paint = material('paint', (0.9, 0.5, 0.0), roughness=0.6, metallic=0.1)
black = material('black', (0.02, 0.02, 0.02), roughness=0.6)
arch = material('arch', (0.015, 0.015, 0.015), roughness=0.9)
glass_mat = material('glass', (0.05, 0.07, 0.09), roughness=0.05, metallic=0.2, alpha=0.45)
headlight = material('headlight', (0.5, 0.5, 0.47), roughness=0.5)  # pale by day: after dark it glows
indicator = material('indicator', (0.95, 0.45, 0.02), roughness=0.3)
taillight = material('taillight', (0.6, 0.02, 0.02), roughness=0.5)
plate = material('plate', (0.85, 0.85, 0.8), roughness=0.6)
chrome = material('chrome', (0.6, 0.6, 0.62), roughness=0.25, metallic=0.8)
trim = material('trim', (0.05, 0.05, 0.055), roughness=0.9)
carpet = material('carpet', (0.02, 0.02, 0.02), roughness=1.0)
seat = material('seat', (0.03, 0.03, 0.03), roughness=0.7)
seat_band = material('seat-band', (0.5, 0.25, 0.0), roughness=0.7)
dash = material('dash', (0.02, 0.02, 0.025), roughness=0.7)
gauges = material('gauges', (0.75, 0.8, 0.85), roughness=0.4)
tyre = material('tyre', (0.02, 0.02, 0.02), roughness=0.9)
rim = material('rim', (0.55, 0.56, 0.58), roughness=0.3, metallic=0.6)
hub = material('hub', (0.05, 0.05, 0.05), roughness=0.5)

# 1. The hull: cross-sections from nose to tail (y; half widths and heights of its bottom, shoulder and top), lofted.
SECTIONS = [
    (-2.15, 0.80, 0.22, 0.82, 0.36, 0.70, 0.45),  # the nose: low, square
    (-1.90, 0.90, 0.20, 0.93, 0.50, 0.80, 0.60),
    (-1.30, 0.92, 0.20, 0.95, 0.66, 0.82, 0.77),  # over the front wheels
    (-0.75, 0.92, 0.20, 0.95, 0.67, 0.84, 0.76),  # the windscreen's foot
    (0.40, 0.93, 0.20, 0.97, 0.68, 0.86, 0.76),
    (1.15, 0.96, 0.20, 0.99, 0.74, 0.88, 0.84),  # the rear haunches, wide over the wheels
    (1.90, 0.94, 0.22, 0.96, 0.74, 0.86, 0.86),
    (2.15, 0.90, 0.26, 0.93, 0.72, 0.84, 0.84),  # the tail: cut off square
]
verts, faces = [], []
for y, wb, zb, ws, zs, wt, zt in SECTIONS:
    verts += [(-wb, y, zb), (wb, y, zb), (ws, y, zs), (wt, y, zt), (-wt, y, zt), (-ws, y, zs)]
n = 6
for i in range(len(SECTIONS) - 1):
    for k in range(n):
        faces.append((i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k))
faces += [list(range(n)), [(len(SECTIONS) - 1) * n + k for k in reversed(range(n))]]
body = mesh_object('body', verts, faces, paint)

# The wheel arches, dark inside, and the well the inside sits in, under the cabin.
for axle in (AXLE_F, AXLE_B):
    for m in (1, -1):  # at the sides only: the bonnet and the floor between them stay whole
        boolean(body, cylinder('arch', (m * 0.52, axle, WHEEL_R), (m * 1.2, axle, WHEEL_R), 0.39, arch, segments=16))
boolean(body, block('well', (0, 0.085, 0.70), (1.48, 1.53, 0.60), trim))

# 2. The cabin: its frame one shell round the glass (roof, pillars, window frames), the windows cut out of it.
frame = cabin_solid('frame', {'side': 0.02, 'front': 0.02, 'back': 0.02, 'top': 0.035}, BELT - 0.01, paint)
boolean(frame, cabin_solid('inside', {'side': 0.002, 'front': 0.002, 'back': 0.002, 'top': 0.002}, BELT - 0.03, paint))
for m in (1, -1):
    side_normal = Vector((m * (TOP - BELT), 0, FL.x - TFL.x)).normalized()
    on_side = lambda y, z: Vector((m * side_x(z), y, z))
    zb, zt = 0.83, TOP - 0.055
    window = [on_side(front_y(zb) + 0.08, zb), on_side(back_y(zb) - 0.14, zb),
              on_side(back_y(zt) - 0.10, zt), on_side(front_y(zt) + 0.06, zt)]
    boolean(frame, prism('window', window, paint, axis=side_normal, x0=-0.08, x1=0.08))


def across(y_of, z0, z1, inset0, inset1, normal):
    outline = [Vector((side_x(z0) - inset0, y_of(z0), z0)), Vector((-side_x(z0) + inset0, y_of(z0), z0)),
               Vector((-side_x(z1) + inset1, y_of(z1), z1)), Vector((side_x(z1) - inset1, y_of(z1), z1))]
    return prism('window', outline, paint, axis=normal, x0=-0.08, x1=0.08)


boolean(frame, across(front_y, 0.78, TOP - 0.06, 0.08, 0.06, Vector((0, -(TOP - BELT), TFL.y - FL.y)).normalized()))
boolean(frame, across(back_y, 0.90, TOP - 0.06, 0.10, 0.08, Vector((0, TOP - BELT, RL.y - TRL.y)).normalized()))

# The glass: its sides only (its top is under the roof, its bottom would lie across the inside).
glass = cabin_solid('glass', {'side': 0.0, 'front': 0.0, 'back': 0.0, 'top': 0.0}, BELT, glass_mat)
bm = bmesh.new()
bm.from_mesh(glass.data)
bmesh.ops.delete(bm, geom=[f for f in bm.faces if abs(f.normal.z) > 0.99], context='FACES')
bm.to_mesh(glass.data)
bm.free()

parts = [frame]
# 3. Its face: slim headlights and amber indicators along the nose, the intake under them.
for m in (1, -1):
    parts.append(block('headlight', (m * 0.52, -2.155, 0.40), (0.34, 0.02, 0.05), headlight))
    parts.append(block('indicator', (m * 0.74, -2.155, 0.40), (0.08, 0.02, 0.05), indicator))
parts.append(block('intake', (0, -2.155, 0.29), (1.20, 0.02, 0.09), black))
# Its tail: a black panel with four round tail lights, the number plate, twin exhausts; and the wing over it.
parts.append(block('tail-panel', (0, 2.155, 0.62), (1.56, 0.02, 0.18), black))
for m in (1, -1):
    for x in (0.42, 0.66):
        parts.append(cylinder('taillight', (m * x, 2.15, 0.62), (m * x, 2.175, 0.62), 0.075, taillight))
    parts.append(cylinder('exhaust', (m * 0.26, 1.95, 0.32), (m * 0.26, 2.22, 0.32), 0.045, chrome))
    parts.append(block('wing-post', (m * 0.62, 1.98, 0.95), (0.05, 0.12, 0.22), black))
parts.append(block('plate', (0, 2.16, 0.43), (0.50, 0.02, 0.11), plate))
parts.append(block('wing', (0, 2.0, 1.07), (1.76, 0.30, 0.035), paint, rot=(6, 0, 0)))
# Its sides: black intakes before the rear wheels, the door mirrors.
for m in (1, -1):
    parts.append(block('side-intake', (m * 0.968, 0.66, 0.54), (0.04, 0.32, 0.15), black))
    parts.append(block('mirror', (m * 0.85, -0.50, 0.78), (0.10, 0.07, 0.08), paint))

# 4. The inside: carpet, door trims, two bucket seats (black, an orange band down each), the dashboard and
#    instruments, the steering wheel on the left, the console and gear lever.
FLOOR = 0.40
inside = [block('carpet', (0, 0.085, FLOOR + 0.01), (1.48, 1.53, 0.02), carpet)]
for m in (1, -1):
    x = m * 0.36
    inside.append(block('door-trim', (m * 0.73, 0.085, 0.57), (0.02, 1.53, 0.34), trim))
    inside.append(block('seat', (x, 0.25, 0.48), (0.46, 0.45, 0.14), seat, rot=(6, 0, 0)))
    inside.append(block('seat-back', (x, 0.45, 0.76), (0.44, 0.10, 0.52), seat, rot=(-20, 0, 0)))
    inside.append(block('seat-band', (x, 0.395, 0.78), (0.12, 0.01, 0.40), seat_band, rot=(-20, 0, 0)))
inside.append(prism('dashboard', [(0, -0.68, 0.40), (0, -0.36, 0.40), (0, -0.36, 0.66), (0, -0.45, 0.75),
                                  (0, -0.60, 0.77), (0, -0.66, 0.75)], dash, x0=-0.72, x1=0.72))
inside.append(block('gauges', (0.36, -0.40, 0.70), (0.28, 0.01, 0.08), gauges, rot=(-25, 0, 0)))
inside.append(block('console', (0, -0.05, 0.47), (0.20, 0.62, 0.14), dash))
inside.append(cylinder('gear-lever', (0, -0.10, 0.54), (0, -0.12, 0.66), 0.01, black))
inside.append(block('gear-knob', (0, -0.12, 0.675), (0.035, 0.035, 0.035), chrome))
wheel_at, wheel_axis = Vector((0.36, -0.25, 0.70)), Vector((0, 0.5, 0.866))
inside.append(ring('steering-wheel', wheel_at, wheel_axis, 0.15, 0.016, black))
inside.append(block('spoke', tuple(wheel_at), (0.30, 0.03, 0.02), black, rot=(-60, 0, 0)))
inside.append(cylinder('column', wheel_at, wheel_at - wheel_axis * 0.2, 0.028, black))

# Nothing of the inside may stand out through the glass.
for part in inside:
    for v in part.data.vertices:
        x, y, z = v.co.x / SX, v.co.y / SL, v.co.z / SL
        if z > BELT + 0.01 and (abs(x) > side_x(z) + 0.001 or y < front_y(z) - 0.001 or y > back_y(z) + 0.001):
            print('OUTSIDE', part.name, round(x, 3), round(y, 3), round(z, 3))
            break

everything = [body] + parts + inside
with bpy.context.temp_override(object=body, active_object=body, selected_objects=everything, selected_editable_objects=everything):
    bpy.ops.object.join()
body.name = 'body'

# 5. The wheels: a wide black tyre, a silver rim, a dark hub; one shape, four parts round their own centres.
tyre_v, tyre_f = cylinder_mesh((-WHEEL_W / 2, 0, 0), (WHEEL_W / 2, 0, 0), WHEEL_R, segments=16)
wheel_mesh = None
for name, x, y in (('wheel-front-left', TRACK_F, AXLE_F), ('wheel-front-right', -TRACK_F, AXLE_F),
                   ('wheel-back-left', TRACK_B, AXLE_B), ('wheel-back-right', -TRACK_B, AXLE_B)):
    centre = Vector((x, y, WHEEL_R))
    if wheel_mesh is None:
        tyre_obj = mesh_object(name, [Vector(v) + centre for v in tyre_v], tyre_f, tyre, origin=centre)
        rim_obj = cylinder('rim', centre + Vector((-WHEEL_W / 2 - 0.01, 0, 0)), centre + Vector((WHEEL_W / 2 + 0.01, 0, 0)), 0.21, rim, 10)
        hub_obj = cylinder('hub', centre + Vector((-WHEEL_W / 2 - 0.02, 0, 0)), centre + Vector((WHEEL_W / 2 + 0.02, 0, 0)), 0.06, hub, 8)
        for extra in (rim_obj, hub_obj):  # into the tyre's own frame, round its centre
            extra.data.transform(Matrix.Translation(-(TO_TOY @ centre)) @ Matrix.Translation(extra.location))
            extra.location = tyre_obj.location
        group = [tyre_obj, rim_obj, hub_obj]
        with bpy.context.temp_override(object=tyre_obj, active_object=tyre_obj, selected_objects=group, selected_editable_objects=group):
            bpy.ops.object.join()
        tyre_obj.name = name
        wheel_mesh = tyre_obj.data
    else:
        obj = bpy.data.objects.new(name, wheel_mesh)
        obj.location = TO_TOY @ centre
        bpy.context.scene.collection.objects.link(obj)

bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=True)
