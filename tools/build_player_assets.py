"""Builds the Player's character and animation files from Quaternius' CC0 packs.

character.glb: the Universal Base Characters male body with a hairstyle and beard (one skeleton), textures shrunk
to 1024 px (colour as JPEG), the roughness map and unused vertex attributes dropped.
animations.glb: the Universal Animation Library skeleton and only the clips the game plays; tracks reduced to bone
rotations and the pelvis' movement, so the clips keep the character's own proportions.

usage: python3 -I tools/build_player_assets.py BODY.gltf HAIR.gltf BEARD.gltf UAL.glb OUT_DIR
"""
import io, json, os, struct, sys
from PIL import Image

TEXTURE_SIZE = 1024
KEEP_ATTRIBUTES = {'POSITION', 'NORMAL', 'TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0'}
CLIPS = {
    'Idle_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop', 'Jump_Loop', 'Jump_Land', 'Swim_Idle_Loop', 'Interact',
    'Sitting_Exit', 'Punch_Jab', 'Punch_Cross', 'Push_Loop', 'Pistol_Idle_Loop', 'Pistol_Aim_Neutral',
    'Pistol_Shoot', 'Pistol_Reload',
}
COMPONENTS = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
SIZES = {5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4}


class Source:
    """A glTF or GLB file: its JSON and its binary data."""

    def __init__(self, path):
        self.dir = os.path.dirname(path)
        if path.endswith('.glb'):
            data = open(path, 'rb').read()
            n = struct.unpack_from('<I', data, 12)[0]
            self.doc = json.loads(data[20:20 + n])
            self.bin = data[20 + n + 8:]
        else:
            self.doc = json.load(open(path))
            self.bin = open(os.path.join(self.dir, self.doc['buffers'][0]['uri']), 'rb').read()

    def accessor_bytes(self, index):
        acc = self.doc['accessors'][index]
        view = self.doc['bufferViews'][acc['bufferView']]
        assert 'byteStride' not in view and 'sparse' not in acc
        size = COMPONENTS[acc['type']] * SIZES[acc['componentType']] * acc['count']
        start = view.get('byteOffset', 0) + acc.get('byteOffset', 0)
        return self.bin[start:start + size]


class Output:
    """A GLB being written: copies accessors and images in from sources."""

    def __init__(self):
        self.doc = {'asset': {'version': '2.0', 'generator': 'coral-bay build_player_assets.py'}, 'scene': 0,
                    'scenes': [{'nodes': []}], 'nodes': [], 'buffers': [{'byteLength': 0}], 'bufferViews': [],
                    'accessors': []}
        self.bin = bytearray()

    def blob(self, data, target=None):
        while len(self.bin) % 4:
            self.bin.append(0)
        view = {'buffer': 0, 'byteOffset': len(self.bin), 'byteLength': len(data)}
        if target:
            view['target'] = target
        self.bin += data
        self.doc['bufferViews'].append(view)
        return len(self.doc['bufferViews']) - 1

    def accessor(self, source, index, target=None):
        acc = dict(source.doc['accessors'][index])
        acc.pop('byteOffset', None)
        acc['bufferView'] = self.blob(source.accessor_bytes(index), target)
        self.doc['accessors'].append(acc)
        return len(self.doc['accessors']) - 1

    def write(self, path):
        while len(self.bin) % 4:
            self.bin.append(0)
        self.doc['buffers'][0]['byteLength'] = len(self.bin)
        text = json.dumps(self.doc, separators=(',', ':')).encode()
        text += b' ' * (-len(text) % 4)
        with open(path, 'wb') as f:
            f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(text) + 8 + len(self.bin)))
            f.write(struct.pack('<II', len(text), 0x4E4F534A) + text)
            f.write(struct.pack('<II', len(self.bin), 0x004E4942) + bytes(self.bin))


