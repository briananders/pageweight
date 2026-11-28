#!/bin/bash
# Publish the stamped checkout only after its repository checks succeed.
set -euo pipefail
: "${RELEASE_VERSION:?Run through scripts/release.py}"
: "${RELEASE_SHA:?Missing source commit}"
: "${RELEASE_TAG:?Missing destination tag}"
npm ci
npx puppeteer browsers install chrome
bash scripts/check.sh
# Probe exact versions; authentication/network failures must never be treated as absence.
ARTIFACTS=()
if [[ "$RELEASE_TARGET" == "chrome" ]]; then
    python3 scripts/publish-chrome.py
    ARTIFACTS=(release/*.zip)
else
    python3 scripts/publish-npm.py
fi

# A destination-specific release tag is the successful-publication checkpoint.
gh release create "$RELEASE_TAG" "${ARTIFACTS[@]}" --target "$RELEASE_SHA" --title "$RELEASE_TAG" --notes "Automated release of $RELEASE_SHA. Version $RELEASE_VERSION."
