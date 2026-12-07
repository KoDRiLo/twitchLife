"""A one-off remake, in Blender, of the Player's sedan's cabin and inside, on the model Forma made
(tools/forma/sedan-classic.forma).

Forma's cabin (round pillars, a roof slab, seats standing on the sill) is taken off. In its place: the frame round the
glass as one shell (roof, pillars A, B and C, the frames of the windows) with the windows cut out of it, so nothing
gapes where its parts meet; and the inside, sunk into the body below the windows: a carpeted floor, door trims with
armrests, two front seats with headrests, a rear bench, a dashboard with its instruments, a steering wheel on its
column, a centre console with the gear lever, and the parcel shelf. The door mirrors are set onto the body. The rest
(the lower body, its lights, the wheels and their names) stays as Forma made it.

usage: blender -b --factory-startup -P tools/blender/sedan-classic-fix.py -- FORMA.glb OUT.glb
"""
import math
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

src, out = sys.argv[sys.argv.index('--') + 1:][:2]

# The model is at the Car Kit's (toy) scale; everything below is in metres. Blender: nose towards -Y, left +X, Z up.
SX, SL = 1 / 1.385, 1 / 1.647
TO_TOY = Matrix.Diagonal((SX, SL, SL, 1))

# The glass cabin as Forma made it (m): its corners, left side (the right mirrors it).
BELT, TOP = 0.855, 1.40
FL, RL = Vector((0.82, -0.80, BELT)), Vector((0.82, 1.20, BELT))
TFL, TRL = Vector((0.70, -0.10, TOP)), Vector((0.70, 0.75, TOP))
CENTRE = Vector((0, 0.2, 1.1))


def side_x(z):
    return FL.x + (TFL.x - FL.x) * (z - BELT) / (TOP - BELT)


def front_y(z):
    return FL.y + (TFL.y - FL.y) * (z - BELT) / (TOP - BELT)


def back_y(z):
    return RL.y + (TRL.y - RL.y) * (z - BELT) / (TOP - BELT)


# --- Materials -----------------------------------------------------------------------------------------------------

def material(name, rgb, roughness=0.8, metallic=0.0):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    shader = m.node_tree.nodes['Principled BSDF']
    shader.inputs['Base Color'].default_value = (*rgb, 1)
    shader.inputs['Roughness'].default_value = roughness
    shader.inputs['Metallic'].default_value = metallic
    return m


# --- Building meshes (in metres, put at toy scale when made) ----------------------------------------------------------

def mesh_object(name, verts, faces, mat):
    me = bpy.data.meshes.new(name)
    me.from_pydata([TO_TOY @ Vector(v) for v in verts], [], faces)
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    obj = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def block(name, centre, size, mat, rot=(0, 0, 0)):
    """A box of `size` about `centre`, turned by `rot` (degrees, about X then Y then Z) round its centre."""
    hx, hy, hz = (s / 2 for s in size)
    turn = (Matrix.Rotation(math.radians(rot[2]), 3, 'Z') @ Matrix.Rotation(math.radians(rot[1]), 3, 'Y')
            @ Matrix.Rotation(math.radians(rot[0]), 3, 'X'))
    corners = [Vector(centre) + turn @ Vector((sx * hx, sy * hy, sz * hz))
               for sx in (-1, 1) for sy in (-1, 1) for sz in (-1, 1)]
    faces = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    return mesh_object(name, corners, faces, mat)


