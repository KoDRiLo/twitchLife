## Git workflow

- Do each task on its own local branch off `main`; commit there.
- When asked to commit and push: merge the branch into `main` locally, then push `main` to GitHub (`git push origin main`).
- Don't push task branches and don't open pull requests unless asked.

## Agent skills

### Issue tracker

Issues live in GitHub Issues for KoDRiLo/twitchLife (via `gh`). See `docs/agents/issue-tracker.md`.

### Triage labels

Default vocabulary: needs-triage, needs-info, ready-for-agent, ready-for-human, wontfix. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` + `docs/adr/` at the repo root. See `docs/agents/domain.md`.

## 3D models

Make new 3D models (props, scenery) with Forma (`forma-3d`), not by hand-writing three.js geometry or with other tools:

- Keep each model's script in `tools/forma/<name>.forma` and export it with `npx -y forma-3d eval --strict --scene --out public/models/<folder>/<name>.glb tools/forma/<name>.forma`.
- Pass `--scene` when the script has several parts; without it only the last part is exported. Units are metres, Z-up (the GLB comes out Y-up).
- `npx -y forma-3d spec` (and `spec --topic deform|remesh|scene|uv|curves`) gives the syntax; the `forma` MCP tools (eval, inspect, export) do the same.
- Always check every new or changed model in Chrome before exporting it into `public/models/` and before saying it is done: with `npm run dev` running, open `http://localhost:5173/forma.html?file=<name>` (via claude-in-chrome), screenshot it from a few angles, and fix the script until it looks right. The page evaluates `tools/forma/*.forma` in the browser (Forma WASM) and re-evaluates on save, keeping the camera; it shows triangles and size per part, a 1 m grid and a 1.8 m person for scale, and Forma's error if the script fails. Without a browser: `npx -y forma-3d eval --scene --render /tmp/x.png --view iso <file>` and read the PNG.
- Example: `tools/forma/sea-rocks.forma` → `public/models/rocks/sea-rocks.glb`.

## Sounds

Make new sounds (effects, engines, ambience) with the local Stable Audio 3 model (`small-sfx`) in `../stableAudio3SmallSfx` (next to this repo), not by synthesising them in Web Audio code, downloading them or using other tools. Only the Radio's own Station, Coral Bay FM (`src/browser/radio.ts`), is synthesised; it stays as it is until asked to replace it. The Radio's other Stations are real ones, streamed live (`src/browser/stations.ts`). It took the place of AudioGen (`../audioCraftModel`), which the older sounds were made with, and is far better: don't use AudioGen any more.

- Generate: `cd ../stableAudio3SmallSfx && HF_HUB_OFFLINE=1 uv run --no-sync stable-audio --model small-sfx -p "TrackType: SFX, <prompt in English>" --duration <seconds> --seed <n> -o <folder>/<name>.wav`; its own `CLAUDE.md` says more. Several prompts in one call load the model once, all of one duration; run one call at a time (the GPU has 6 GB). Clips are WAV, 44.1 kHz stereo.
- Generate into a temporary folder, not into this repo; make a few variants, and have the user listen and pick, as you cannot hear them.
- Put only the picked clips in the repo: trim silence, convert with `ffmpeg`, and save as `public/sounds/<name>.ogg`. Keep the prompt, duration and seed of each in `public/sounds/README.md`, so it can be made again.
- Play them through the mixer in `src/browser/audio.ts`, so volume, mute, pause and fading with distance work as for every other sound.
- The model makes sound effects, not music.
