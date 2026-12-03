import { classifyResource, formatBytes } from './classify.ts';
import { calculateTotalSize } from './formatters.ts';
import { validateViewportDimension, validateHttpUrl, isRecord, validateAssets } from './validation.ts';
import type { AnalyzedAsset, AnalyzeResult, Viewport } from './types.ts';

interface PendingResponse {
  url: string;
  mimeType: string;
  statusCode: number;
  encodedDataLength: number;
}

export const DEFAULT_NETWORK_REQUEST_LIMIT = 10000;

export interface NetworkCollectorState {
  readonly requestLimit: number;
  failure: string | null;
  readonly responses: Map<string, PendingResponse>;
  readonly assets: AnalyzedAsset[];
}

/** Recognize supported browser targets without throwing on untrusted tab metadata. */
export function isAnalyzableUrl(rawUrl: string | undefined): boolean {
  if (typeof rawUrl !== 'string') return false;
  try {
    validateHttpUrl(rawUrl);
    return true;
  } catch {
    return false;
  }
}

/** Create a per-scan collector, optionally appending to a caller-owned result array. */
export function createNetworkCollector(assets: AnalyzedAsset[] = [], requestLimit = DEFAULT_NETWORK_REQUEST_LIMIT): NetworkCollectorState {
  validateAssets(assets);
  if (!Number.isSafeInteger(requestLimit) || requestLimit < 1 || assets.length > requestLimit) throw new RangeError('Network request limit must be a positive safe integer covering the initial assets.');
  return { responses: new Map<string, PendingResponse>(), assets, requestLimit, failure: null };
}

/** Normalize optional CDP byte counts without admitting negative, fractional or overflowing totals. */
function byteCount(value: unknown): number {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) return value;
  return 0;
}

/** Retain only valid pending response metadata, replacing redirect metadata for the same ID. */
function recordResponse(state: NetworkCollectorState, requestId: string, response: unknown): void {
  if (!isRecord(response) || typeof response.url !== 'string' || !response.url) return;
  if (!state.responses.has(requestId) && state.assets.length + state.responses.size >= state.requestLimit) {
    state.failure = `Page exceeds the ${state.requestLimit} network request limit; no partial report will be returned.`;
    state.responses.clear();
    return;
  }
  let mimeType = '';
  if (typeof response.mimeType === 'string') mimeType = response.mimeType;
  let statusCode = 0;
  if (typeof response.status === 'number' && Number.isInteger(response.status) && response.status >= 0 && response.status <= 599) statusCode = response.status;
  state.responses.set(requestId, { url: response.url, mimeType, statusCode, encodedDataLength: byteCount(response.encodedDataLength) });
}

/** Consume each response once so duplicate finish/failure events cannot inflate totals or leak memory. */
function finishResponse(state: NetworkCollectorState, requestId: string, event: Record<string, unknown>, failed: boolean): void {
  const response = state.responses.get(requestId);
  state.responses.delete(requestId);
  if (!response || response.url.startsWith('data:') || response.url.startsWith('chrome-extension://')) return;
  let size = byteCount(event.encodedDataLength) || response.encodedDataLength;
  let error: string | undefined;
  if (failed) {
    size = 0;
    error = 'Failed to load';
    if (typeof event.errorText === 'string') error = event.errorText;
  }
  const asset: AnalyzedAsset = { url: response.url, mimeType: response.mimeType, statusCode: response.statusCode, type: classifyResource(response.mimeType, response.url), size };
  if (error !== undefined) asset.error = error;
  state.assets.push(asset);
}

/** Apply recognized network events without trusting their runtime shapes. */
export function handleCdpNetworkEvent(state: NetworkCollectorState, method: string, params: unknown): void {
  if (state.failure) return;
  if (!isRecord(params) || typeof params.requestId !== 'string' || !params.requestId) return;
  if (method === 'Network.responseReceived') recordResponse(state, params.requestId, params.response);
  if (method === 'Network.loadingFinished') finishResponse(state, params.requestId, params, false);
  if (method === 'Network.loadingFailed') finishResponse(state, params.requestId, params, true);
}

/** Construct a consistent report without retaining caller-owned viewport or result-array containers. */
export function buildAnalyzeResult(url: string, viewport: Viewport, assets: readonly AnalyzedAsset[]): AnalyzeResult {
  validateHttpUrl(url);
  validateViewportDimension(viewport.width, 'Width');
  validateViewportDimension(viewport.height, 'Height');
  const assetList = assets.map(asset => ({ ...asset }));
  const totalSize = calculateTotalSize(assetList);
  return { url, viewport: { ...viewport }, assets: assetList, totalSize, totalSizeFormatted: formatBytes(totalSize), requestCount: assetList.length };
}

/** Refuse a partial measurement after a resource limit rather than claiming a falsely passing budget. */
export function finalizeNetworkCollector(state: NetworkCollectorState): AnalyzedAsset[] {
  if (state.failure) throw new Error(state.failure);
  return state.assets.map(asset => ({ ...asset }));
}
