/**
 * Manifest merging, version stamping, and file reference extraction for multi-browser builds.
 */

import fs from 'node:fs';
import path from 'node:path';

import { MANIFESTS_DIR } from './paths.ts';
import type { BuildTarget } from './targets.ts';

type ManifestValue = string | number | boolean | null | ManifestValue[] | { [key: string]: ManifestValue };
type ManifestObject = Record<string, ManifestValue>;

/**
 * Deep-merge two manifest objects. Null values in the overlay delete the corresponding
 * key from the base, following the convention used by Firefox browser-specific overrides.
 */
export function mergeManifest(base: ManifestObject, overlay: ManifestObject): ManifestObject {
  const result: ManifestObject = { ...base };

  for (const key of Object.keys(overlay)) {
    const overlayValue = overlay[key] as ManifestValue | undefined;
    if (overlayValue === undefined) {
      continue;
    }

    if (overlayValue === null) {
      delete result[key];
      continue;
    }

    const baseValue = result[key];

    if (
      typeof overlayValue === 'object' &&
      !Array.isArray(overlayValue) &&
      typeof baseValue === 'object' &&
      baseValue !== null &&
      !Array.isArray(baseValue)
    ) {
      result[key] = mergeManifest(
        baseValue as ManifestObject,
        overlayValue as ManifestObject,
      );
    } else {
      result[key] = overlayValue;
    }
  }

  return result;
}

/**
 * Validate and return a version string suitable for a browser extension manifest.
 * Chrome/Edge require up to four dot-separated integers (each 0-65535).
 */
export function toManifestVersion(version: string): string {
  const parts = version.split('.');
  if (parts.length < 1 || parts.length > 4) {
    throw new Error(`Invalid manifest version "${version}": must have 1-4 dot-separated parts`);
  }
  for (const part of parts) {
    const num = Number(part);
    if (!Number.isInteger(num) || num < 0 || num > 65535) {
      throw new Error(`Invalid manifest version segment "${part}": must be an integer 0-65535`);
    }
  }
  return version;
}

/**
 * Read and parse a manifest JSON source file from the manifests/ directory.
 */
function readManifestFile(filename: string): ManifestObject {
  const filePath = path.join(MANIFESTS_DIR, filename);
  return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as ManifestObject;
}

/**
 * Read the base manifest and all browser-specific overlay sources.
 */
export function readManifestSources(): { base: ManifestObject; overlays: Record<string, ManifestObject> } {
  const base = readManifestFile('base.json');
  const overlayFiles = fs.readdirSync(MANIFESTS_DIR).filter(
    (name) => name.endsWith('.json') && name !== 'base.json',
  );

  const overlays: Record<string, ManifestObject> = {};
  for (const file of overlayFiles) {
    const target = file.replace('.json', '');
    overlays[target] = readManifestFile(file);
  }

  return { base, overlays };
}

/**
 * Create a final merged manifest for a specific browser target with version stamped.
 */
export function createManifest(target: BuildTarget, version: string): ManifestObject {
  const { base, overlays } = readManifestSources();
  const overlay = overlays[target] ?? {};
  const merged = mergeManifest(base, overlay);
  merged['version'] = toManifestVersion(version);
  return merged;
}

/**
 * Extract all file paths referenced by a manifest (icons, sidepanel HTML, service worker).
 * Used for build verification to ensure all referenced files exist in the output.
 */
export function listManifestFiles(manifest: ManifestObject): string[] {
  const files: string[] = [];

  /* Collect icon paths from icons and action.default_icon objects. */
  function collectIconPaths(obj: ManifestValue | undefined): void {
    if (typeof obj === 'object' && obj !== null && !Array.isArray(obj)) {
      for (const value of Object.values(obj as ManifestObject)) {
        if (typeof value === 'string') {
          files.push(value);
        }
      }
    }
  }

  collectIconPaths(manifest['icons']);

  const action = manifest['action'];
  if (typeof action === 'object' && action !== null && !Array.isArray(action)) {
    collectIconPaths((action as ManifestObject)['default_icon']);
  }

  /* Side panel default_path. */
  const sidePanel = manifest['side_panel'];
  if (typeof sidePanel === 'object' && sidePanel !== null && !Array.isArray(sidePanel)) {
    const defaultPath = (sidePanel as ManifestObject)['default_path'];
    if (typeof defaultPath === 'string') {
      files.push(defaultPath);
    }
  }

  /* Background service_worker. */
  const background = manifest['background'];
  if (typeof background === 'object' && background !== null && !Array.isArray(background)) {
    const sw = (background as ManifestObject)['service_worker'];
    if (typeof sw === 'string') {
      files.push(sw);
    }
  }

  return files;
}
