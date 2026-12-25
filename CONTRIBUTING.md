# Contributing

This repository is intentionally scoped to ECOVACS GOAT mower support. Please keep changes conservative and based on observed official-app behavior where possible.

## Guidelines

- Do not add Ecovacs vacuum support or `deebot-client`/XMPP code paths.
- Do not add periodic polling without a clear safety reason.
- Prefer MQTT push handling and grouped readbacks only for startup or stale state.
- Do not include real device IDs, tokens, captures, LAN details, or account information in issues or pull requests.
- Add focused tests for parser or command-shape changes.
- Merge every command reply into the latest coordinator state (`_merge_reply`). Never hold a `MowerState` across an `await` and write it back: the mower answers map requests with MQTT pushes while the request is still pending, and a stale write erases them. `tests/ecovacs_goat_g1/test_state_merge_rules.py` checks this.
- Keep model differences in the capability profile (`mower_profiles.py`). A fix for one mower family must not weaken another family's tests. Changes to refreshes or map requests need coordinator tests in `tests/ecovacs_goat_g1/test_mower_coordinator.py` for each family they touch.

## Releases & versioning

Versioning is fully automated by two GitHub Actions workflows. You normally
**never edit `version` in `manifest.json` by hand** — set the starting line once
and let the workflows advance it.

### Branches

- **`develop`** — every push that changes `custom_components/` publishes a beta pre-release (`.github/workflows/develop-prerelease.yml`). Changes to only tests, docs or workflows do not.
- **`main`** — every push promotes the current line to a stable release (`.github/workflows/release.yml`).

### The version

`manifest.json` holds a version like `0.3.0b1`. Only its **base** (`0.3.0`,
the `MAJOR.MINOR.PATCH` part) drives the flow; the `bN` suffix is informational.
The base is set once when a new line begins and then advances automatically.

### Beta pre-releases (push to `develop`)

1. The base is read from `manifest.json` (e.g. `0.3.0`).
2. If that base **already shipped as a stable release**, it advances to the next
   minor (e.g. `0.3.0` released ⇒ work continues at `0.4.0`), so a beta never
   shadows a released version.
3. The beta number increments from existing tags: `0.4.0b1`, `0.4.0b2`, …
4. When the line advances, the new version is written back into `manifest.json`
   on `develop` (committed as `Start <version> development line`).
5. The beta is published as a GitHub pre-release; **older pre-releases are
   deleted** so only the latest beta is visible in HACS.

### Stable releases (push to `main`)

1. The base is read from `manifest.json` with any `bN` suffix stripped
   (`0.3.0b1` → `0.3.0`).
2. If that tag already exists, the run is a **no-op** (no duplicate releases).
3. Otherwise the version is written back into `manifest.json` on `main`
   (committed as `Release <version>`) so Home Assistant reports the
   correct installed version, and a stable GitHub release is published.
4. That release commit is merged back into `develop`. The next beta bump then
   starts from the shipped version, so the following `develop` → `main` merge
   does not conflict on `manifest.json`.

### End-to-end example

| Step | Action | Result |
| --- | --- | --- |
| 1 | Push to `develop` (manifest `0.3.0b1`) | beta `0.3.0b1`, `0.3.0b2`, … |
| 2 | Merge `develop` → `main` | stable **`0.3.0`**; `main` manifest synced to `0.3.0`, then merged back into `develop` |
| 3 | Push to `develop` again | line advances → beta **`0.4.0b1`**; `develop` manifest synced to `0.4.0b1` |
| 4 | Merge `develop` → `main` | stable **`0.4.0`** |

To **skip a minor** (e.g. jump to `1.0.0`) or cut a **patch** (e.g. `0.3.1`),
manually set the base in `develop`'s `manifest.json`; the workflows pick it up
from there.

### Notes

- Merge `develop` → `main` with **Create a merge commit**, not squash. A squash
  commit copies every `develop` commit message into `main`, and one containing
  `[skip ci]`, `[ci skip]`, `[no ci]`, `[skip actions]` or `[actions skip]`
  makes GitHub skip `release.yml` for that push, so no release is published.
- If a push to `main` did not publish a release, run **Release** manually from
  the Actions tab on `main` (`gh workflow run release.yml --ref main`). It is a
  no-op when the version is already tagged.
- Workflow pushes use the default `GITHUB_TOKEN`, which does **not** re-trigger
  workflows, so the bot commits carry no `[skip ci]` marker. Both `develop` and
  `main` must allow the token to push (branch protection bypass) for the
  write-backs.
- Both publishing workflows run the reusable `tests.yml` first. A failing test
  stops the beta or the release.
- The dashboard card is cache-busted by a content hash of the card file (see
  `custom_components/ecovacs_goat_g1/frontend.py`), so it refreshes whenever the
  file changes — independent of the version number.

## Development Checks

```bash
python -m pytest tests/ecovacs_goat_g1/
python -m compileall custom_components/ecovacs_goat_g1 tests/ecovacs_goat_g1
```

## Pre-commit

Hooks run the unit tests (**pytest**, when Python files change), **gitleaks** (secrets), **semgrep** (static analysis), and **Trivy** filesystem scans in Docker, **pip-audit** on `requirements-audit.txt` (Python CVEs), plus basic whitespace fixes. **Docker** is required for those scanners (Semgrep does not publish a supported Windows wheel). Install [pre-commit](https://pre-commit.com) and Docker, then:

```bash
pip install pre-commit
pre-commit install
pre-commit run --all-files
```

`require-docker` runs first and rejects the commit when Docker is not running. Start Docker Desktop and commit again.
