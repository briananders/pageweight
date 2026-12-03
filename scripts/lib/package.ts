/**
 * Deterministic ZIP packaging for browser extension store submissions using fflate.
 * Files are sorted alphabetically and timestamped to January 1 2000 for reproducibility.
 */

import fs from 'node:fs';
import path from 'node:path';

import { zipSync } from 'fflate';

import { listFilesRecursively } from './build.ts';
import { DIST_EXTENSION_DIR, RELEASE_DIR } from './paths.ts';
import type { BuildTarget } from './targets.ts';

/** Fixed timestamp for deterministic archives: January 1 2000 00:00:00. */
const FIXED_TIMESTAMP = new Date(2000, 0, 1);

/**
 * Construct the standard artifact filename for a browser target and version.
 */
export function artifactFileName(target: BuildTarget, version: string): string {
  return `pageweight-${target}-v${version}.zip`;
}

/**
 * Create a deterministic ZIP archive from a directory, with sorted entries
 * and a fixed timestamp so identical inputs always produce identical output.
 */
export function createZipArchive(sourceDir: string): Uint8Array {
  const files = listFilesRecursively(sourceDir).sort();
  const entries: Record<string, [Uint8Array, { mtime: Date }]> = {};

  for (const relativePath of files) {
    const fullPath = path.join(sourceDir, relativePath);
    const content = fs.readFileSync(fullPath);
    entries[relativePath] = [
      new Uint8Array(content.buffer, content.byteOffset, content.byteLength),
      { mtime: FIXED_TIMESTAMP },
    ];
  }

  return zipSync(entries, { level: 9 });
}

/**
 * Verify the built extension directory contains no disallowed dev files before packaging.
 */
function assertCleanExtensionOutput(rootDir: string): void {
  const files = listFilesRecursively(rootDir);
  for (const relativePath of files) {
    const fileName = path.basename(relativePath);
    if (
      relativePath.endsWith('.map') ||
      fileName === '.DS_Store' ||
      fileName === 'Thumbs.db' ||
      fileName.endsWith('.md') ||
      fileName.endsWith('.test.js')
    ) {
      throw new Error(`Disallowed file in extension output: ${relativePath}`);
    }
  }
}

/**
 * Package a single browser target's built extension into a deterministic ZIP archive.
 */
export function packageTarget(target: BuildTarget, version: string): string {
  const targetDir = path.join(DIST_EXTENSION_DIR, target);
  if (!fs.existsSync(path.join(targetDir, 'manifest.json'))) {
    throw new Error(`${target}/manifest.json not found. Run build:extension --target ${target} first.`);
  }

  assertCleanExtensionOutput(targetDir);

  const zipFileName = artifactFileName(target, version);
  fs.mkdirSync(RELEASE_DIR, { recursive: true });
  const zipPath = path.join(RELEASE_DIR, zipFileName);
  fs.rmSync(zipPath, { force: true });

  const archive = createZipArchive(targetDir);
  fs.writeFileSync(zipPath, archive);

  const sizeKb = (archive.byteLength / 1024).toFixed(1);
  console.log(`Packaged ${target} archive: ${zipPath} (${sizeKb} KB)`);

  return zipPath;
}
