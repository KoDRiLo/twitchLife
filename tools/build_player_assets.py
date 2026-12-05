"""Builds the Player's and the Pedestrians' character and animation files from Quaternius' CC0 packs.

player/character.glb: the Universal Base Characters male body with a hairstyle and beard (one skeleton), textures
shrunk to 1024 px (colour as JPEG), the roughness map and unused vertex attributes dropped.
pedestrians/male.glb, pedestrians/female.glb: each body the same way, with every hairstyle a Pedestrian of it may
wear (the game shows one of them).
player/animations.glb: the Universal Animation Library skeleton and only the clips the game plays; tracks reduced to
bone rotations and the pelvis' movement, so the clips keep the character's own proportions. The Pedestrians play them
too.

usage: python3 -I tools/build_player_assets.py BASE_CHARACTERS_DIR UAL.glb MODELS_DIR
  BASE_CHARACTERS_DIR: the "Universal Base Characters[Standard]" folder out of its zip; UAL.glb: the Universal
  Animation Library's "Unreal-Godot/UAL1_Standard.glb"; MODELS_DIR: public/models.
"""
import io, json, os, struct, sys
from PIL import Image

TEXTURE_SIZE = 1024
# The pack's roughness map is left out; the body takes this roughness instead (materials that set one keep theirs).
BODY_ROUGHNESS = 0.7
KEEP_ATTRIBUTES = {'POSITION', 'NORMAL', 'TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0'}
# The animations the game plays: keep in step with the clip names in src/browser/playerModel.ts and
# src/browser/pedestrianModels.ts.
CLIPS = {
    'Idle_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop', 'Jump_Loop', 'Jump_Land', 'Swim_Idle_Loop', 'Interact',
    'Sitting_Exit', 'Punch_Jab', 'Punch_Cross', 'Push_Loop', 'Pistol_Idle_Loop', 'Pistol_Aim_Neutral',
    'Pistol_Shoot', 'Pistol_Reload', 'Walk_Loop', 'Hit_Chest', 'Death01',
}
# Each character: its body, and the hairstyles it wears (the Player's all at once; a Pedestrian's one or two of them).
BODIES = 'Base Characters/Godot - UE'
HAIR = 'Hairstyles/Rigged to Head Bone/glTF (Godot -Unreal)'
CHARACTERS = {
    'player/character.glb': ('Superhero_Male_FullBody', ['Hair_SimpleParted', 'Hair_Beard']),
    'pedestrians/male.glb': ('Superhero_Male_FullBody', ['Hair_SimpleParted', 'Hair_Buzzed', 'Hair_Long', 'Hair_Beard']),
    'pedestrians/female.glb': ('Superhero_Female_FullBody', ['Hair_Buns', 'Hair_BuzzedFemale', 'Hair_Long']),
}
# glTF and GLB numbers.
ARRAY_BUFFER, ELEMENT_ARRAY_BUFFER = 34962, 34963
LINEAR, LINEAR_MIPMAP_LINEAR = 9729, 9987
GLB_MAGIC, JSON_CHUNK, BIN_CHUNK = 0x46546C67, 0x4E4F534A, 0x004E4942
COMPONENTS = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
SIZES = {5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4}


class Source:
    """A glTF or GLB file: its JSON and its binary data."""

    def __init__(self, path):
        self.dir = os.path.dirname(path)
        if path.endswith('.glb'):
            data = open(path, 'rb').read()
            json_length = struct.unpack_from('<I', data, 12)[0]
            self.doc = json.loads(data[20:20 + json_length])
            self.bin = data[20 + json_length + 8:]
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

    def pad(self):
        while len(self.bin) % 4:
            self.bin.append(0)

    def skeleton_from(self, source):
        """Every node of `source` but its meshes (added separately, if at all); returns where each node went."""
        nodes = source.doc['nodes']
        new_index = {}
        for old, node in enumerate(nodes):
            if 'mesh' not in node:
                new_index[old] = len(self.doc['nodes'])
                self.doc['nodes'].append(dict(node))
        for node in self.doc['nodes']:
            if 'children' in node:
                node['children'] = [new_index[child] for child in node['children'] if child in new_index]
        self.doc['scenes'][0]['nodes'] = [new_index[root] for root in source.doc['scenes'][0]['nodes'] if root in new_index]
        return new_index

    def blob(self, data, target=None):
        self.pad()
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
        self.pad()
        self.doc['buffers'][0]['byteLength'] = len(self.bin)
        text = json.dumps(self.doc, separators=(',', ':')).encode()
        text += b' ' * (-len(text) % 4)
        with open(path, 'wb') as f:
            f.write(struct.pack('<III', GLB_MAGIC, 2, 12 + 8 + len(text) + 8 + len(self.bin)))
            f.write(struct.pack('<II', len(text), JSON_CHUNK) + text)
            f.write(struct.pack('<II', len(self.bin), BIN_CHUNK) + bytes(self.bin))


