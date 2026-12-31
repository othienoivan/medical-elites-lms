# Examination staging dependency remediation — 2026-12-31

Audited the staging release source `11fe6c5b868ebc641bdd0b0f7dbd23446201d7a6` in authenticated Cloud Shell. The local workspace could not reach the npm registry. Audit counts are package-level findings reported by `npm audit --json`, not a count of unique CVEs or a determination of exploitability. The staged live deployment was not changed by these operations.

| Scope | Baseline (moderate/high/critical) | Non-forced candidate (moderate/high/critical) |
| --- | --- | --- |
| Frontend all dependencies | 12/44/3 (59) | 0/29/0 (29) |
| Frontend `--omit=dev` | 1/41/2 (44) | 0/29/0 (29) |
| Functions all and `--omit=dev` | 12/3/2 (17) | 10/0/0 (10) |

In a disposable checkout, ran `npm audit fix --package-lock-only --ignore-scripts --no-fund` without `--force` for the frontend and Functions. Both commands exited 1 for residual findings. The package manifests did not change. Installed the resulting lockfiles with npm ci, then ran the full existing release check (422 tests, 422 passed), Functions lint and compilation. All passed. After adding the staging packaging tests, ran the expanded suite with the same patched lockfiles: 426 tests passed, zero failures. The reproducible staging package installed, compiled and produced a 24-endpoint manifest with zero parameters/secret bindings and two schedulers. The staging frontend built and its assets passed staging project isolation. Verified the transferred compressed patch and resulting SHA-256 lockfile hashes against the tested copy:

- `package-lock.json`: `f91c68ed69c0afe04bdfe393d126fbab40692ec18554fc00efee6936d76401be`
- `functions/package-lock.json`: `22468abc133267e7138560899ac67467ddb8a58c77aa2a392f638cd324dd92a5`

Key changes: Vite 8.1.3 → 8.4.6, frontend cross-spawn 7.0.6 → 7.1.2, websocket-driver 0.7.5 → 0.8.3 in both trees, Functions proxy-addr 2.0.7 → 2.0.8, grpc-js 1.14.4 → 1.14.7, busboy 3.2.0 → 3.2.7 and body-parser 1.20.6 → 1.20.9. These are the versions in the audited candidate lockfiles; advisory state can change.

## Remaining release blockers

- Frontend: Tiptap-related high findings remain (extension-link, extension-underline, react and transitive packages); investigate compatible coordinated upgrades and content sanitization. Firebase web SDK still has high transitive findings; audit suggests a major upgrade to 13.5.1. `xlsx` 0.18.5 has high findings and no npm audit fix; investigate replacement or a vetted patched distribution and spreadsheet import/export regression coverage. Do not accept untrusted spreadsheets as safe solely because an audit count decreased.
- Functions: ten moderate findings remain; npm suggests Firebase Admin 14.7.0 and Firebase Functions 7.4.1 major upgrades. Validate their compatibility, auth behavior, SDK manifest and deployed runtime in staging before any upgrade. Do not run `npm audit fix --force` against production source.
- The candidate has no reported critical findings at audit time, but remaining high-severity findings, browser examination/fullscreen/offline and private Storage tests, integration checks, production read-only audit and migration approval remain outstanding. No claim of production release readiness is made.
