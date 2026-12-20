"""
serve_sites.py - runs the three demo websites on your laptop, each on its own port:

    zVerse -> http://localhost:5501
    zForge -> http://localhost:5502
    zOps   -> http://localhost:5503

Run from the zlens folder:  python demo-sites/serve_sites.py
Stop with Ctrl+C. (Uses only Python's built-in web server - nothing to install.)
"""
import functools
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HERE = Path(__file__).resolve().parent
SITES = {"zverse": 5501, "zforge": 5502, "zops": 5503}


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def translate_path(self, path):
        # Clean URLs, like the live hosting: /courses serves courses.html
        real = super().translate_path(path)
        if not Path(real).exists() and Path(real + ".html").exists():
            return real + ".html"
        return real

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")  # always load the latest files while developing
        super().end_headers()


def serve(folder: str, port: int):
    handler = functools.partial(QuietHandler, directory=str(HERE / folder))
    ThreadingHTTPServer(("127.0.0.1", port), handler).serve_forever()


if __name__ == "__main__":
    for name, port in SITES.items():
        threading.Thread(target=serve, args=(name, port), daemon=True).start()
        print(f"  {name:7} -> http://localhost:{port}")
    print("Demo sites running. Press Ctrl+C to stop.")
    try:
        threading.Event().wait()
    except KeyboardInterrupt:
        print("Stopped.")
