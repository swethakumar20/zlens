"""
Unit tests for the metric definitions, using small datasets where the right answer
can be worked out by hand. Run from the backend folder with:  pytest -v
"""
import pandas as pd

from app.ai.insights import numbers_are_grounded, zscore_anomalies
from app.analytics.behaviour import compute_funnel, scroll_reach
from app.analytics.metrics import compute_kpis, pct_change
from app.utils.traffic_source import classify_source
from app.utils.user_agent import is_bot, parse_user_agent


def make_sessions(rows):
    return pd.DataFrame(rows, columns=["id", "visitor_id", "pageviews"])


def test_bounce_rate_is_single_page_sessions_over_all_sessions():
    # 4 sessions, 1 of them viewed only one page -> bounce rate 25%
    s = make_sessions([("s1", "v1", 1), ("s2", "v1", 3), ("s3", "v2", 2), ("s4", "v3", 4)])
    pv = pd.DataFrame({"visitor_id": ["v1"] * 4 + ["v2"] * 2 + ["v3"] * 4})
    kpis = compute_kpis(s, pv, pd.DataFrame(columns=["duration_ms"]))
    assert kpis["bounce_rate"] == 25.0
    assert kpis["sessions"] == 4
    assert kpis["visitors"] == 3
    assert kpis["pageviews"] == 10
    assert kpis["pages_per_session"] == 2.5


def test_time_on_page_caps_tabs_left_open():
    s = make_sessions([("s1", "v1", 2)])
    leaves = pd.DataFrame({"duration_ms": [30_000, 90_000, 10 * 3600 * 1000]})  # 30 s, 90 s, 10 hours
    kpis = compute_kpis(s, pd.DataFrame({"visitor_id": ["v1", "v1"]}), leaves)
    # 10 hours is capped at 30 minutes: (30 + 90 + 1800) / 3 = 640 s
    assert kpis["avg_time_on_page"] == 640.0


def test_empty_data_gives_zeros_not_errors():
    kpis = compute_kpis(make_sessions([]), pd.DataFrame(columns=["visitor_id"]), pd.DataFrame(columns=["duration_ms"]))
    assert kpis == {"pageviews": 0, "visitors": 0, "sessions": 0, "bounce_rate": 0.0,
                    "avg_time_on_page": 0.0, "pages_per_session": 0.0}


def test_pct_change():
    assert pct_change(120, 100) == 20.0
    assert pct_change(5, 0) is None


def test_traffic_sources():
    page = "https://zverse.app/courses.html"
    assert classify_source("", page)["source"] == "direct"
    assert classify_source("https://www.google.com/search?q=ai", page)["source"] == "search"
    assert classify_source("https://l.instagram.com/", page)["source"] == "social"
    assert classify_source("https://t.co/abc", page)["source"] == "social"
    assert classify_source("https://blog.example.com/post", page)["source"] == "referral"
    assert classify_source("https://zverse.app/", page)["source"] == "direct"          # same site
    camp = classify_source("https://google.com", page + "?utm_source=insta&utm_campaign=dec")
    assert camp["source"] == "campaign" and camp["utm_campaign"] == "dec"


def test_user_agent_parsing():
    android = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36"
    edge = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36 Edg/131.0"
    iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1"
    assert parse_user_agent(android) == {"device": "mobile", "browser": "Chrome", "os": "Android"}
    assert parse_user_agent(edge) == {"device": "desktop", "browser": "Edge", "os": "Windows"}
    assert parse_user_agent(iphone) == {"device": "mobile", "browser": "Safari", "os": "iOS"}
    assert is_bot("Googlebot/2.1") and not is_bot(android)


def test_funnel_requires_steps_in_order():
    steps = [{"type": "page", "value": "/"}, {"type": "page", "value": "/courses"},
             {"type": "event", "value": "enroll"}]
    t = pd.Timestamp("2026-12-19")
    ev = pd.DataFrame([
        # s1 completes all three steps in order
        ("s1", t, "pageview", "/", ""), ("s1", t + pd.Timedelta("1min"), "pageview", "/courses", ""),
        ("s1", t + pd.Timedelta("2min"), "custom", "/courses", "enroll"),
        # s2 reaches step 2 only
        ("s2", t, "pageview", "/", ""), ("s2", t + pd.Timedelta("1min"), "pageview", "/courses", ""),
        # s3 enrolls WITHOUT visiting / first -> counts for nothing
        ("s3", t, "pageview", "/courses", ""), ("s3", t + pd.Timedelta("1min"), "custom", "/courses", "enroll"),
    ], columns=["session_id", "ts", "type", "path", "name"])
    res = compute_funnel(steps, ev)
    assert [r["sessions"] for r in res] == [2, 2, 1]
    assert res[2]["conversion"] == 50.0 and res[2]["drop_off"] == 50.0


def test_scroll_reach():
    reach = scroll_reach(pd.Series([10, 30, 60, 80, 100]))
    assert reach == {"25": 80.0, "50": 60.0, "75": 40.0, "100": 20.0}


def test_anomaly_detection_flags_a_clear_spike_only():
    days = pd.date_range("2026-12-01", periods=15).strftime("%Y-%m-%d")
    values = [50, 52, 48, 51, 49, 50, 53, 47, 50, 52, 49, 51, 50, 48, 120]   # last day is a spike
    found = zscore_anomalies(pd.Series(values, index=days), first_day="2026-12-08")
    assert len(found) == 1 and found[0]["date"] == "2026-12-15" and found[0]["direction"] == "spike"


def test_ai_numbers_must_come_from_facts():
    facts = {"current": {"bounce_rate": 68.2, "visitors": 412}}
    assert numbers_are_grounded("Bounce rate is 68.2% across 412 visitors. Try 3 changes.", facts)
    assert not numbers_are_grounded("Bounce rate is 75% this week.", facts)
