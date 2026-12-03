/**
 * Generate a Safari Web Extension Xcode project from the built Safari extension.
 *
 * Requires macOS and Xcode command line tools. Runs xcrun safari-web-extension-converter
 * against dist-extension/safari/ to produce an Xcode project in safari-xcode/.
 */

import { execFileSync } from 'node:child_process';
import path from 'node:path';

import { DIST_EXTENSION_DIR, SAFARI_PROJECT_DIR } from './lib/paths.ts';
import { buildSafariConverterArguments } from './lib/safari.ts';

/**
 * Verify the platform is macOS and generate the Safari Xcode project.
 */
function main(): void {
  if (process.platform !== 'darwin') {
    throw new Error('Safari extension conversion requires macOS with Xcode command line tools.');
  }

  const safariExtensionDir = path.join(DIST_EXTENSION_DIR, 'safari');
  const args = buildSafariConverterArguments(safariExtensionDir, SAFARI_PROJECT_DIR);

  console.log(`Converting Safari extension to Xcode project...`);
  execFileSync('xcrun', args, { stdio: 'inherit' });
  console.log(`Safari Xcode project generated: ${SAFARI_PROJECT_DIR}`);
}

main();
