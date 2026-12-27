# Versioning Policy (`MAJOR.MINOR.PATCH`)

BaconHouse strictly follows **Semantic Versioning (`x.y.z`)**, starting at **`0.1.0`** for the initial release.

## Bump Rules

| Segment | Format | When to Bump | Example |
| :--- | :--- | :--- | :--- |
| **MAJOR (`x`)** | `x.0.0` | Major milestone release (e.g., `1.0.0` public/stable family launch), breaking Supabase schema change, or complete architecture overhaul. Resets `MINOR` and `PATCH` to `0`. | `0.9.2` → `1.0.0` |
| **MINOR (`y`)** | `x.y.0` | Any new user-facing feature, new screen, new mascot accessory set, or significant functional enhancement (backward-compatible). Resets `PATCH` to `0`. | `0.1.0` → `0.2.0` |
| **PATCH (`z`)** | `x.y.z` | Bug fixes, UI/UX polish, security/performance patches, copy/translation tweaks, or dependency maintenance with no new feature. | `0.1.0` → `0.1.1` |

## Required Sync Checklist (Every Feature or Patch)

Whenever a feature or patch is completed, **always bump all 3 places together**:

1. `package.json` → `"version": "x.y.z"`
2. `app.json` → `"expo": { "version": "x.y.z" }`
3. `CHANGELOG.md` → add a dated `## [x.y.z]` section summarizing the changes.

> **Note:** The Settings screen (`src/app/settings.tsx`) automatically reads `APP_VERSION` from `app.json` / `package.json` via `src/constants/appInfo.ts` — no manual UI edit is required when bumping the version.
