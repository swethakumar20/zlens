"""
labels.py - makes page paths and clicked elements readable for people without technical knowledge.

clean_path("/courses.html")  -> "/courses"
clean_path("/index.html")    -> "/"
friendly_label("Enroll now", "a.btn")      -> "Enroll now"
friendly_label("", "input#email")          -> "Email (text field)"
friendly_label("", "img.hero")             -> "Image"
"""
import re

TAG_NAMES = {
    "input": "text field", "textarea": "text box", "select": "dropdown", "img": "image", "a": "link",
    "button": "button", "label": "field label", "h1": "heading", "h2": "heading", "h3": "heading",
    "h4": "heading", "p": "text", "span": "text", "div": "page area", "section": "page section",
    "li": "list item", "svg": "icon", "i": "icon", "header": "page header", "footer": "page footer",
    "nav": "menu", "aside": "side menu", "main": "page area", "table": "table", "td": "table cell",
    "tr": "table row", "form": "form", "summary": "expandable section",
}


def clean_path(path: str) -> str:
    """One readable name per page: no .html, no index, no trailing slash."""
    p = (path or "/").split("?")[0].split("#")[0].strip() or "/"
    if not p.startswith("/"):
        p = "/" + p
    p = re.sub(r"\.html?$", "", p)
    p = re.sub(r"/index$", "/", p)
    if len(p) > 1 and p.endswith("/"):
        p = p.rstrip("/") or "/"
    return p


def _words(identifier: str) -> str:
    return re.sub(r"[-_]+", " ", identifier).strip().capitalize()


def friendly_label(text: str, element: str) -> str:
    """Visible text when there is some; otherwise a plain description of the element."""
    text = (text or "").strip()
    if text:
        return text[:60]
    element = element or ""
    m = re.match(r"([a-z0-9]+)(?:#([\w-]+)|\.([\w-]+))?", element)
    if not m:
        return "Page area"
    tag, ident, cls = m.group(1), m.group(2), m.group(3)
    kind = TAG_NAMES.get(tag, "page element")
    if ident:
        return f"{_words(ident)} ({kind})"
    return kind.capitalize()
