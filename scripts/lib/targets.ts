/**
 * Browser target definitions and argument parsing for multi-browser extension builds.
 */

/** All browser targets the build system recognizes. */
export const BUILD_TARGETS = ['chrome', 'edge', 'firefox', 'safari'] as const;

/** Targets that produce store-submittable ZIP archives. */
export const STORE_PACKAGE_TARGETS = ['chrome', 'edge'] as const;

export type BuildTarget = (typeof BUILD_TARGETS)[number];

/**
 * Validate that a string is a recognized build target.
 */
function isValidTarget(value: string): value is BuildTarget {
  return (BUILD_TARGETS as readonly string[]).includes(value);
}

/**
 * Parse --target arguments from process.argv into a deduplicated list of build targets.
 * Returns all BUILD_TARGETS when no --target flags are present.
 */
export function parseTargetArguments(argv: string[]): BuildTarget[] {
  const targets: BuildTarget[] = [];

  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--target') {
      const value = argv[i + 1];
      if (!value || value.startsWith('--')) {
        throw new Error('--target requires a browser name');
      }
      if (!isValidTarget(value)) {
        throw new Error(`Unknown target "${value}". Valid targets: ${BUILD_TARGETS.join(', ')}`);
      }
      targets.push(value);
      i++;
    }
  }

  if (targets.length === 0) {
    return [...BUILD_TARGETS];
  }

  return [...new Set(targets)];
}

/**
 * Resolve targets from process.argv, using all targets as the default.
 */
export function resolveTargets(): BuildTarget[] {
  return parseTargetArguments(process.argv.slice(2));
}
