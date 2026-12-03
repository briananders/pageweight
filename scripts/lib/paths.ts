/**
 * Canonical path constants and version reader for the build system.
 */

import fs from 'node:fs';
import path from 'node:path';

/** Repository root directory. */
export const PROJECT_ROOT = path.resolve(import.meta.dirname, '..', '..');

/** Extension TypeScript/static source directory. */
export const EXTENSION_SOURCE_DIR = path.join(PROJECT_ROOT, 'extension');

/** Per-browser manifest overlay directory. */
export const MANIFESTS_DIR = path.join(PROJECT_ROOT, 'manifests');

/** Intermediate tsc output for extension compilation. */
export const COMPILED_DIR = path.join(PROJECT_ROOT, 'dist-extension-compiled');

/** Final per-browser extension output directory. */
export const DIST_EXTENSION_DIR = path.join(PROJECT_ROOT, 'dist-extension');

/** Release ZIP archive output directory. */
export const RELEASE_DIR = path.join(PROJECT_ROOT, 'release');

/** Safari Xcode project output directory. */
export const SAFARI_PROJECT_DIR = path.join(PROJECT_ROOT, 'safari-xcode');

/**
 * Read the current package version from package.json at the project root.
 */
export function readPackageVersion(): string {
  const packagePath = path.join(PROJECT_ROOT, 'package.json');
  const content = JSON.parse(fs.readFileSync(packagePath, 'utf-8')) as { version: string };
  return content.version;
}
