import { buildAnalyzeResult } from '../../src/network.ts';
import { isRecord } from '../../src/validation.ts';
import type { AnalyzeResult } from '../../src/types.ts';

export const SCAN_PORT_NAME = 'pageweight-scan';

/**
 * User-configurable scrape options persisted for the extension side panel.
 */
export interface ExtensionScanOptions {
  scroll: boolean;
  bypassCache: boolean;
  waitAfterScrollMs: number;
}

/**
 * Default scan options matching the CLI's initial-load measurement behavior.
 */
export const DEFAULT_SCAN_OPTIONS: ExtensionScanOptions = {
  scroll: true,
  bypassCache: true,
  waitAfterScrollMs: 1500,
};

/**
 * Report payload kept in ephemeral session storage for instant panel restoration.
 */
export interface StoredReport {
  result: AnalyzeResult;
  scannedAt: string;
}

/**
 * Message sent from the side panel to start a scan over a long-lived port.
 */
export interface StartScanMessage {
  type: 'START_SCAN';
  options: ExtensionScanOptions;
}

/**
 * Status progress update streamed from the service worker during an active scan.
 */
export interface ScanProgressMessage {
  type: 'SCAN_PROGRESS';
  stage: string;
}

/**
 * Final scan result sent from the service worker upon completion.
 */
export interface ScanCompleteMessage {
  type: 'SCAN_COMPLETE';
  report: StoredReport;
}

/**
 * Failure payload sent from the service worker when a scan cannot finish.
 */
export interface ScanErrorMessage {
  type: 'SCAN_ERROR';
  message: string;
}

/**
 * Union of all messages emitted by the service worker on the scan port.
 */
export type ScanPortResponse =
  | ScanProgressMessage
  | ScanCompleteMessage
  | ScanErrorMessage;

/**
 * One-shot runtime request asking the service worker for the active tab summary.
 */
export interface ActiveTabRequest {
  type: 'GET_ACTIVE_TAB';
}

/**
 * Active tab metadata returned to the side panel.
 */
export interface ActiveTabResponse {
  tabId: number | null;
  url: string;
  title: string;
  analyzable: boolean;
}

export const MAX_WAIT_AFTER_SCROLL_MS = 10000;

/** Normalize untrusted persisted settings and runtime messages using the same bounded scan policy. */
export function normalizeScanOptions(value: unknown): ExtensionScanOptions {
  if (!isRecord(value)) return { ...DEFAULT_SCAN_OPTIONS };
  const options = { ...DEFAULT_SCAN_OPTIONS };
  if (typeof value.scroll === 'boolean') options.scroll = value.scroll;
  if (typeof value.bypassCache === 'boolean') options.bypassCache = value.bypassCache;
  if (typeof value.waitAfterScrollMs === 'number' && Number.isFinite(value.waitAfterScrollMs)) {
    options.waitAfterScrollMs = Math.min(MAX_WAIT_AFTER_SCROLL_MS, Math.max(0, Math.floor(value.waitAfterScrollMs)));
  }
  return options;
}

/** Verify stored result totals against their assets instead of trusting mutable cached summary fields. */
export function isStoredReport(value: unknown): value is StoredReport {
  if (!isRecord(value) || !isRecord(value.result) || typeof value.scannedAt !== 'string' || !Number.isFinite(Date.parse(value.scannedAt))) return false;
  const result = value.result;
  if (typeof result.url !== 'string' || !isRecord(result.viewport) || !Array.isArray(result.assets)) return false;
  try {
    const checked = buildAnalyzeResult(result.url, result.viewport as unknown as AnalyzeResult['viewport'], result.assets);
    return result.totalSize === checked.totalSize && result.totalSizeFormatted === checked.totalSizeFormatted && result.requestCount === checked.requestCount;
  } catch {
    return false;
  }
}
