# Chrome Web Store Listing — Pageweight

> Listing draft for publisher review.

## Store Listing

**Extension Name**
Pageweight

**Short Description**
Measure webpage transfer size in the Chrome side panel. Find the largest assets, check size budgets, and export reports.

**Detailed Description**
Open Pageweight beside an HTTP or HTTPS page and click Analyze Page. Pageweight reloads the tab and measures how many bytes its resources transfer. Turn on cache bypass to measure a cold load, or enable scrolling to include lazy-loaded images and media.

See which scripts, images, fonts and stylesheets account for the most bytes. Each group lists its largest files first. Set a budget for the whole page, a resource type or an individual asset to see which limits the page exceeds.

Copy the results or download a text, JSON or CSV report. The scan runs in your browser. Your latest report stays in session storage until you clear it or close Chrome. Your budgets and scan preferences stay on your device.

**Category**
Developer Tools

**Single Purpose**
Measure the initial-load transfer weight of the active webpage, check asset size budgets, and export the breakdown.

**Primary Language**
English

## Graphics & Assets

| Asset | Dimensions | Status | Filename |
|-------|-----------|--------|----------|
| Store Icon [REQUIRED] | 128×128 PNG | ✅ Ready | `extension/icons/icon-128.png` |
| Screenshot 1 [REQUIRED] | 1280×800 PNG | ✅ Ready | `store-assets/screenshot-1-report-1280x800.png` |
| Screenshot 2 [RECOMMENDED] | 1280×800 PNG | ✅ Ready | `store-assets/screenshot-2-budgets-1280x800.png` |
| Small Promo Tile [RECOMMENDED] | 440×280 PNG | ✅ Ready | `store-assets/promo-tile-440x280.png` |

### Screenshot Notes
- Screenshot 1 (1280×800, report): Shows the Pageweight side panel displaying total weight summary, proportional breakdown bar, budget violation alerts, export toolbar, and grouped assets sorted largest-first.
- Screenshot 2 (1280×800, budgets): Shows the Pageweight side panel with the configurable page weight budgets panel expanded.
- The side panel is dark-only (briananders.com design system), so there is no light-theme screenshot. Regenerate all three graphics with `npm run build:extension && node scripts/generate-store-assets.ts`.
- Small Promo Tile (440×280): Clean Pageweight brand graphic for Chrome Web Store search and category tiles.

## Permissions Justification

| Permission | Type | Justification |
|------------|------|---------------|
| `sidePanel` | permissions | Displays the Pageweight audit interface in Chrome's side panel so users can inspect asset weights, adjust size budgets, and export reports beside the webpage without losing state when interacting with the page. |
| `tabs` | permissions | Reads the active tab's URL and ID so Pageweight can display which page will be audited and verify that it is an analyzable HTTP or HTTPS page before starting a scan. |
| `debugger` | permissions | Attaches temporarily only when the user clicks Analyze Page to measure accurate wire transfer byte sizes across first-party and cross-origin network responses, then detaches immediately in a finally block once the scan completes. |
| `scripting` | permissions | Reads the active tab's live viewport dimensions and, when enabled by the user, scrolls the page from top to bottom during a scan so lazy-loaded images and media are included in the weight measurement. |
| `storage` | permissions | Stores the user's optional size budgets and scan preferences locally on-device (`storage.local`) and holds the latest report temporarily in browser session memory (`storage.session`, cleared on browser close or via Clear Report). Never uses `storage.sync` or remote servers. |
| `http://*/*` | host_permissions | Allows users to measure page weight on any HTTP webpage they explicitly choose to audit from the side panel. |
| `https://*/*` | host_permissions | Allows users to measure page weight on any HTTPS webpage they explicitly choose to audit from the side panel. |

## Privacy & Data Use

### Data Collection

**Does the extension collect user data?** No

- Zero outbound network requests from extension pages or background scripts (enforced via `connect-src 'none'` CSP).
- Zero server-side storage, zero analytics, zero telemetry, zero third-party SDKs.
- Zero use of `chrome.storage.sync`; no data leaves the user's device.
- Scan results live strictly in ephemeral `chrome.storage.session` and can be cleared immediately via the Clear Report button.

### Data Use Certification
- [x] Data is NOT sold to third parties
- [x] Data is NOT used for purposes unrelated to the extension's core functionality
- [x] Data is NOT used for creditworthiness or lending purposes

## Privacy Policy

The proposed listing URL is `https://briananders.com/pageweight/privacy.html`. It returned HTTP 404 on November 28, 2026. Before submitting, serve [the policy](docs/privacy.html) at that address and confirm it opens as a readable page while signed out.

## Distribution

**Visibility**: Public
**Regions**: All regions

## Developer Info

**Publisher Name**
Brian Anders

**Website / Homepage URL**
https://briananders.com

**Support URL**
https://github.com/briananders/pageweight/issues

The name and links above are the intended dashboard values. Confirm the publisher display name and verified contact email on the dashboard Account page. Set the homepage and support links on the Store listing page. Google manages the optional verified publisher URL separately. [Chrome account fields](https://developer.chrome.com/docs/webstore/set-up-account) · [Store listing fields](https://developer.chrome.com/docs/webstore/cws-dashboard-listing)

## Submission Package

Build and package the clean Chrome Web Store submission ZIP:

```bash
npm run package:extension
```

Upload the generated `release/pageweight-chrome-v<version>.zip` archive to the Chrome Web Store Developer Dashboard. The packager excludes source maps (`*.map`), tests, build configs, documentation, and store graphics.

The ZIP manifest carries the shared version from `VERSION`. Keep the dashboard description version-independent.

## Review Notes

### Known Issues / Limitations
Chrome displays its standard debugging infobar while a scan is actively running because `debugger` is attached for exact cross-origin wire transfer sizes. The extension detaches immediately after each scan finishes.

Automatic main submissions, shared npm/Chrome versioning, OAuth setup, and agent deployment commands are documented in [DEPLOYMENT.md](DEPLOYMENT.md). Google review still controls store availability.
