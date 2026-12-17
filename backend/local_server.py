"""Lightweight local HTTP server that routes REST requests through lambda_function."""

import argparse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import sys
from urllib.parse import parse_qs, urlparse

SRC_DIR = Path(__file__).resolve().parent / "src"
if str(SRC_DIR) not in sys.path:
    sys.path.insert(0, str(SRC_DIR))

from lambda_function import lambda_handler


def _dispatch_request(method: str, raw_path: str, body: str | None) -> dict:
    parsed = urlparse(raw_path)
    query_params = {
        key: values[0]
        for key, values in parse_qs(parsed.query).items()
        if values
    }
    event = {
        "httpMethod": method,
        "path": parsed.path,
        "pathParameters": None,
        "queryStringParameters": query_params or None,
        "body": body,
        "isBase64Encoded": False,
    }
    return lambda_handler(event, None)


class LambdaProxyHandler(BaseHTTPRequestHandler):
    """Forwards HTTP requests to the unified Lambda handler."""

    def _handle(self) -> None:
        content_length = int(self.headers.get("Content-Length", "0") or 0)
        raw_body = self.rfile.read(content_length).decode("utf-8") if content_length > 0 else None
        result = _dispatch_request(self.command, self.path, raw_body)

        self.send_response(result.get("statusCode", 500))
        for header_name, header_value in (result.get("headers") or {}).items():
            self.send_header(header_name, header_value)
        self.end_headers()
        payload = result.get("body", "")
        if payload:
            self.wfile.write(payload.encode("utf-8"))

    def do_GET(self) -> None:
        self._handle()

    def do_POST(self) -> None:
        self._handle()

    def do_PATCH(self) -> None:
        self._handle()

    def do_OPTIONS(self) -> None:
        self._handle()


def main() -> int:
    parser = argparse.ArgumentParser(description="Run Blanket Run Lambda handlers locally.")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8000)
    args = parser.parse_args()

    server = ThreadingHTTPServer((args.host, args.port), LambdaProxyHandler)
    print(f"Blanket Run API listening on http://{args.host}:{args.port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down.")
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