def character(body_path, extra_paths, out_path):
    body = Source(body_path)
    out = Output()
    # The skeleton as the body has it; the meshes are added below.
    out.skeleton_from(body)
    joint_index = {node['name']: index for index, node in enumerate(out.doc['nodes'])}
    armature = out.doc['scenes'][0]['nodes'][0]
    out.doc.update(meshes=[], skins=[], materials=[], textures=[], images=[], samplers=[{'magFilter': LINEAR, 'minFilter': LINEAR_MIPMAP_LINEAR}])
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
        original = source.doc['materials'][index]
        name = original['name']
        if name not in materials:
            assert original.get('alphaMode', 'OPAQUE') == 'OPAQUE'  # colour textures lose their alpha as JPEG
            pbr = original['pbrMetallicRoughness']
            texture = lambda ref, normal=False: image(source, source.doc['textures'][ref['index']]['source'], normal)
            out.doc['materials'].append({
                'name': name,
                'doubleSided': original.get('doubleSided', False),  # hair is made of single-sided cards
                'normalTexture': {'index': texture(original['normalTexture'], True)},
                'pbrMetallicRoughness': {'baseColorTexture': {'index': texture(pbr['baseColorTexture'])},
                                         'metallicFactor': 0,
                                         'roughnessFactor': pbr.get('roughnessFactor', BODY_ROUGHNESS)},
            })
            materials[name] = len(out.doc['materials']) - 1
        return materials[name]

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
            for primitive in mesh['primitives']:
                primitives.append({
                    'attributes': {name: out.accessor(source, index, ARRAY_BUFFER)
                                   for name, index in primitive['attributes'].items() if name in KEEP_ATTRIBUTES},
                    'indices': out.accessor(source, primitive['indices'], ELEMENT_ARRAY_BUFFER),
                    'material': material(source, primitive['material']),
                })
            out.doc['meshes'].append({'name': node['name'], 'primitives': primitives})
            out.doc['nodes'].append({'name': node['name'], 'mesh': len(out.doc['meshes']) - 1, 'skin': len(out.doc['skins']) - 1})
            out.doc['nodes'][armature].setdefault('children', []).append(len(out.doc['nodes']) - 1)
    out.write(out_path)


def animations(ual_path, out_path):
    ual = Source(ual_path)
    out = Output()
    new_index = out.skeleton_from(ual)
    names = [n.get('name') for n in ual.doc['nodes']]
    out.doc['animations'] = []
    found = set()
    for anim in ual.doc['animations']:
        if anim['name'] not in CLIPS:
            continue
        found.add(anim['name'])
        samplers, channels, copied = [], [], {}
        for channel in anim['channels']:
            path, node = channel['target']['path'], names[channel['target']['node']]
            if not (path == 'rotation' or (path == 'translation' and node == 'pelvis')):
                continue
            sampler = anim['samplers'][channel['sampler']]
            for key in ('input', 'output'):
                if sampler[key] not in copied:
                    copied[sampler[key]] = out.accessor(ual, sampler[key])
            samplers.append({'input': copied[sampler['input']], 'output': copied[sampler['output']],
                             'interpolation': sampler.get('interpolation', 'LINEAR')})
            channels.append({'sampler': len(samplers) - 1, 'target': {'node': new_index[channel['target']['node']], 'path': path}})
        out.doc['animations'].append({'name': anim['name'], 'samplers': samplers, 'channels': channels})
    assert found == CLIPS, CLIPS - found
    out.write(out_path)


if __name__ == '__main__':
    pack, ual, models = sys.argv[1:]
    for out, (body, hairs) in CHARACTERS.items():
        os.makedirs(os.path.dirname(os.path.join(models, out)), exist_ok=True)
        character(os.path.join(pack, BODIES, body + '.gltf'), [os.path.join(pack, HAIR, hair + '.gltf') for hair in hairs],
                  os.path.join(models, out))
    animations(ual, os.path.join(models, 'player/animations.glb'))
