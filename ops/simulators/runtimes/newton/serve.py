#!/usr/bin/env python3
"""Internal, authenticated HTTP adapter for the Newton contact experiment."""

import argparse
import hmac
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import subprocess
import sys
import threading


RUNNER = Path(__file__).with_name("run_contact.py")
ROUTE = "/v1/experiments/contact-friction/"
PRESETS = frozenset(("slick", "low", "medium", "high"))
RUN_TIMEOUT_S = 30
WARMUP_TIMEOUT_S = 120


def execute(preset, timeout):
    return subprocess.run(
        [sys.executable, "-B", str(RUNNER), "--preset", preset],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        timeout=timeout,
        check=True,
    ).stdout


class InternalServer(ThreadingHTTPServer):
    request_queue_size = 8

    def __init__(self, address, api_token):
        self.api_key = b"Bearer " + api_token.encode()
        self.running = threading.BoundedSemaphore(1)
        self.connections = threading.BoundedSemaphore(8)
        super().__init__(address, Handler)

    def process_request(self, request, client_address):
        if not self.connections.acquire(blocking=False):
            self.shutdown_request(request)
            return
        try:
            super().process_request(request, client_address)
        except BaseException:
            self.connections.release()
            raise

    def process_request_thread(self, request, client_address):
        try:
            super().process_request_thread(request, client_address)
        finally:
            self.connections.release()


class Handler(BaseHTTPRequestHandler):
    def setup(self):
        self.request.settimeout(5)
        super().setup()

    def send_json(self, status, data, extra_headers=()):
        payload = data if isinstance(data, bytes) else json.dumps(data).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(payload)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        for name, value in extra_headers:
            self.send_header(name, value)
        self.end_headers()
        self.wfile.write(payload)

    def do_GET(self):
        if self.path == "/healthz":
            self.send_json(200, {"status": "ready", "experiment": "contact-friction"})
        else:
            self.send_json(404, {"error": "unknown route"})

    def do_POST(self):
        supplied = self.headers.get("Authorization", "").encode()
        if not hmac.compare_digest(supplied, self.server.api_key):
            self.send_json(401, {"error": "authentication required"})
            return
        preset = self.path.removeprefix(ROUTE)
        if not self.path.startswith(ROUTE) or preset not in PRESETS:
            self.send_json(404, {"error": "unknown experiment or preset"})
            return
        lengths = self.headers.get_all("Content-Length", [])
        if "Transfer-Encoding" in self.headers or lengths not in ([], ["0"]):
            self.send_json(400, {"error": "this operation accepts no request body"})
            return
        if not self.server.running.acquire(blocking=False):
            self.send_json(429, {"error": "runner busy"}, [("Retry-After", "1")])
            return
        try:
            payload = execute(preset, RUN_TIMEOUT_S)
        except subprocess.TimeoutExpired:
            self.send_json(504, {"error": "runner exceeded execution limit"})
            return
        except subprocess.CalledProcessError as error:
            print(f"Newton exited with code {error.returncode}", file=sys.stderr)
            self.send_json(503, {"error": "runner failed"})
            return
        finally:
            self.server.running.release()
        self.send_json(200, payload)

    def log_request(self, code="-", size="-"):
        # BaseHTTPRequestHandler includes the raw path in its default request log.
        self.log_message("%s %s", self.command, code)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--host", default=os.environ.get("WH_NEWTON_HOST", "127.0.0.1"))
    parser.add_argument("--port", type=int, default=os.environ.get("PORT", "8080"))
    args = parser.parse_args()
    token = os.environ.get("WH_NEWTON_API_TOKEN", "")
    if len(token) < 32 or not token.isascii() or not token.isprintable():
        parser.error("WH_NEWTON_API_TOKEN must contain at least 32 printable ASCII characters")
    try:
        execute("medium", WARMUP_TIMEOUT_S)
    except (subprocess.TimeoutExpired, subprocess.CalledProcessError) as error:
        raise SystemExit(f"Newton failed its startup simulation: {error}") from error
    with InternalServer((args.host, args.port), token) as server:
        print(f"Newton ready on port {server.server_port}", flush=True)
        server.serve_forever()


if __name__ == "__main__":
    main()