def prism(name, outline, mat, axis=(1, 0, 0), x0=None, x1=None):
    """`outline` (points in the plane across `axis`) drawn out along `axis` from x0 to x1."""
    axis = Vector(axis)
    n = len(outline)
    verts = [Vector(p) + axis * x0 for p in outline] + [Vector(p) + axis * x1 for p in outline]
    faces = [list(range(n)), list(range(2 * n - 1, n - 1, -1))]
    faces += [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    return mesh_object(name, verts, faces, mat)


def cylinder(name, a, b, r, mat, segments=12):
    a, b = Vector(a), Vector(b)
    axis = (b - a).normalized()
    u = axis.orthogonal().normalized()
    v = axis.cross(u)
    ring = [u * math.cos(2 * math.pi * i / segments) + v * math.sin(2 * math.pi * i / segments) for i in range(segments)]
    verts = [a + r * d for d in ring] + [b + r * d for d in ring]
    n = segments
    faces = [list(range(n)), list(range(2 * n - 1, n - 1, -1))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    return mesh_object(name, verts, faces, mat)


def ring(name, centre, axis, radius, thickness, mat, segments=20, sides=6):
    centre, axis = Vector(centre), Vector(axis).normalized()
    u = axis.orthogonal().normalized()
    v = axis.cross(u)
    verts, faces = [], []
    for i in range(segments):
        a = 2 * math.pi * i / segments
        out = u * math.cos(a) + v * math.sin(a)
        for j in range(sides):
            b = 2 * math.pi * j / sides
            verts.append(centre + out * (radius + thickness * math.cos(b)) + axis * thickness * math.sin(b))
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
bpy.ops.import_scene.gltf(filepath=src)
body = bpy.data.objects['body']
glass = bpy.data.objects['glass']
paint = bpy.data.materials['paint']
black = bpy.data.materials['black']
trim = material('trim', (0.08, 0.08, 0.09), roughness=0.9)
carpet = material('carpet', (0.03, 0.03, 0.035), roughness=1.0)
seat = material('seat', (0.09, 0.1, 0.13), roughness=0.95)  # grey-blue velour
dash = material('dash', (0.025, 0.025, 0.03), roughness=0.75)
gauges = material('gauges', (0.75, 0.8, 0.85), roughness=0.4)

# 1. Forma's cabin off: its loose pieces inside (seats, wheel) and the door mirrors standing off the body go.
bm = bmesh.new()
bm.from_mesh(body.data)
# Forma writes every face with its own corners (flat shading): join them up, to find what is joined to what.
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
names = [m.name for m in body.data.materials]
seen, doomed = set(), []
for start in bm.verts:
    if start in seen:
        continue
    island, stack = [], [start]
    seen.add(start)
    while stack:
        v = stack.pop()
        island.append(v)
        for e in v.link_edges:
            w = e.other_vert(v)
            if w not in seen:
                seen.add(w)
                stack.append(w)
    used = {names[f.material_index] for v in island for f in v.link_faces}
    if used <= {'interior', 'black'} and min(v.co.z for v in island) / SL > 0.84:
        doomed += island  # a seat, the steering wheel, a mirror
bmesh.ops.delete(bm, geom=doomed, context='VERTS')

# Forma's round pillars (each a tube about a line, as in its script) and its roof slab: their faces go, and where the
# pillars stood on the body, its top is closed again.
PILLARS = [((0.82, -0.80, BELT), (0.70, -0.10, TOP), 0.035), ((0.81, 0.24, BELT), (0.69, 0.24, TOP), 0.04),
           ((0.82, 1.20, BELT), (0.70, 0.75, TOP), 0.04)]
PILLARS += [((-a[0], a[1], a[2]), (-b[0], b[1], b[2]), r) for a, b, r in PILLARS]


def on_pillar(p):
    for a, b, r in PILLARS:
        a, b = Vector(a), Vector(b)
        t = max(0.0, min(1.0, (p - a).dot(b - a) / (b - a).length_squared))
        if (p - (a + (b - a) * t)).length < r + 0.004:
            return True
    return False


real = lambda v: Vector((v.co.x / SX, v.co.y / SL, v.co.z / SL))
paint_slot = names.index('paint')
old_cabin = [f for f in bm.faces if f.material_index == paint_slot
             and (all(on_pillar(real(v)) for v in f.verts) or min(real(v).z for v in f.verts) > 1.375)]
bmesh.ops.delete(bm, geom=old_cabin, context='FACES')
bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
filled = bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=0)
for f in filled['faces']:
    f.material_index = paint_slot
bmesh.ops.triangulate(bm, faces=filled['faces'])
bm.to_mesh(body.data)
bm.free()

# The well the inside sits in, cut into the body (Forma's floor and dashboard on the sill go with it): down to the
# floor between the doors, and over the rear wheel arches up to the bench. One cutter, made whole first, so the cut
# leaves nothing of it behind.
cut = block('well', (0, 0.04, 0.73), (1.56, 1.64, 0.56), trim)
boolean(cut, block('well', (0, 1.005, 0.92), (1.56, 0.31, 0.28), trim), 'UNION')
boolean(body, cut)

# 2. The frame round the glass: one shell, 2 cm thick (4.5 cm the roof), its windows cut out.
frame = cabin_solid('frame', {'side': 0.02, 'front': 0.02, 'back': 0.02, 'top': 0.045}, BELT - 0.012, paint)
boolean(frame, cabin_solid('inside', {'side': 0.002, 'front': 0.002, 'back': 0.002, 'top': 0.002}, BELT - 0.03, paint))
zb, zt = BELT + 0.05, TOP - 0.065
for m in (1, -1):
    side_normal = Vector((m * 1, 0, 0.22)).normalized()
    def on_side(y, z):
        return Vector((m * side_x(z), y, z))
    front_window = [on_side(front_y(zb) + 0.09, zb), on_side(0.19, zb), on_side(0.19, zt), on_side(front_y(zt) + 0.07, zt)]
    back_window = [on_side(0.31, zb), on_side(back_y(zb) - 0.30, zb), on_side(back_y(zt) - 0.18, zt), on_side(0.31, zt)]
    for outline in (front_window, back_window):
        boolean(frame, prism('window', outline, paint, axis=side_normal, x0=-0.08, x1=0.08))


def across(y_of, z0, z1, inset0, inset1, normal):
    outline = [Vector((side_x(z0) - inset0, y_of(z0), z0)), Vector((-side_x(z0) + inset0, y_of(z0), z0)),
               Vector((-side_x(z1) + inset1, y_of(z1), z1)), Vector((side_x(z1) - inset1, y_of(z1), z1))]
    return prism('window', outline, paint, axis=normal, x0=-0.08, x1=0.08)


boolean(frame, across(front_y, zb, TOP - 0.07, 0.09, 0.07, Vector((0, -0.545, 0.70)).normalized()))
boolean(frame, across(back_y, BELT + 0.06, TOP - 0.07, 0.10, 0.08, Vector((0, 0.545, 0.45)).normalized()))

# The glass: its sides only (its top is under the roof, its bottom would lie across the inside).
gm = glass.data
bm = bmesh.new()
bm.from_mesh(gm)
bmesh.ops.delete(bm, geom=[f for f in bm.faces if abs(f.normal.z) > 0.99], context='FACES')
bm.to_mesh(gm)
bm.free()

# 3. The door mirrors, on the body at the windscreen's foot.
inside = [block('mirror', (m * 0.865, -0.70, 0.888), (0.1, 0.07, 0.085), black) for m in (1, -1)]
inside += [block('mirror-arm', (m * 0.84, -0.70, 0.865), (0.06, 0.04, 0.03), black) for m in (1, -1)]

# 4. The inside.
FLOOR = 0.45
inside.append(block('carpet', (0, 0.04, FLOOR + 0.01), (1.56, 1.64, 0.02), carpet))
# Door trims along the well's sides, an armrest on each door.
for m in (1, -1):
    inside.append(block('door-trim', (m * 0.77, 0.21, 0.66), (0.02, 1.88, 0.40), trim))
    for y0, y1 in ((-0.35, 0.10), (0.42, 0.78)):
        inside.append(block('armrest', (m * 0.745, (y0 + y1) / 2, 0.74), (0.05, y1 - y0, 0.04), seat))
# Front seats: cushion, back leaning back a little, headrest. The driver's on the left.
for m in (1, -1):
    x = m * 0.37
    inside.append(block('seat', (x, 0.02, 0.60), (0.48, 0.48, 0.14), seat, rot=(4, 0, 0)))
    inside.append(block('seat-base', (x, 0.02, 0.50), (0.40, 0.40, 0.10), dash))
    inside.append(block('seat-back', (x, 0.27, 0.92), (0.46, 0.11, 0.58), seat, rot=(-12, 0, 0)))
    inside.append(block('headrest', (x, 0.33, 1.27), (0.26, 0.08, 0.16), seat, rot=(-12, 0, 0)))
# The rear bench, its back leaning under the rear window, and the parcel shelf behind it.
inside.append(block('bench', (0, 0.80, 0.735), (1.46, 0.50, 0.17), seat))
inside.append(block('bench-base', (0, 0.80, 0.56), (1.40, 0.46, 0.22), seat))
inside.append(block('bench-back', (0, 0.90, 0.92), (1.40, 0.09, 0.32), seat, rot=(-18, 0, 0)))
inside.append(block('shelf', (0, 1.08, 0.88), (1.50, 0.16, 0.02), dash))
# The dashboard, under the windscreen across the car (its side profile drawn out across it), its instruments before
# the driver, and between the front seats the console and the gear lever.
inside.append(prism('dashboard', [(0, -0.79, 0.50), (0, -0.46, 0.50), (0, -0.46, 0.78), (0, -0.53, 0.86),
                                  (0, -0.73, 0.87), (0, -0.79, 0.84)], dash, x0=-0.76, x1=0.76))
inside.append(block('hood', (0.37, -0.56, 0.885), (0.36, 0.12, 0.05), dash))
inside.append(block('gauges', (0.37, -0.495, 0.82), (0.30, 0.01, 0.09), gauges, rot=(-20, 0, 0)))
inside.append(block('radio', (0, -0.455, 0.68), (0.20, 0.01, 0.06), gauges))
inside.append(block('console', (0, -0.18, 0.53), (0.22, 0.60, 0.16), dash))
inside.append(cylinder('gear-lever', (0, -0.22, 0.61), (0, -0.25, 0.76), 0.012, black))
inside.append(block('gear-knob', (0, -0.25, 0.775), (0.04, 0.04, 0.04), black))
# The steering wheel before the driver: rim, a bar across it, the hub, and the column into the dashboard.
wheel_at, wheel_axis = Vector((0.37, -0.36, 0.86)), Vector((0, 0.5, 0.866))
inside.append(ring('steering-wheel', wheel_at, wheel_axis, 0.17, 0.018, black))
inside.append(block('spoke', tuple(wheel_at), (0.34, 0.03, 0.02), black, rot=(-60, 0, 0)))
inside.append(block('hub', tuple(wheel_at), (0.08, 0.08, 0.05), black, rot=(-60, 0, 0)))
inside.append(cylinder('column', wheel_at, wheel_at - wheel_axis * 0.22, 0.03, black))

# Nothing of the inside may stand out through the glass.
for part in inside:
    for v in part.data.vertices:
        x, y, z = v.co.x / SX, v.co.y / SL, v.co.z / SL
        if z > BELT + 0.01 and (abs(x) > side_x(z) + 0.001 or y < front_y(z) - 0.001 or y > back_y(z) + 0.001):
            if not part.name.startswith('mirror'):
                print('OUTSIDE', part.name, round(x, 3), round(y, 3), round(z, 3))
                break

# All one body, as before.
parts = [body, frame] + inside
with bpy.context.temp_override(object=body, active_object=body, selected_objects=parts, selected_editable_objects=parts):
    bpy.ops.object.join()
body.name = 'body'

# Plain silver hubcaps that do not mirror the sunset.
hubcap = bpy.data.materials['hubcap'].node_tree.nodes['Principled BSDF']
hubcap.inputs['Base Color'].default_value = (0.55, 0.56, 0.58, 1)
hubcap.inputs['Metallic'].default_value = 0.15
hubcap.inputs['Roughness'].default_value = 0.4

bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=True)
