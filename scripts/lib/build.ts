/**
 * Per-browser extension build: copies compiled JS, static assets, and merged manifests
 * into dist-extension/<target>/, then verifies all internal references resolve.
 */

import fs from 'node:fs';
import path from 'node:path';

import { createManifest, listManifestFiles } from './manifest.ts';
import { COMPILED_DIR, DIST_EXTENSION_DIR, EXTENSION_SOURCE_DIR } from './paths.ts';
import type { BuildTarget } from './targets.ts';

export class BuildVerificationError extends Error {
  /** Create a verification error with a descriptive message about which references broke. */
  constructor(message: string) {
    super(message);
    this.name = 'BuildVerificationError';
  }
}

/**
 * Recursively list all files inside a directory, returned as paths relative to that root.
 */
export function listFilesRecursively(rootDir: string, currentDir = rootDir): string[] {
  const results: string[] = [];
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      results.push(...listFilesRecursively(rootDir, fullPath));
    } else if (entry.isFile()) {
      results.push(path.relative(rootDir, fullPath));
    }
  }

  return results;
}

/**
 * Copy a directory tree from source to destination, creating parent directories as needed.
 */
function copyDirectoryRecursively(sourceDir: string, destDir: string): void {
  fs.mkdirSync(destDir, { recursive: true });
  const entries = fs.readdirSync(sourceDir, { withFileTypes: true });

  for (const entry of entries) {
    const sourcePath = path.join(sourceDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      copyDirectoryRecursively(sourcePath, destPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(sourcePath, destPath);
    }
  }
}

/**
 * Scan HTML files for broken src/href references and JS files for broken relative imports.
 * Returns a list of broken reference descriptions, empty when all references resolve.
 */
function findBrokenReferences(targetDir: string): string[] {
  const broken: string[] = [];
  const files = listFilesRecursively(targetDir);

  for (const relativePath of files) {
    const fullPath = path.join(targetDir, relativePath);
    const content = fs.readFileSync(fullPath, 'utf-8');
    const fileDir = path.dirname(fullPath);

    if (relativePath.endsWith('.html')) {
      /* Check src and href attributes for local file references. */
      const refPattern = /(?:src|href)=["']([^"']+)["']/g;
      let match: RegExpExecArray | null;
      while ((match = refPattern.exec(content)) !== null) {
        const ref = match[1]!;
        if (ref.startsWith('http://') || ref.startsWith('https://') || ref.startsWith('data:') || ref.startsWith('#')) {
          continue;
        }
        const resolvedPath = path.resolve(fileDir, ref);
        if (!fs.existsSync(resolvedPath)) {
          broken.push(`${relativePath}: broken reference "${ref}"`);
        }
      }
    }

    if (relativePath.endsWith('.js')) {
      /* Check static import/export from statements for relative paths. */
      const importPattern = /(?:import|export)\s+.*?from\s+['"](\.[^'"]+)['"]/g;
      let match: RegExpExecArray | null;
      while ((match = importPattern.exec(content)) !== null) {
        const ref = match[1]!;
        const resolvedPath = path.resolve(fileDir, ref);
        if (!fs.existsSync(resolvedPath)) {
          broken.push(`${relativePath}: broken import "${ref}"`);
        }
      }
    }

    if (relativePath.endsWith('.css')) {
      /* Check url() references in stylesheets. */
      const urlPattern = /url\(["']?([^"')]+)["']?\)/g;
      let match: RegExpExecArray | null;
      while ((match = urlPattern.exec(content)) !== null) {
        const ref = match[1]!;
        if (ref.startsWith('http://') || ref.startsWith('https://') || ref.startsWith('data:')) {
          continue;
        }
        const resolvedPath = path.resolve(fileDir, ref);
        if (!fs.existsSync(resolvedPath)) {
          broken.push(`${relativePath}: broken url() "${ref}"`);
        }
      }
    }
  }

  return broken;
}

/**
 * Build the extension output for a single browser target.
 *
 * Copies compiled JS from the intermediate staging directory, static assets from the
 * extension source directory, writes the merged manifest, and verifies all internal
 * file references resolve correctly.
 */
export function buildTarget(target: BuildTarget, version: string): void {
  const targetDir = path.join(DIST_EXTENSION_DIR, target);
  fs.mkdirSync(targetDir, { recursive: true });

  /*
   * Copy compiled JS from staging, preserving directory structure.
   * tsc outputs to dist-extension-compiled/ with rootDir ".", so paths are:
   *   dist-extension-compiled/extension/src/*.js
   *   dist-extension-compiled/src/*.js
   */
  const compiledExtensionDir = path.join(COMPILED_DIR, 'extension');
  if (fs.existsSync(compiledExtensionDir)) {
    copyDirectoryRecursively(compiledExtensionDir, path.join(targetDir, 'extension'));
  }

  const compiledSrcDir = path.join(COMPILED_DIR, 'src');
  if (fs.existsSync(compiledSrcDir)) {
    copyDirectoryRecursively(compiledSrcDir, path.join(targetDir, 'src'));
  }

  /* Copy static assets from extension source. */
  const iconsSourceDir = path.join(EXTENSION_SOURCE_DIR, 'icons');
  if (fs.existsSync(iconsSourceDir)) {
    copyDirectoryRecursively(iconsSourceDir, path.join(targetDir, 'icons'));
  }

  const sidepanelSourceDir = path.join(EXTENSION_SOURCE_DIR, 'sidepanel');
  if (fs.existsSync(sidepanelSourceDir)) {
    copyDirectoryRecursively(sidepanelSourceDir, path.join(targetDir, 'sidepanel'));
  }

  /* Write merged manifest with version stamp. */
  const manifest = createManifest(target, version);
  fs.writeFileSync(
    path.join(targetDir, 'manifest.json'),
    JSON.stringify(manifest, null, 2) + '\n',
    'utf-8',
  );

  /* Verify all file references in the output resolve. */
  const manifestFiles = listManifestFiles(manifest);
  const missingManifestFiles: string[] = [];
  for (const file of manifestFiles) {
    if (!fs.existsSync(path.join(targetDir, file))) {
      missingManifestFiles.push(file);
    }
  }
  if (missingManifestFiles.length > 0) {
    throw new BuildVerificationError(
      `Manifest references missing files in ${target}/: ${missingManifestFiles.join(', ')}`,
    );
  }

  const brokenRefs = findBrokenReferences(targetDir);
  if (brokenRefs.length > 0) {
    throw new BuildVerificationError(
      `Broken references in ${target}/:\n  ${brokenRefs.join('\n  ')}`,
    );
  }

  console.log(`Built ${target} extension -> ${path.relative(process.cwd(), targetDir)}`);
}
