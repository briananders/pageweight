import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { formatBytes, parseSizeString, truncateUrl, classifyResource } from '../src/classify.ts';
import { calculateTotalSize, groupAndSort, formatCSV, formatJSON, formatTable } from '../src/formatters.ts';
import { analyze } from '../src/scraper.ts';
import { createNetworkCollector, handleCdpNetworkEvent } from '../extension/src/collector.ts';
import { checkBudgets } from '../src/budgets.ts';
import type { Asset } from '../src/types.ts';

describe('numeric and output contracts', () => {
  it('formats fractional bytes without selecting a negative unit index', () => {
    assert.equal(formatBytes(0.5), '0.50 B');
  });

  for (const size of [Number.MAX_SAFE_INTEGER + 1, '999999999999999999999999GB', '9'.repeat(400)]) {
    it(`rejects unsafe byte counts: ${String(size).slice(0, 30)}`, () => {
      assert.throws(() => parseSizeString(size), /safe|range|size/i);
    });
  }

  for (const length of [0, 1, 2, 3, 8]) {
    it(`keeps truncated display text inside a ${length}-character boundary`, () => {
      assert.ok(truncateUrl('https://example.com/long', length).length <= length);
    });
  }

  it('rejects invalid truncation limits rather than coercing them', () => {
    for (const limit of [-1, 1.5, NaN, Infinity]) assert.throws(() => truncateUrl('long', limit));
  });

  it('distinguishes XML from SVG and ignores dots in hostnames and parent directories', () => {
    assert.equal(classifyResource('application/xml', 'https://example.com/feed'), 'XML');
    assert.equal(classifyResource('image/svg+xml', 'https://example.com/logo'), 'Image');
    assert.equal(classifyResource(null, 'https://app.js/path'), 'Other');
    assert.equal(classifyResource(null, 'https://example.com/app.js/without-extension'), 'Other');
  });

  for (const size of [-1, NaN, Infinity, 0.5, Number.MAX_SAFE_INTEGER + 1]) {
    it(`rejects invalid asset bytes across formatters and budgets: ${size}`, () => {
      const assets: Asset[] = [{ url: 'https://example.com/app.js', type: 'Script', size }];
      for (const formatter of [calculateTotalSize, groupAndSort, formatCSV, formatJSON, formatTable]) {
        assert.throws(() => formatter(assets), /size|bytes/i);
      }
      assert.throws(() => checkBudgets(assets, { total: 100 }), /size|bytes/i);
    });
  }

  it('rejects overflow in otherwise individually valid asset sizes', () => {
    const assets: Asset[] = [{ url: 'first', type: 'Script', size: Number.MAX_SAFE_INTEGER }, { url: 'second', type: 'Script', size: 1 }];
    assert.throws(() => calculateTotalSize(assets), /safe|total|range/i);
  });

  it('rejects unexpected resource types and preserves caller ordering', () => {
    assert.throws(() => groupAndSort([{ url: 'bad', size: 1, type: 'constructor' } as unknown as Asset]));
    const assets: Asset[] = [{ url: 'small', size: 1, type: 'Image' }, { url: 'large', size: 10, type: 'Image' }];
    const original = structuredClone(assets);
    assert.deepEqual(groupAndSort(assets).grouped.Image?.map(asset => asset.url), ['large', 'small']);
    assert.deepEqual(assets, original);
  });
});

describe('scraper boundary validation before launching a browser', () => {
  for (const url of ['file:///etc/passwd', 'javascript:alert(1)', 'not a URL']) {
    it(`rejects unsupported URL ${url}`, async () => {
      await assert.rejects(() => analyze({ url, width: 360 }), /URL|HTTP/i);
    });
  }
  for (const width of [0.5, Infinity, 1e10]) {
    it(`rejects invalid viewport width ${width}`, async () => {
      await assert.rejects(() => analyze({ url: 'https://example.com', width }), /Width|width|viewport/i);
    });
  }
  for (const timeout of [0, -1, NaN, Infinity, 1.5, 2 ** 32]) {
    it(`rejects invalid timeout ${timeout}`, async () => {
      await assert.rejects(() => analyze({ url: 'https://example.com', width: 360, timeout }), /timeout|Timeout/i);
    });
  }
});

