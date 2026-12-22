"""Local dev server for the static site: `python serve_static.py [port]` (default 8532).

Same as `python -m http.server`, with one difference: every response carries
`Cache-Control: no-store`. Plain http.server sends no caching headers, so
Chrome decides for itself how long to reuse a page it has already loaded, and
after you edit a file you can keep seeing the old version until you hard-refresh.
For local development you always want the file as it is on disk right now.
"""
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


class NoCacheHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store, max-age=0")
        super().end_headers()


def main() -> None:
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8532
    handler = partial(NoCacheHandler, directory=str(Path(__file__).resolve().parent))
    with ThreadingHTTPServer(("", port), handler) as server:
        print(f"Serving MindSpace on http://localhost:{port} (no-cache)")
        server.serve_forever()


if __name__ == "__main__":
    main()
