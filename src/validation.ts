import { parseSizeString } from './classify.ts';
import type { Asset, Budgets, ResourceType } from './types.ts';

export const RESOURCE_TYPES: readonly ResourceType[] = ['Script', 'Stylesheet', 'Document', 'Image', 'Font', 'Media', 'JSON', 'XML', 'Text', 'Other'];
export const MAX_VIEWPORT_DIMENSION = 16384;
export const MAX_TIMER_MS = 2_147_483_647;

/** Reject malformed external assets before producing totals, budgets or export files. */
export function validateAssets(assets: readonly Asset[]): void {
  if (!Array.isArray(assets)) throw new TypeError('Assets must be an array.');
  for (const asset of assets) {
    if (!asset || typeof asset.url !== 'string' || !asset.url || !RESOURCE_TYPES.includes(asset.type)) {
      throw new TypeError('Each asset requires a URL and a supported resource type.');
    }
    if (!Number.isSafeInteger(asset.size) || asset.size < 0) {
      throw new RangeError('Asset size must be a nonnegative safe integer byte count.');
    }
  }
}

/** Bound browser viewport dimensions before Chromium can allocate a rendering surface. */
export function validateViewportDimension(value: number, label: string): void {
  if (!Number.isInteger(value) || value < 1 || value > MAX_VIEWPORT_DIMENSION) {
    throw new RangeError(`${label} must be a positive number expressed as an integer no greater than ${MAX_VIEWPORT_DIMENSION}.`);
  }
}

/** Reject timer values that would overflow JavaScript timers or disable timeout protection. */
export function validateDuration(value: number, label: string, minimum: number): void {
  if (!Number.isSafeInteger(value) || value < minimum || value > MAX_TIMER_MS) {
    throw new RangeError(`${label} must be an integer between ${minimum} and ${MAX_TIMER_MS} milliseconds.`);
  }
}

/** Permit only explicit HTTP(S) targets at the library's browser boundary. */
export function validateHttpUrl(value: string): void {
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new TypeError('URL must be a valid HTTP or HTTPS address.');
  }
  if (parsed.username || parsed.password) {
    throw new TypeError('URL credentials are not allowed in reports.');
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new TypeError('URL must use HTTP or HTTPS.');
  }
}

/** Narrow external JSON and browser messages before reading their fields. */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** Reject misspelled budget rules and invalid byte counts before saving or evaluating them. */
export function validateBudgets(value: Budgets): void {
  const rules = ['total', 'image', 'media', 'script', 'stylesheet', 'font', 'document', 'json', 'xml', 'text', 'other', 'perAsset', 'perImage', 'perMedia'];
  if (!isRecord(value)) throw new TypeError('Budgets must be a plain rule record.');
  for (const [rule, bytes] of Object.entries(value)) {
    if (!rules.includes(rule)) throw new TypeError(`Unknown budget rule: ${rule}`);
    if (bytes === null || bytes === undefined) continue;
    if (typeof bytes !== 'number' && typeof bytes !== 'string') throw new TypeError('Budget sizes must be numbers or size strings.');
    parseSizeString(bytes);
  }
}
