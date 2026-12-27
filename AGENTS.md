# BaconHouse Agent Guidelines

## Mandatory Versioning Rule (`MAJOR.MINOR.PATCH`)

This repository uses strict Semantic Versioning (`x.y.z`, starting at `0.1.0`). See `VERSIONING.md` for full details.

- **New feature / significant enhancement**: bump `MINOR` (`x.(y+1).0`) and reset `PATCH` to `0`.
- **Bug fix / UI polish / security or perf patch / copy tweak**: bump `PATCH` (`x.y.(z+1)`).
- **Breaking overhaul / major milestone**: bump `MAJOR` (`(x+1).0.0`).
- **Always keep in sync** whenever shipping any change:
  1. `package.json` (`version`)
  2. `app.json` (`expo.version`)
  3. `CHANGELOG.md` (add entry under the new version)

`src/app/settings.tsx` reads `APP_VERSION` dynamically from `app.json` / `package.json` via `src/constants/appInfo.ts`.
