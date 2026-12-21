"""Builds a Vehicle's model for the game from a sand3d program (as dust3D writes them, see suv.py; what they share is
in parts.py).

The program works in millimetres, nose towards -Y; its wheels are the groups named wheel_front and wheel_back. The GLB
holds what the game wants (src/browser/vehicleModel.ts): the Vehicles' toy scale, one mesh `body`, four wheels
`wheel-front-left`... each round its own hub, and `driver`, the group so named, whom an open car shows while someone is
in it; a few opaque materials, the lamps' named headlight and taillight, and the colours in the vertices.

usage: ../dust3D/.venv/bin/python tools/dust3d/build.py tools/dust3d/suv.py public/models/car/suv.glb
"""
import runpy, sys
from collections import defaultdict

import bpy
from mathutils import Matrix, Vector

from flicker import LEVEL, overlaps

# From metres to the models' scale: MODEL_SCALE in src/game/vehicleTypes.ts (its y and z are Blender's z and y).
TO_TOY = Matrix.Diagonal((1 / 1385, 1 / 1647, 1 / 1647, 1))
LAMPS = {'headlight': 'headlight', 'tail_light': 'taillight'}

program, out = sys.argv[1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
runpy.run_path(program)
bpy.context.view_layer.update()

# Few materials, so that a Vehicle takes few draw calls: its colours are in its vertices, and only what shines differently
# (glass, lamps' plastic, chrome) or lights up is a material of its own.
LOOKS = {'matt': (0.6, 0.1), 'gloss': (0.3, 0.2), 'headlight': (0.35, 0), 'taillight': (0.35, 0)}
materials = {}


def look(name):
    if name not in materials:
        made = materials[name] = bpy.data.materials.new(name)
        made.use_nodes = True
        made.use_backface_culling = True
        own = made.node_tree.nodes['Principled BSDF'].inputs
        own['Base Color'].default_value = (1, 1, 1, 1)
        own['Roughness'].default_value, own['Metallic'].default_value = LOOKS[name]
    return materials[name]


def recolour(mesh, part, wheel):
    """Moves the colours of the program's materials into the vertices; leaves it one of the LOOKS for each face."""
    colours, names = [], []
    for slot in mesh.materials:
        shader = next(n for n in slot.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs
        colours.append((*tuple(shader['Base Color'].default_value)[:3], 1))
        shines = slot.name.split(' ')[0] in ('glossy_plastic', 'glass', 'chrome') and not wheel
        names.append(LAMPS.get(part, 'gloss' if shines else 'matt'))
    for old in list(mesh.color_attributes):
        mesh.color_attributes.remove(old)
    layer = mesh.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER')
    for polygon in mesh.polygons:
        for corner in polygon.loop_indices:
            layer.data[corner].color = colours[polygon.material_index]
    mesh.color_attributes.active_color = layer
    for i, name in enumerate(names):
        mesh.materials[i] = look(name)


groups = {}
for ob in [o for o in bpy.data.objects if o.type == 'MESH']:
    above, wheel, driver = ob.parent, None, False
    while above:
        name = above.name.split('.')[0]
        wheel = name if name in ('wheel_front', 'wheel_back') else wheel
        driver = driver or name == 'driver'
        above = above.parent
    evaluated = ob.evaluated_get(bpy.context.evaluated_depsgraph_get())
    mesh = bpy.data.meshes.new_from_object(evaluated)
    world = TO_TOY @ ob.matrix_world
    mesh.transform(world)
    if world.determinant() < 0:
        mesh.flip_normals()
    part = ob.name.split('.')[0]
    recolour(mesh, part, wheel)
    key = 'driver' if driver else 'body'
    if wheel:
        left = sum(v.co.x for v in mesh.vertices) > 0
        key = f"{wheel.replace('_', '-')}-{'left' if left else 'right'}"
    groups.setdefault(key, []).append(mesh)

LIFT = 0.008  # m


def part_level_faces(meshes):
    """Where parts of different colours lie level, their colours would flicker: the one with less of itself in that
    plane stands LIFT out of it."""
    toy = TO_TOY.to_3x3() * 1000  # from metres
    metres = toy.inverted()
    for _ in range(8):
        faces, owners = [], []
        for n, mesh in enumerate(meshes):
            mesh.calc_loop_triangles()
            colours = mesh.color_attributes['Color'].data
            for t in mesh.loop_triangles:
                points = [metres @ mesh.vertices[v].co for v in t.vertices]
                normal = (points[1] - points[0]).cross(points[2] - points[0])
                if normal.length > 1e-7:
                    faces.append((points, normal.normalized(), tuple(round(c, 3) for c in colours[t.loops[0]].color[:3])))
                    owners.append(n)
        lifts = {}
        for i, j, _, at in overlaps(faces):
            if owners[i] == owners[j]:
                continue
            normal = faces[i][1]
            level = lambda p: abs((p - at).dot(normal)) <= LEVEL
            size = defaultdict(float)
            for (points, facing, _), n in zip(faces, owners):
                if n in (owners[i], owners[j]) and facing.dot(normal) > 0.9999 and all(map(level, points)):
                    size[n] += (points[1] - points[0]).cross(points[2] - points[0]).length
            least = min((owners[i], owners[j]), key=lambda n: (round(size[n], 6), n))
            for v in meshes[least].vertices:
                if level(metres @ v.co):
                    lifts[least, v.index] = lifts.get((least, v.index), []) + [normal]
        if not lifts:
            return
        for (n, v), normals in lifts.items():
            ways = []
            for normal in normals:
                if all(normal.dot(w) < 0.99 for w in ways):
                    ways.append(normal)
            meshes[n].vertices[v].co += toy @ (sum(ways, Vector()) * LIFT)


for name in groups:
    if name.startswith('wheel'):
        part_level_faces(groups[name])
part_level_faces(groups['body'] + groups.get('driver', []))

for ob in list(bpy.data.objects):
    bpy.data.objects.remove(ob)

for name, meshes in sorted(groups.items()):
    parts = [bpy.data.objects.new(name, mesh) for mesh in meshes]
    for part in parts:
        bpy.context.scene.collection.objects.link(part)
    with bpy.context.temp_override(active_object=parts[0], object=parts[0], selected_objects=parts, selected_editable_objects=parts):
        bpy.ops.object.join()
    whole = parts[0]
    whole.name = name
    if name.startswith('wheel'):
        corners = [Vector(c) for c in whole.bound_box]
        hub = sum(corners, Vector()) / 8
        whole.data.transform(Matrix.Translation(-hub))
        whole.location = hub
    print(name, 'triangles:', sum(len(p.vertices) - 2 for p in whole.data.polygons))

assert set(groups) - {'driver'} == {'body', *(f'wheel-{e}-{s}' for e in ('front', 'back') for s in ('left', 'right'))}, set(groups)
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=True,
                          export_vertex_color='ACTIVE', export_texcoords=False)
