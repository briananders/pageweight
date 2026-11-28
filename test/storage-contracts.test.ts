/// <reference types="chrome" />
import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { clearLatestReport, getScanLock, loadBudgets, loadLatestReport, loadScanOptions, saveBudgets, saveLatestReport, saveScanOptions, setScanLock } from '../extension/src/storage.ts';
import { DEFAULT_SCAN_OPTIONS, type StoredReport } from '../extension/src/protocol.ts';

let local: Map<string, unknown>;
let session: Map<string, unknown>;
const originalChrome = Reflect.get(globalThis, 'chrome');

/** Emulate the browser's structured-clone storage boundary instead of sharing mutable object references. */
function storageArea(entries: Map<string, unknown>) {
  return {
    async get(key: string) { return { [key]: structuredClone(entries.get(key)) }; },
    async set(values: Record<string, unknown>) { for (const [key, value] of Object.entries(values)) entries.set(key, structuredClone(value)); },
    async remove(key: string) { entries.delete(key); },
  };
}

/** Install isolated local/session storage for each contract test. */
beforeEach(() => {
  local = new Map();
  session = new Map();
  Object.defineProperty(globalThis, 'chrome', { configurable: true, value: { storage: { local: storageArea(local), session: storageArea(session) } } });
});

/** Restore the prior host boundary rather than leaking a mock into another test file. */
afterEach(() => {
  if (originalChrome === undefined) Reflect.deleteProperty(globalThis, 'chrome');
  else Object.defineProperty(globalThis, 'chrome', { configurable: true, value: originalChrome });
});

/** Supply a report with independently checkable totals, request count, viewport and timestamp. */
function reportFixture(): StoredReport {
  return {
    scannedAt: '2026-11-28T00:00:00.000Z',
    result: { url: 'https://example.com/', viewport: { width: 360, height: 600 }, assets: [{ url: 'https://example.com/app.js', type: 'Script', size: 100, mimeType: 'application/javascript', statusCode: 200 }], totalSize: 100, totalSizeFormatted: '100.00 B', requestCount: 1 },
  };
}

describe('extension storage input/output contracts', () => {
  it('round-trips a report through session memory and clears it without touching local budgets', async () => {
    assert.equal(await loadLatestReport(), null);
    const report = reportFixture();
    await saveLatestReport(report);
    assert.deepEqual(await loadLatestReport(), report);
    report.result.assets.length = 0;
    assert.equal((await loadLatestReport())?.result.assets.length, 1);
    await clearLatestReport();
    assert.equal(await loadLatestReport(), null);
  });

  it('rejects corrupted report totals instead of restoring misleading results', async () => {
    const report = reportFixture();
    report.result.totalSize = -1;
    await assert.rejects(() => saveLatestReport(report));
    session.set('pageweightLatestReport', report);
    assert.equal(await loadLatestReport(), null);
  });

  it('persists only valid budgets and returns safe defaults for corrupted storage', async () => {
    assert.deepEqual(await loadBudgets(), {});
    await saveBudgets({ total: '1MB', perImage: 0 });
    assert.deepEqual(await loadBudgets(), { total: '1MB', perImage: 0 });
    local.set('pageweightBudgets', { total: Infinity });
    assert.deepEqual(await loadBudgets(), {});
    await assert.rejects(() => saveBudgets({ total: -1 }));
  });

  it('validates saved scan options by runtime type and bounds', async () => {
    assert.deepEqual(await loadScanOptions(), DEFAULT_SCAN_OPTIONS);
    local.set('pageweightScanOptions', { scroll: 'false', bypassCache: 17, waitAfterScrollMs: Infinity });
    assert.deepEqual(await loadScanOptions(), DEFAULT_SCAN_OPTIONS);
    const options = { scroll: false, bypassCache: false, waitAfterScrollMs: 0 };
    await saveScanOptions(options);
    assert.deepEqual(await loadScanOptions(), options);
    await assert.rejects(() => saveScanOptions({ ...options, waitAfterScrollMs: -1 }));
  });

  it('normalizes unknown lock state and only persists supported states', async () => {
    assert.equal(await getScanLock(), 'idle');
    await setScanLock('running');
    assert.equal(await getScanLock(), 'running');
    await setScanLock('idle');
    assert.equal(await getScanLock(), 'idle');
    session.set('pageweightScanState', 'invalid');
    assert.equal(await getScanLock(), 'idle');
  });
});
