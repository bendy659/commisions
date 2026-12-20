"""Local portfolio editor. Run with python admin/server.py."""
import json
import os
import tempfile
import threading
import sys
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CONTENT = ROOT / "content.json"
LOCK = threading.Lock()


def valid(data, current):
    if not isinstance(data, dict) or data.keys() != {"orders", "prices", "texts"}:
        return False
    for group in data:
        if not isinstance(data[group], dict) or data[group].keys() != current[group].keys():
            return False
    return (data["orders"]["status"] in ("closed", "queue", "open")
            and all(type(n) is int and 0 <= n <= 100000 for n in data["prices"].values())
            and all(isinstance(s, str) and s.strip() for s in data["texts"].values()))


def save(previous, data):
    with LOCK:
        raw = CONTENT.read_bytes()
        current = json.loads(raw)
        if previous != current:
            return 409
        if not valid(data, current):
            return 422
        payload = (json.dumps(data, ensure_ascii=False, indent=2) + "\n").encode()
        with tempfile.NamedTemporaryFile(dir=CONTENT.parent, delete=False) as file:
            temp = Path(file.name)
        try:
            temp.write_bytes(payload)
            if CONTENT.read_bytes() != raw:
                return 409
            os.replace(temp, CONTENT)
        finally:
            temp.unlink(missing_ok=True)
        return 204


class Editor(SimpleHTTPRequestHandler):
    def __init__(self, *args):
        super().__init__(*args, directory=str(ROOT))

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Frame-Options", "SAMEORIGIN")
        super().end_headers()

    def send_head(self):
        path = Path(self.translate_path(self.path)).resolve()
        if not path.is_relative_to(ROOT) or any(part.startswith(".") for part in path.relative_to(ROOT).parts):
            return self.send_error(404)
        return super().send_head()

    def list_directory(self, path):
        self.send_error(404)

    def do_POST(self):
        if self.path != "/admin/save":
            return self.send_error(404)
        host = "127.0.0.1:" + str(self.server.server_port)
        if (self.headers.get("Host") != host or self.headers.get("Origin") != "http://" + host
                or self.headers.get_content_type() != "application/json"):
            return self.send_error(403)
        try:
            size = int(self.headers.get("Content-Length", 0))
            if not 0 < size <= 1024 * 1024:
                return self.send_error(413)
            body = json.loads(self.rfile.read(size))
            status = save(body["previous"], body["data"])
        except (ValueError, KeyError, TypeError, RecursionError):
            return self.send_error(400)
        except OSError:
            return self.send_error(500)
        self.send_response(status)
        self.end_headers()


if __name__ == "__main__":
    url = "http://127.0.0.1:4174/admin/"
    try:
        server = ThreadingHTTPServer(("127.0.0.1", 4174), Editor)
    except OSError as error:
        if getattr(error, "winerror", None) != 10048:
            raise
        server = None
    if "--open" in sys.argv:
        webbrowser.open(url)
    if server:
        with server:
            print(url)
            server.serve_forever()
