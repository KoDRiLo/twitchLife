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
- Preview before exporting: with `npm run dev` running, open `http://localhost:5173/forma.html?file=<name>` (in Chrome via claude-in-chrome) and screenshot it. The page evaluates `tools/forma/*.forma` in the browser (Forma WASM) and re-evaluates on save, keeping the camera; it shows triangles and size per part, a 1 m grid and a 1.8 m person for scale, and Forma's error if the script fails. Without a browser: `npx -y forma-3d eval --scene --render /tmp/x.png --view iso <file>` and read the PNG.
- Example: `tools/forma/sea-rocks.forma` → `public/models/rocks/sea-rocks.glb`.
