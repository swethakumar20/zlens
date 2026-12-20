"""
geo.py - works out the visitor's country WITHOUT storing their IP address.

1. If the hosting platform adds a country header (Cloudflare: CF-IPCountry,
   Vercel: X-Vercel-IP-Country), use it. These come from an IP lookup done by the platform.
2. Otherwise use the browser's time zone (e.g. "Asia/Kolkata" -> India), which the tracker sends.
   pytz ships the official time-zone -> country table, so this works offline.

Limitation (worth saying in the interview): time zone is approximate for countries
that share a zone, but it needs no third-party service and stores no personal data.
"""
import pytz

COUNTRY_HEADERS = ("cf-ipcountry", "x-vercel-ip-country", "x-country-code", "x-appengine-country")

# Build "time zone -> country code" once, from pytz's "country code -> time zones" table.
_TZ_TO_COUNTRY: dict[str, str] = {}
for code, zones in pytz.country_timezones.items():
    for zone in zones:
        _TZ_TO_COUNTRY.setdefault(zone, code)
# Old names some browsers still report
_TZ_TO_COUNTRY.update({"Asia/Calcutta": "IN", "Asia/Kolkata": "IN", "Asia/Saigon": "VN", "Asia/Katmandu": "NP"})


def country_from_request(headers, browser_tz: str) -> str:
    for h in COUNTRY_HEADERS:
        value = (headers.get(h) or "").strip().upper()
        if len(value) == 2 and value.isalpha() and value != "XX":
            return value
    return _TZ_TO_COUNTRY.get((browser_tz or "").strip(), "")


def country_name(code: str) -> str:
    if not code:
        return "Unknown"
    return pytz.country_names.get(code.upper(), code.upper())
