"""
user_agent.py - turns a browser's User-Agent text into device, browser and OS.

Example input:
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 ... Chrome/131.0 Mobile Safari/537.36"
Output:
  {"device": "mobile", "browser": "Chrome", "os": "Android"}

The order of the checks matters: Edge and Opera also contain "Chrome" in their text,
so they must be checked before Chrome.
"""
import re

BOT_PATTERN = re.compile(
    r"bot|crawl|spider|slurp|headless|lighthouse|pingdom|uptime|monitor|preview|python-requests|curl|wget",
    re.IGNORECASE,
)


def is_bot(ua: str) -> bool:
    return not ua or bool(BOT_PATTERN.search(ua))


def parse_user_agent(ua: str) -> dict:
    ua = ua or ""
    low = ua.lower()

    # Device
    if "ipad" in low or "tablet" in low or ("android" in low and "mobile" not in low):
        device = "tablet"
    elif "mobi" in low or "iphone" in low or "android" in low:
        device = "mobile"
    else:
        device = "desktop"

    # Browser (order matters)
    if "edg/" in low or "edge/" in low:
        browser = "Edge"
    elif "opr/" in low or "opera" in low:
        browser = "Opera"
    elif "samsungbrowser" in low:
        browser = "Samsung Internet"
    elif "firefox/" in low or "fxios" in low:
        browser = "Firefox"
    elif "chrome/" in low or "crios" in low:
        browser = "Chrome"
    elif "safari/" in low:
        browser = "Safari"
    else:
        browser = "Other"

    # Operating system
    if "windows" in low:
        os_name = "Windows"
    elif "iphone" in low or "ipad" in low or "ios" in low:
        os_name = "iOS"
    elif "android" in low:
        os_name = "Android"
    elif "mac os" in low or "macintosh" in low:
        os_name = "macOS"
    elif "cros" in low:
        os_name = "ChromeOS"
    elif "linux" in low:
        os_name = "Linux"
    else:
        os_name = "Other"

    return {"device": device, "browser": browser, "os": os_name}
