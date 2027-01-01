# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Multi-browser extension build infrastructure targeting Chrome, Edge, Firefox (placeholder), and Safari (placeholder).
- Per-browser manifest merging from `manifests/base.json` with browser-specific overlays.
- Deterministic ZIP packaging via fflate with sorted entries and fixed timestamps.
- Per-browser npm scripts: `build:chrome`, `build:edge`, `build:firefox`, `build:safari`.
- Safari Xcode project generation via `safari:xcode`.
- Automatic git hook installation via npm `prepare` script.
- GitHub Actions release workflow for tag-triggered releases with extension archives.
- PRIVACY.md documenting zero-collection data practices.
- CHANGELOG.md following Keep a Changelog format.

### Changed

- Side panel restyled with the briananders.com design system: site tokens (dark `#212121` canvas, `#F57F17` orange primary, 12px/20px radii, 4px spacing, 44px controls), dark-only like the site.
- Weight breakdown colors now mark rank (orange ordinal ramp for the four heaviest types, neutral for the rest) instead of a fixed ten-hue palette per type.
- Store screenshots renamed to `screenshot-1-report-1280x800.png` and `screenshot-2-budgets-1280x800.png`; the promo tile uses the site palette.
- Chromium now runs with its sandbox enabled. Hosts that cannot sandbox it must be reconfigured before scanning.
- Scan targets with an embedded username or password are rejected, and CLI errors no longer repeat the invalid URL.
- CSV exports prefix formula-like URL values with an apostrophe.
- `--output` writes owner-only files, resets permissions when replacing a report, and refuses symlinks, directories and special files.
- Extension builds now output to `dist-extension/<target>/` instead of `dist-extension/`.
- TypeScript extension compilation uses intermediate `dist-extension-compiled/` directory.
- Git hooks moved from `.githooks/` to `scripts/hooks/`.
- Release ZIP archives now named `pageweight-<target>-v<version>.zip`.
- Version injected at build time from package.json instead of tracked in extension/manifest.json.

### Removed

- `extension/manifest.json` source file (now generated at build time from manifests/).
- `.githooks/` directory (replaced by `scripts/hooks/` with npm `prepare` auto-install).
- Light theme for the side panel (the briananders.com design system is dark-only).

### Fixed

- `scripts/generate-store-assets.ts` read the pre-split `dist-extension/` root and failed; it now reads `dist-extension/chrome/`.

## [3.0.0] - 2026-11-28

### Added

- Manifest V3 Chrome Side Panel extension sharing the CLI classification, formatting, and budget engine.
- Node.js CLI and typed TypeScript library for measuring webpage transfer size.
- Multiple output formats: table, JSON, CSV.
- Page weight budgets for CI/CD pipelines: total, per-type, and per-asset limits.
- Programmatic API with ESM and Node 26 `require()` compatibility.
- Chrome Web Store submission packaging.
- Automated publishing via GitHub Actions for npm and Chrome Web Store.
