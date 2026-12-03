# Privacy Policy — Pageweight

Pageweight measures webpage transfer size entirely on your device. It does not collect, transmit, or store any personal data.

## What Pageweight Accesses

When you click Analyze Page, the extension temporarily attaches Chrome's DevTools Protocol debugger to the active tab, reloads the page, and records network metadata: URLs, MIME types, HTTP status codes, and transfer byte sizes. It does not read page content, form data, passwords, cookies, or authentication headers. The debugger detaches immediately after each scan finishes.

## Where Data Lives

Your latest scan report lives in ephemeral browser session storage (`chrome.storage.session`), which Chrome clears when the browser closes. You can also clear it instantly with the Clear Report button. Your optional size budgets and scan preferences stay on-device in `chrome.storage.local`. The extension never uses `chrome.storage.sync`, so nothing leaves your machine through Chrome's sync infrastructure.

## What Pageweight Does Not Do

Zero outbound network requests from extension pages or background scripts, enforced by a `connect-src 'none'` Content Security Policy. Zero analytics. Zero telemetry. Zero third-party SDKs. Zero server-side storage. The extension does not sell, share, or use data for purposes unrelated to measuring page weight.

## Contact

Brian Anders — https://briananders.com
Source code: https://github.com/briananders/pageweight
