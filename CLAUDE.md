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
