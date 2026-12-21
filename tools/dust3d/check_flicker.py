"""Finds faces that would flicker (see flicker.py) in Vehicles' models.

usage: ../dust3D/.venv/bin/python tools/dust3d/check_flicker.py public/models/car/<name>.glb...
"""
import sys
from collections import defaultdict

import bpy
from mathutils import Vector

from flicker import overlaps

SCALE = Vector((1.385, 1.647, 1.647))

for path in sys.argv[1:]:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
    groups = defaultdict(list)
    for ob in bpy.data.objects:
        if ob.type != 'MESH':
            continue
        ob.data.calc_loop_triangles()
        colour = ob.data.color_attributes[0]
        for t in ob.data.loop_triangles:
            points = [Vector(a * b for a, b in zip(ob.matrix_world @ ob.data.vertices[v].co, SCALE)) for v in t.vertices]
            normal = (points[1] - points[0]).cross(points[2] - points[0])
            if normal.length > 1e-7:
                c = colour.data[t.loops[0] if colour.domain == 'CORNER' else t.vertices[0]].color
                groups[ob.name if ob.name.startswith('wheel') else 'body'].append(
                    (points, normal.normalized(), tuple(round(v, 2) for v in c[:3])))
    found = defaultdict(float)
    for name, faces in groups.items():
        for i, j, size, at in overlaps(faces):
            _, normal, colour = faces[i]
            found[name, tuple(round(x, 1) for x in at), tuple(round(x) for x in normal), *sorted((colour, faces[j][2]))] += size
    print(path.split('/')[-1], '' if found else 'clean')
    for (name, at, normal, one, two), size in sorted(found.items(), key=lambda f: -f[1])[:12]:
        print(f'   {size * 1e4:6.0f} cm2 of {name} at {at} facing {normal}: {one} / {two}')
