"""Measures the Kenney Car Kit's vehicle models for the simulation's Vehicle types (src/game/vehicleTypes.ts).

For each model: the body's extent (all meshes but the wheels and an open car's driver) and each wheel's centre and radius, in the model's own
units (Y up, nose towards +Z). Prints JSON.

usage: python3 -I tools/measure_vehicles.py MODELS_DIR NAME...
"""
import json, os, struct, sys

COMPONENTS = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def load(path):
    data = open(path, 'rb').read()
    n = struct.unpack_from('<I', data, 12)[0]
    return json.loads(data[20:20 + n]), data[20 + n + 8:]


def matmul(a, b):
    return [[sum(a[i][k] * b[k][j] for k in range(4)) for j in range(4)] for i in range(4)]


def local_matrix(node):
    if 'matrix' in node:
        m = node['matrix']
        return [[m[c * 4 + r] for c in range(4)] for r in range(4)]
    tx, ty, tz = node.get('translation', [0, 0, 0])
    x, y, z, w = node.get('rotation', [0, 0, 0, 1])
    sx, sy, sz = node.get('scale', [1, 1, 1])
    r = [[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
         [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
         [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]
    return [[r[i][0] * sx, r[i][1] * sy, r[i][2] * sz, [tx, ty, tz][i]] for i in range(3)] + [[0, 0, 0, 1]]


def positions(doc, binary, mesh):
    for primitive in doc['meshes'][mesh]['primitives']:
        accessor = doc['accessors'][primitive['attributes']['POSITION']]
        view = doc['bufferViews'][accessor['bufferView']]
        start = view.get('byteOffset', 0) + accessor.get('byteOffset', 0)
        stride = view.get('byteStride', 12)
        for i in range(accessor['count']):
            yield struct.unpack_from('<fff', binary, start + i * stride)


def measure(path):
    doc, binary = load(path)
    body = [[1e9] * 3, [-1e9] * 3]
    wheels = {}

    def visit(index, parent, wheel):
        node = doc['nodes'][index]
        matrix = matmul(parent, local_matrix(node))
        name = node.get('name', '')
        if name.startswith('wheel'):
            wheel = name
            wheels[wheel] = {'hub': [matrix[i][3] for i in range(3)], 'extent': [[1e9] * 3, [-1e9] * 3]}
        if name == 'driver':
            return
        if 'mesh' in node:
            for p in positions(doc, binary, node['mesh']):
                world = [sum(matrix[i][k] * (list(p) + [1])[k] for k in range(4)) for i in range(3)]
                box = wheels[wheel]['extent'] if wheel else body
                for i in range(3):
                    box[0][i] = min(box[0][i], world[i])
                    box[1][i] = max(box[1][i], world[i])
        for child in node.get('children', []):
            visit(child, matrix, wheel)

    identity = [[float(i == j) for j in range(4)] for i in range(4)]
    for root in doc['scenes'][doc.get('scene', 0)]['nodes']:
        visit(root, identity, None)
    return {
        'body': {'min': body[0], 'max': body[1]},
        'wheels': {
            name: {
                'centre': [(wheel['extent'][0][i] + wheel['extent'][1][i]) / 2 for i in range(3)],
                'radius': (wheel['extent'][1][1] - wheel['extent'][0][1]) / 2,
            }
            for name, wheel in sorted(wheels.items())
        },
    }


if __name__ == '__main__':
    folder, *names = sys.argv[1:]
    print(json.dumps({name: measure(os.path.join(folder, name + '.glb')) for name in names}, indent=1))
