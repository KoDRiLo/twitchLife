# Credits

Every third-party asset in the game is CC0 (public domain): free to use, credit not required, but gladly given.

## Models and animations

| Asset | Used for | Author | Source | Licence |
|---|---|---|---|---|
| Universal Animation Library (Standard, free part) — the mannequin and its animations | The Player's character and all its moves (`public/models/player.glb`) | Quaternius | https://quaternius.itch.io/universal-animation-library | CC0 1.0 (`public/models/player-LICENSE.txt`) |
| Car Kit 3.1 — `sedan-sports` | The Vehicle (`public/models/car/`) | Kenney (www.kenney.nl) | https://kenney.nl/assets/car-kit | CC0 1.0 (`public/models/car/LICENSE.txt`) |

The character's colours are changed in code; nothing else in the files is altered.

Target Dummies, Breakable Props, the Pistol, buildings, palms and the sea are shapes built in code.

## Sound

Every sound in the game (shots, Reloads, punches, hits, Vehicle doors, the engine, the waves) is synthesised in code
with the Web Audio API (`src/browser/audio.ts`). No recordings or third-party sound files are used.
