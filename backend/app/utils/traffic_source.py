"""
traffic_source.py - decides where a visit came from.

Rules (checked in this order):
1. The page URL has utm_source/utm_medium tags  -> "campaign" (marketing link)
2. No referrer, or the referrer is the same site -> "direct"
3. Referrer is a search engine                   -> "search"
4. Referrer is a social network                  -> "social"
5. Anything else                                 -> "referral"
"""
from urllib.parse import parse_qs, urlparse

SEARCH_ENGINES = ("google.", "bing.", "yahoo.", "duckduckgo.", "baidu.", "yandex.", "ecosia.", "search.brave.")
SOCIAL_NETWORKS = (
    "facebook.", "fb.com", "instagram.", "linkedin.", "twitter.", "youtube.", "whatsapp.",
    "reddit.", "pinterest.", "quora.", "telegram.", "threads.net", "tiktok.",
)
SOCIAL_SHORT_DOMAINS = {"x.com", "t.co", "lnkd.in", "youtu.be", "wa.me", "t.me"}


def domain_of(url: str) -> str:
    try:
        host = urlparse(url).hostname or ""
    except ValueError:
        return ""
    return host[4:] if host.startswith("www.") else host


def utm_tags(page_url: str) -> dict:
    try:
        qs = parse_qs(urlparse(page_url).query)
    except ValueError:
        return {"utm_source": "", "utm_medium": "", "utm_campaign": ""}
    return {k: (qs.get(k, [""])[0] or "")[:120] for k in ("utm_source", "utm_medium", "utm_campaign")}


def classify_source(referrer: str, page_url: str) -> dict:
    """Returns {"source", "referrer_domain", "utm_source", "utm_medium", "utm_campaign"}."""
    tags = utm_tags(page_url)
    ref_domain = domain_of(referrer)
    page_domain = domain_of(page_url)

    if tags["utm_source"] or tags["utm_medium"] or tags["utm_campaign"]:
        source = "campaign"
    elif not ref_domain or ref_domain == page_domain:
        source = "direct"
        ref_domain = ""
    elif any(s in ref_domain for s in SEARCH_ENGINES):
        source = "search"
    elif ref_domain in SOCIAL_SHORT_DOMAINS or any(s in ref_domain for s in SOCIAL_NETWORKS):
        source = "social"
    else:
        source = "referral"

    return {"source": source, "referrer_domain": ref_domain, **tags}
