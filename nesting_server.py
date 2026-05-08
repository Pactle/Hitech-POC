import json
import mimetypes
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

from nesting_logic import calculate_loads, get_config


ROOT = Path(__file__).resolve().parent
STATIC_DIR = ROOT / "web"


class NestingHandler(SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        return

    def translate_path(self, path):
        parsed = urlparse(path)
        relative = parsed.path.lstrip("/") or "index.html"
        target = (STATIC_DIR / relative).resolve()

        if target == STATIC_DIR.resolve() or STATIC_DIR.resolve() in target.parents:
            return str(target)

        return str(STATIC_DIR / "index.html")

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_GET(self):
        parsed = urlparse(self.path)

        if parsed.path == "/api/config":
            self.send_json(200, get_config())
            return

        if parsed.path == "/":
            self.path = "/index.html"

        return super().do_GET()

    def do_POST(self):
        parsed = urlparse(self.path)

        if parsed.path != "/api/calculate":
            self.send_json(404, {"error": "Unknown endpoint"})
            return

        try:
            payload = self.read_json_body()
            orders = payload.get("orders", [])
            rounding = payload.get("rounding", "ceil")
            transport_mode = payload.get("transport_mode", "trailer")

            if not isinstance(orders, list) or not orders:
                raise ValueError("Please add at least one pipe order.")

            result = calculate_loads(orders, rounding=rounding, transport_mode=transport_mode)
            self.send_json(200, result)
        except Exception as exc:
            self.send_json(400, {"error": str(exc)})

    def read_json_body(self):
        length = int(self.headers.get("Content-Length", "0"))
        body = self.rfile.read(length).decode("utf-8")
        return json.loads(body or "{}")

    def send_json(self, status, payload):
        encoded = json.dumps(payload, indent=2).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(encoded)))
        self.end_headers()
        self.wfile.write(encoded)

    def guess_type(self, path):
        if path.endswith(".js"):
            return "text/javascript"
        return mimetypes.guess_type(path)[0] or "application/octet-stream"


def run(host="127.0.0.1", port=8000):
    server = ThreadingHTTPServer((host, port), NestingHandler)
    print(f"Nesting app running at http://{host}:{port}")
    server.serve_forever()


if __name__ == "__main__":
    run()

