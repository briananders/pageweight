/**
 * Package built browser extensions into deterministic ZIP archives for store submission.
 *
 * Iterates over STORE_PACKAGE_TARGETS (chrome, edge), creates fflate-based deterministic
 * ZIPs with sorted entries and fixed timestamps, and writes them to the release/ directory.
 */

import { packageTarget } from './lib/package.ts';
import { readPackageVersion } from './lib/paths.ts';
import { STORE_PACKAGE_TARGETS } from './lib/targets.ts';

/**
 * Package each store-submittable target into a release ZIP archive.
 */
function main(): void {
  const version = readPackageVersion();

  console.log(`Packaging extension v${version} for store submission...`);

  for (const target of STORE_PACKAGE_TARGETS) {
    packageTarget(target, version);
  }

  console.log('Extension packaging complete.');
}

main();