def character(body_path, extra_paths, out_path):
    body = Source(body_path)
    out = Output()
    # The skeleton (and every other node) as the body has it, meshes added below.
    for node in body.doc['nodes']:
        out.doc['nodes'].append({k: v for k, v in node.items() if k not in ('mesh', 'skin')})
    out.doc['scenes'][0]['nodes'] = list(body.doc['scenes'][0]['nodes'])
    joint_index = {body.doc['nodes'][j]['name']: j for j in body.doc['skins'][0]['joints']}
    armature = body.doc['scenes'][0]['nodes'][0]
    out.doc.update(meshes=[], skins=[], materials=[], textures=[], images=[], samplers=[{'magFilter': 9729, 'minFilter': 9987}])
    materials, images = {}, {}

    def image(source, index, normal):
        uri = source.doc['images'][index]['uri']
        key = uri.replace('_png.png', '.png')
        if key not in images:
            path = os.path.join(source.dir, uri)
            if not os.path.exists(path):  # some files name a "_png.png" copy the pack does not ship
                path = os.path.join(source.dir, key)
            picture = Image.open(path)
            picture.thumbnail((TEXTURE_SIZE, TEXTURE_SIZE), Image.LANCZOS)
            data = io.BytesIO()
            picture.convert('RGB').save(data, 'JPEG', quality=92 if normal else 85)
            out.doc['images'].append({'name': os.path.splitext(key)[0], 'mimeType': 'image/jpeg',
                                      'bufferView': out.blob(data.getvalue())})
            out.doc['textures'].append({'sampler': 0, 'source': len(out.doc['images']) - 1})
            images[key] = len(out.doc['textures']) - 1
        return images[key]

    def material(source, index):
        m = source.doc['materials'][index]
        if m['name'] not in materials:
            pbr = m['pbrMetallicRoughness']
            texture = lambda ref, normal=False: image(source, source.doc['textures'][ref['index']]['source'], normal)
            out.doc['materials'].append({
                'name': m['name'],
                'normalTexture': {'index': texture(m['normalTexture'], True)},
                'pbrMetallicRoughness': {'baseColorTexture': {'index': texture(pbr['baseColorTexture'])},
                                         'metallicFactor': 0, 'roughnessFactor': pbr.get('roughnessFactor', 0.7)},
            })
            materials[m['name']] = len(out.doc['materials']) - 1
        return materials[m['name']]

    for source in [body] + [Source(p) for p in extra_paths]:
        names = [n['name'] for n in source.doc['nodes']]
        skin = source.doc['skins'][0]
        out.doc['skins'].append({
            'joints': [joint_index[names[j]] for j in skin['joints']],
            'inverseBindMatrices': out.accessor(source, skin['inverseBindMatrices']),
        })
        for node in source.doc['nodes']:
            if 'mesh' not in node:
                continue
            mesh = source.doc['meshes'][node['mesh']]
            primitives = []
            for p in mesh['primitives']:
                primitives.append({
                    'attributes': {k: out.accessor(source, v, 34962) for k, v in p['attributes'].items() if k in KEEP_ATTRIBUTES},
                    'indices': out.accessor(source, p['indices'], 34963),
                    'material': material(source, p['material']),
                })
            out.doc['meshes'].append({'name': node['name'], 'primitives': primitives})
            out.doc['nodes'].append({'name': node['name'], 'mesh': len(out.doc['meshes']) - 1, 'skin': len(out.doc['skins']) - 1})
            out.doc['nodes'][armature].setdefault('children', []).append(len(out.doc['nodes']) - 1)
    out.write(out_path)


def animations(ual_path, out_path):
    ual = Source(ual_path)
    out = Output()
    for node in ual.doc['nodes']:
        out.doc['nodes'].append({k: v for k, v in node.items() if k not in ('mesh', 'skin')})
    out.doc['scenes'][0]['nodes'] = list(ual.doc['scenes'][0]['nodes'])
    names = [n.get('name') for n in ual.doc['nodes']]
    out.doc['animations'] = []
    found = set()
    for anim in ual.doc['animations']:
        if anim['name'] not in CLIPS:
            continue
        found.add(anim['name'])
        samplers, channels, copied = [], [], {}
        for ch in anim['channels']:
            path, node = ch['target']['path'], names[ch['target']['node']]
            if not (path == 'rotation' or (path == 'translation' and node == 'pelvis')):
                continue
            s = anim['samplers'][ch['sampler']]
            for key in ('input', 'output'):
                if s[key] not in copied:
                    copied[s[key]] = out.accessor(ual, s[key])
            samplers.append({'input': copied[s['input']], 'output': copied[s['output']], 'interpolation': s.get('interpolation', 'LINEAR')})
            channels.append({'sampler': len(samplers) - 1, 'target': ch['target']})
        out.doc['animations'].append({'name': anim['name'], 'samplers': samplers, 'channels': channels})
    assert found == CLIPS, CLIPS - found
    out.write(out_path)


if __name__ == '__main__':
    body, hair, beard, ual, out_dir = sys.argv[1:]
    character(body, [hair, beard], os.path.join(out_dir, 'character.glb'))
    animations(ual, os.path.join(out_dir, 'animations.glb'))