describe('CDP collector resource and input boundaries', () => {
  it('consumes a request exactly once and releases pending response memory', () => {
    const state = createNetworkCollector();
    handleCdpNetworkEvent(state, 'Network.responseReceived', { requestId: 'one', response: { url: 'https://example.com/app.js', mimeType: 'application/javascript', status: 200 } });
    handleCdpNetworkEvent(state, 'Network.loadingFinished', { requestId: 'one', encodedDataLength: 100 });
    handleCdpNetworkEvent(state, 'Network.loadingFinished', { requestId: 'one', encodedDataLength: 100 });
    assert.equal(state.assets.length, 1);
    assert.equal(state.responses.size, 0);
    assert.equal(state.assets[0]?.size, 100);
  });

  it('rejects malformed external event fields without crashing or emitting invalid assets', () => {
    const state = createNetworkCollector();
    for (const url of [12, {}, [], null]) {
      handleCdpNetworkEvent(state, 'Network.responseReceived', { requestId: 'bad', response: { url } });
      assert.doesNotThrow(() => handleCdpNetworkEvent(state, 'Network.loadingFinished', { requestId: 'bad', encodedDataLength: -1 }));
    }
    assert.equal(state.assets.length, 0);
    assert.equal(state.responses.size, 0);
  });
});

describe('strict CLI numeric tokens', () => {
  for (const token of ['360px', '1e3', '2.5', '360extra']) {
    it(`does not partially parse an invalid viewport token: ${token}`, async () => {
      const { parseArgs, validateOptions } = await import('../src/cli.ts');
      assert.throws(() => validateOptions(parseArgs(['node', 'pageweight', 'https://example.com', token])));
    });
  }
});

describe('bounded network collection', () => {
  it('rejects an over-capacity scan instead of returning a misleading partial report', async () => {
    const { finalizeNetworkCollector } = await import('../src/network.ts');
    const state = createNetworkCollector([], 2);
    for (const requestId of ['one', 'two', 'three']) {
      handleCdpNetworkEvent(state, 'Network.responseReceived', { requestId, response: { url: `https://example.com/${requestId}`, mimeType: 'text/plain', status: 200 } });
    }
    assert.equal(state.responses.size, 0);
    assert.throws(() => finalizeNetworkCollector(state), /limit|requests|capacity/i);
  });

  it('returns exact completed output at the configured boundary', async () => {
    const { finalizeNetworkCollector } = await import('../src/network.ts');
    assert.throws(() => createNetworkCollector([], 0));
    const state = createNetworkCollector([], 1);
    handleCdpNetworkEvent(state, 'Network.responseReceived', { requestId: 'one', response: { url: 'https://example.com/', status: 200, mimeType: 'text/html' } });
    handleCdpNetworkEvent(state, 'Network.loadingFinished', { requestId: 'one', encodedDataLength: 20 });
    assert.equal(finalizeNetworkCollector(state).length, 1);
    assert.equal(finalizeNetworkCollector(state)[0]?.size, 20);
  });
});

// Optional unset rules retain the public Budgets contract and do not impose a limit.
describe('optional budget compatibility', () => {
  it('accepts explicit null and undefined rules without changing report output', () => {
    assert.deepEqual(checkBudgets([], { total: null, image: undefined }), []);
  });
});

describe('spreadsheet exports', () => {
  it('treats formula-like cells as text without changing the input or JSON', () => {
    for (const url of ['=2+2', '  +1', '-1', '@sum', '\t＝1', '＋1', '－1', '＠a']) {
      const assets: Asset[] = [{ url, type: 'Script', size: 10 }];
      assert.ok(formatCSV(assets).includes(`,"'${url}",`));
      assert.equal(JSON.parse(formatJSON(assets)).groups.Script.assets[0].url, url);
    }
  });
});
