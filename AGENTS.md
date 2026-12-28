# BaconHouse Agent Guidelines

## Local Context Handoff (`AI_HANDOFF.md`)

If `AI_HANDOFF.md` exists in the repository root (it is gitignored for private local use):

1. **Read `AI_HANDOFF.md` first** at the start of every session before making architectural, UI/UX, copy, or database changes. It contains the complete product spec, design skills, non-negotiable guardrails, infrastructure references, and full decision history per version.
2. **Update `AI_HANDOFF.md` on every change or version update** — document clearly what was **Added**, **Changed**, **Fixed**, or **Removed**, the **decisions & rationale ("why")**, affected files, and any pending SQL/deployment steps so the next AI agent always inherits up-to-date context.

## Mandatory Versioning Rule (`MAJOR.MINOR.PATCH`)

This repository uses strict Semantic Versioning (`x.y.z`, starting at `0.1.0`). See `VERSIONING.md` for full details.

- **New feature / significant enhancement**: bump `MINOR` (`x.(y+1).0`) and reset `PATCH` to `0`.
- **Bug fix / UI polish / security or perf patch / copy tweak**: bump `PATCH` (`x.y.(z+1)`).
- **Breaking overhaul / major milestone**: bump `MAJOR` (`(x+1).0.0`).
- **Always keep in sync** whenever shipping any change:
  1. `package.json` (`version`)
  2. `app.json` (`expo.version`)
  3. `CHANGELOG.md` (add entry under the new version)
  4. `AI_HANDOFF.md` (if present — update version log, decisions, and current status)

`src/app/settings.tsx` reads `APP_VERSION` dynamically from `app.json` / `package.json` via `src/constants/appInfo.ts`.
