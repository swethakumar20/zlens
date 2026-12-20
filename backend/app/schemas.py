"""
schemas.py - Pydantic models: the exact shape of data coming in and going out.

FastAPI checks every request against these. If a field is missing, has the wrong type
or is too long, the request is rejected with a clear 422/400 error BEFORE our code runs.
"""
import re

from pydantic import BaseModel, Field, field_validator

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


# ---------- Auth ----------
class RegisterIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    email: str = Field(max_length=255)
    password: str = Field(min_length=8, max_length=128)

    @field_validator("email")
    @classmethod
    def valid_email(cls, v: str) -> str:
        v = v.strip().lower()
        if not EMAIL_RE.match(v):
            raise ValueError("Enter a valid email address")
        return v


class LoginIn(BaseModel):
    email: str
    password: str


class UserOut(BaseModel):
    id: int
    name: str
    email: str


class TokenOut(BaseModel):
    token: str
    user: UserOut


# ---------- Websites ----------
class WebsiteIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    domain: str = Field(default="", max_length=255)
    record_sessions: bool = True

    @field_validator("domain")
    @classmethod
    def clean_domain(cls, v: str) -> str:
        # Accept "https://www.zverse.com/path" and keep only "zverse.com"
        v = v.strip().lower()
        v = re.sub(r"^https?://", "", v).split("/")[0].split(":")[0]
        return v[4:] if v.startswith("www.") else v


class WebsiteOut(BaseModel):
    id: int
    name: str
    domain: str
    tracking_id: str
    record_sessions: bool
    snippet: str
    last_event_at: str | None = None


# ---------- Event collection (sent by zlens.js) ----------
class EventIn(BaseModel):
    type: str = Field(max_length=30)
    t: int | None = None                 # client time in ms since 1970
    path: str = Field(default="", max_length=500)
    url: str = Field(default="", max_length=1000)
    title: str = Field(default="", max_length=300)
    ref: str = Field(default="", max_length=1000)
    x: float | None = None
    y: float | None = None
    pw: int | None = None                # page width
    ph: int | None = None                # page height
    sp: int | None = None                # scroll percent
    d: int | None = None                 # duration in ms
    el: str = Field(default="", max_length=300)
    txt: str = Field(default="", max_length=200)
    name: str = Field(default="", max_length=120)
    props: dict = Field(default_factory=dict)


class CollectIn(BaseModel):
    site: str = Field(max_length=20)     # tracking ID
    v: str = Field(min_length=8, max_length=64)   # visitor ID
    s: str = Field(min_length=8, max_length=64)   # session ID
    now: int | None = None               # client clock when sending (to correct wrong clocks)
    tz: str = Field(default="", max_length=64)
    sw: int = 0                          # screen width
    events: list[EventIn] = Field(max_length=500)


class RecordingIn(BaseModel):
    site: str = Field(max_length=20)
    s: str = Field(min_length=8, max_length=64)
    seq: int = 0
    events: list[dict] = Field(max_length=5000)


# ---------- Funnels & AI ----------
class FunnelStep(BaseModel):
    type: str = Field(pattern="^(page|event)$")
    value: str = Field(min_length=1, max_length=200)
    label: str = Field(default="", max_length=120)


class FunnelIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    steps: list[FunnelStep] = Field(min_length=2, max_length=8)


class AskIn(BaseModel):
    question: str = Field(min_length=3, max_length=500)
