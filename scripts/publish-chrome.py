"""Upload and submit a versioned Chrome extension using the official V2 API."""
import json
import os
from pathlib import Path
import time
import urllib.error
import urllib.parse
import urllib.request


def request(url, data=None, token=None, content_type="application/json"):
    """Keep OAuth credentials out of command arguments, exceptions and logs."""
    headers = {"Content-Type": content_type}
    if token:
        headers["Authorization"] = "Bearer " + token
    try:
        with urllib.request.urlopen(urllib.request.Request(url, data=data, headers=headers), timeout=120) as response:
            return json.load(response)
    except urllib.error.HTTPError as error:
        raise RuntimeError(f"Chrome API returned HTTP {error.code}; inspect the developer dashboard") from None


def publish(token, name, archive, version):
    """Resume accepted submissions and reject failed or unfinished uploads."""
    endpoint = "https://chromewebstore.googleapis.com/v2/" + name
    status = request(endpoint + ":fetchStatus", token=token)
    for key in ["publishedItemRevisionStatus", "submittedItemRevisionStatus"]:
        revision = status.get(key, {})
        if any(channel.get("crxVersion") == version for channel in revision.get("distributionChannels", [])) and revision.get("state") in {"PUBLISHED", "PENDING_REVIEW", "STAGED"}:
            print("Chrome version already published or submitted")
            return
    result = request("https://chromewebstore.googleapis.com/upload/v2/" + name + ":upload", archive.read_bytes(), token, "application/zip")
    state = result.get("uploadState")
    for _ in range(30):
        if state != "IN_PROGRESS":
            break
        time.sleep(10)
        state = request(endpoint + ":fetchStatus", token=token).get("lastAsyncUploadState")
    if state != "SUCCEEDED":
        raise RuntimeError(f"Chrome upload did not succeed: {state}")
    result = request(endpoint + ":publish", json.dumps({"publishType": "DEFAULT_PUBLISH", "blockOnWarnings": True}).encode(), token)
    if result.get("state") not in {"PENDING_REVIEW", "PUBLISHED", "STAGED"}:
        raise RuntimeError("Chrome did not accept the publication submission")
    print("Chrome submission accepted; store review still controls public availability")


def main():
    """Exchange an OAuth refresh token and publish the single current archive."""
    values = {key: os.environ[key] for key in ["CHROME_CLIENT_ID", "CHROME_CLIENT_SECRET", "CHROME_REFRESH_TOKEN", "CHROME_PUBLISHER_ID", "CHROME_EXTENSION_ID"]}
    form = urllib.parse.urlencode({"client_id": values["CHROME_CLIENT_ID"], "client_secret": values["CHROME_CLIENT_SECRET"], "refresh_token": values["CHROME_REFRESH_TOKEN"], "grant_type": "refresh_token"}).encode()
    token = request("https://oauth2.googleapis.com/token", form, content_type="application/x-www-form-urlencoded")["access_token"]
    version = Path("VERSION").read_text().strip()
    archives = list(Path("release").glob(f"pageweight-chrome-v{version}.zip"))
    if len(archives) != 1:
        raise ValueError(f"Expected exactly one Chrome archive pageweight-chrome-v{version}.zip")
    name = "publishers/" + values["CHROME_PUBLISHER_ID"] + "/items/" + values["CHROME_EXTENSION_ID"]
    publish(token, name, archives[0], version)


if __name__ == "__main__":
    main()
