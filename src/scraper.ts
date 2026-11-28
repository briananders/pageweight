import { validateDuration, validateHttpUrl, validateViewportDimension } from './validation.ts';
import { createNetworkCollector, handleCdpNetworkEvent, finalizeNetworkCollector, type NetworkCollectorState } from './network.ts';
import puppeteer, { type CDPSession, type Page } from 'puppeteer';
import { formatBytes } from './classify.ts';
import { calculateTotalSize } from './formatters.ts';
import type { AnalyzeOptions, AnalyzeResult } from './types.ts';

const DEFAULT_TIMEOUT_MS = 60000;
const DEFAULT_WAIT_AFTER_SCROLL_MS = 2000;

/**
 * Wait for a fixed number of milliseconds.
 */
function delay(durationMs: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, durationMs);
  });
}

/**
 * Incrementally scroll a page from top to bottom so lazy-loaded assets are requested.
 */
async function scrollToBottom(page: Page, timeoutMs: number): Promise<void> {
  await page.evaluate(async (durationMs) => {
    await new Promise<void>((resolve) => {
      const scrollStep = Math.max(window.innerHeight / 2, 400);
      const scrollDelayMs = 200;
      let lastScrollTop = -1;
      const deadline = performance.now() + durationMs;

      const timer = setInterval(() => {
        window.scrollBy(0, scrollStep);
        const currentScroll = document.documentElement.scrollTop || document.body.scrollTop;
        // Stop once the scroll position no longer advances, indicating the bottom of the document.
        if (currentScroll === lastScrollTop || performance.now() >= deadline) {
          clearInterval(timer);
          resolve();
        }
        lastScrollTop = currentScroll;
      }, scrollDelayMs);
    });
  }, timeoutMs);
}

/**
 * Attach Chrome DevTools Protocol network listeners to collect every non-data asset into memory.
 */
async function attachNetworkCollector(
  client: CDPSession
): Promise<NetworkCollectorState> {
  await client.send('Network.enable');

  const state = createNetworkCollector();
  client.on('Network.responseReceived', event => handleCdpNetworkEvent(state, 'Network.responseReceived', event));
  client.on('Network.loadingFinished', event => handleCdpNetworkEvent(state, 'Network.loadingFinished', event));
  client.on('Network.loadingFailed', event => handleCdpNetworkEvent(state, 'Network.loadingFailed', event));
  return state;
}

/**
 * Validate options passed to analyze before launching Chromium.
 */
function validateAnalyzeOptions(url: string, width: number, height: number): void {
  if (!url) {
    throw new Error('URL is required');
  }
  validateHttpUrl(url);
  validateViewportDimension(width, 'Width');
  validateViewportDimension(height, 'Height');
}

/**
 * Launch headless Chromium, scrape all network requests for a URL, and return the aggregated weight report.
 */
export async function analyze(options: AnalyzeOptions): Promise<AnalyzeResult> {
  const url = options.url;
  const width = options.width;
  const height = options.height ?? width;
  const timeout = options.timeout ?? DEFAULT_TIMEOUT_MS;
  const scroll = options.scroll ?? true;
  const waitAfterScroll = options.waitAfterScroll ?? DEFAULT_WAIT_AFTER_SCROLL_MS;

  validateAnalyzeOptions(url, width, height);
  validateDuration(timeout, 'Timeout', 1);
  validateDuration(waitAfterScroll, 'Wait after scroll', 0);
  if (typeof scroll !== 'boolean') throw new TypeError('Scroll must be a boolean.');

  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  try {
    const page = await browser.newPage();
    await page.setViewport({ width, height });

    const client = await page.createCDPSession();
    const collector = await attachNetworkCollector(client);

    await page.goto(url, { waitUntil: 'networkidle2', timeout });

    if (scroll) {
      await scrollToBottom(page, timeout);
      if (waitAfterScroll > 0) {
        await delay(waitAfterScroll);
      }
    }

    const assets = finalizeNetworkCollector(collector);
    const totalSize = calculateTotalSize(assets);

    return {
      url,
      viewport: { width, height },
      assets,
      totalSize,
      totalSizeFormatted: formatBytes(totalSize),
      requestCount: assets.length,
    };
  } finally {
    await browser.close();
  }
}
