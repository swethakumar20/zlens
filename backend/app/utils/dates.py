"""
dates.py - converts the dashboard's date filter into UTC times for database queries.

The dashboard sends:  from=2026-12-01&to=2026-12-07&tz=330
  - from/to are the user's LOCAL dates (inclusive)
  - tz is the user's offset from UTC in minutes (India = +330)

The database stores UTC, so "1 Dec in India" = 30 Nov 18:30 UTC to 1 Dec 18:30 UTC.
"""
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone

from fastapi import HTTPException


@dataclass
class DateRange:
    start: datetime      # UTC, inclusive
    end: datetime        # UTC, exclusive
    tz_minutes: int      # user's offset, used to group events by the user's local day
    days: int

    def previous(self) -> "DateRange":
        """The period of the same length just before this one (for "vs previous period")."""
        length = self.end - self.start
        return DateRange(self.start - length, self.start, self.tz_minutes, self.days)


def parse_range(date_from: str | None, date_to: str | None, tz: int = 0) -> DateRange:
    tz = max(-840, min(840, int(tz or 0)))
    today_local = (datetime.now(timezone.utc) + timedelta(minutes=tz)).date()
    try:
        d_to = date.fromisoformat(date_to) if date_to else today_local
        d_from = date.fromisoformat(date_from) if date_from else d_to - timedelta(days=6)
    except ValueError:
        raise HTTPException(400, "Dates must look like 2026-12-19")
    if d_from > d_to:
        d_from, d_to = d_to, d_from
    if (d_to - d_from).days > 366:
        raise HTTPException(400, "Date range can be at most one year")

    offset = timedelta(minutes=tz)
    start = datetime.combine(d_from, datetime.min.time()) - offset
    end = datetime.combine(d_to + timedelta(days=1), datetime.min.time()) - offset
    return DateRange(start, end, tz, (d_to - d_from).days + 1)
