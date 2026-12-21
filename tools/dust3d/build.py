"""Builds a Vehicle's model for the game from a sand3d program (as dust3D writes them, see suv.py; what they share is
in parts.py).

The program works in millimetres, nose towards -Y; its wheels are the groups named wheel_front and wheel_back. The GLB
holds what the game wants (src/browser/vehicleModel.ts): the Car Kit's toy scale, one mesh `body`, and four wheels
`wheel-front-left`... each round its own hub (and `driver`, the group so named, whom an open car shows while someone is in it); plain opaque materials, the lamps' named headlight and taillight.

usage: ../dust3D/.venv/bin/python tools/dust3d/build.py tools/dust3d/suv.py public/models/car/suv.glb
"""
import runpy, sys

import bpy
from mathutils import Matrix, Vector

# From metres to the models' scale: MODEL_SCALE in src/game/vehicleTypes.ts (its y and z are Blender's z and y).
TO_TOY = Matrix.Diagonal((1 / 1385, 1 / 1647, 1 / 1647, 1))
LAMPS = {'headlight': 'headlight', 'tail_light': 'taillight'}

program, out = sys.argv[1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
runpy.run_path(program)
bpy.context.view_layer.update()

materials = {}


def plain(name, source):
    """A material of the game's own: the program's colour, roughness and metalness, and nothing else (no glass)."""
    shader = next(n for n in source.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs
    colour = tuple(shader['Base Color'].default_value)[:3]
    look = (*colour, shader['Roughness'].default_value, min(shader['Metallic'].default_value, 0.3))
    key = (name, *(round(v, 3) for v in look))
    if key not in materials:
        made = materials[key] = bpy.data.materials.new(name)
        made.use_nodes = True
        made.use_backface_culling = True
        own = made.node_tree.nodes['Principled BSDF'].inputs
        own['Base Color'].default_value = (*colour, 1)
        own['Roughness'].default_value, own['Metallic'].default_value = look[3], look[4]
    return materials[key]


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
    for i, slot in enumerate(mesh.materials):
        mesh.materials[i] = plain(LAMPS.get(part, slot.name.split(' ')[0]), slot)
    key = 'driver' if driver else 'body'
    if wheel:
        left = sum(v.co.x for v in mesh.vertices) > 0
        key = f"{wheel.replace('_', '-')}-{'left' if left else 'right'}"
    groups.setdefault(key, []).append(mesh)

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
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=True)
