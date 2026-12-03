/**
 * Build the browser extension for one or more targets.
 *
 * Reads compiled JS from the intermediate staging directory (dist-extension-compiled/),
 * copies static assets from the extension source, writes merged per-browser manifests,
 * and verifies all internal file references resolve in each target output.
 *
 * Usage:
 *   node scripts/build-extension.ts                     # all targets
 *   node scripts/build-extension.ts --target chrome     # single target
 *   node scripts/build-extension.ts --target chrome --target edge
 */

import { buildTarget } from './lib/build.ts';
import { readPackageVersion } from './lib/paths.ts';
import { resolveTargets } from './lib/targets.ts';

/**
 * Parse target arguments, read the package version, and build each requested target.
 */
function main(): void {
  const targets = resolveTargets();
  const version = readPackageVersion();

  console.log(`Building extension v${version} for: ${targets.join(', ')}`);

  for (const target of targets) {
    buildTarget(target, version);
  }

  console.log('Extension build complete.');
}

main();
