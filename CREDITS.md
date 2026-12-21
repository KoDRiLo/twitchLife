# Credits

Every third-party asset in the game is CC0 (public domain): free to use, credit not required, but gladly given.

## Models and animations

| Asset | Used for | Author | Source | Licence |
|---|---|---|---|---|
| Universal Base Characters (Standard, free part) — `Superhero_Male_FullBody` (dark skin texture, with its eyes and eyebrows), hairstyle `Hair_SimpleParted`, `Hair_Beard` | The Player's character (`public/models/player/character.glb`) | Quaternius | https://quaternius.itch.io/universal-base-characters | CC0 1.0 (`public/models/player/LICENSE-characters.txt`) |
| Universal Base Characters (Standard, free part) — `Superhero_Male_FullBody` and `Superhero_Female_FullBody` (dark textures, with their eyes and eyebrows), hairstyles `Hair_SimpleParted`, `Hair_Buzzed`, `Hair_BuzzedFemale`, `Hair_Long`, `Hair_Buns`, `Hair_Beard` | The Pedestrians (`public/models/pedestrians/`) | Quaternius | https://quaternius.itch.io/universal-base-characters | CC0 1.0 (`public/models/pedestrians/LICENSE-characters.txt`) |
| Universal Animation Library (Standard, free part) | The Player's and the Pedestrians' moves (`public/models/player/animations.glb`) | Quaternius | https://quaternius.itch.io/universal-animation-library | CC0 1.0 (`public/models/player/LICENSE-animations.txt`) |
| Car Kit 3.1 — every car model (25) but the ambulance and the police car, made since with Forma, and the jeep (`suv`), generated since with dust3D | The Vehicles (`public/models/car/`) | Kenney (www.kenney.nl) | https://kenney.nl/assets/car-kit | CC0 1.0 (`public/models/car/LICENSE.txt`) |

The Player's two files are built from the packs by `tools/build_player_assets.py`: the body, hair and beard are put on
one skeleton, their textures shrunk to 1024 px (the roughness map left out), and only the 15 animations the game
plays are kept, reduced to bone rotations and the pelvis' movement. The hair, beard and eyebrows are tinted in code. The car is unaltered.

The Player's clothes (Hawaiian shirt, trousers, shoes), sunglasses and the Pistol are made in code
(`src/browser/outfit.ts`, `shoes.ts`, `sunglasses.ts`, `pistolModel.ts`), as are Target Dummies, Breakable Props, buildings, palms and
the sea.

The Player's own car, the nineties sedan in the Home's garage (`public/models/car/sedan-classic.glb`), is not from the
Car Kit: it is made with Forma (`tools/forma/sedan-classic.forma`) at the Car Kit's scale.
The yellow sports coupe on the Parking Garage's roof deck (`public/models/car/coupe-sports.glb`) is made in Blender
(`tools/blender/coupe-sports.py`), at the Car Kit's scale.
The ambulance and the police car (`public/models/car/ambulance.glb`, `police.glb`) are made with Forma
(`tools/forma/ambulance.forma`, `police.forma`), at the Car Kit's scale, in place of the Car Kit's.
The jeep (`public/models/car/suv.glb`) is generated with dust3D (the dust-research-v1-9b model, which writes sand3d
programs), corrected by hand (`tools/dust3d/suv.py`) and built by `tools/dust3d/build.py`, at the Car Kit's scale, in
place of the Car Kit's.

## Sound

Every sound in the game (shots, Reloads, punches, hits, Vehicle doors, the engine, the waves) is synthesised in code
with the Web Audio API (`src/browser/audio.ts`). No recordings or third-party sound files are used.
