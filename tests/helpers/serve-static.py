import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


class StaticAppHandler(SimpleHTTPRequestHandler):
    def send_head(self):
        # Emulate the built Netlify fallback for HTML navigation. Static assets
        # still use their normal file responses and missing assets stay 404s.
        if (
            self.server.spa_fallback
            and "text/html" in self.headers.get("Accept", "")
            and not Path(self.translate_path(self.path)).exists()
        ):
            self.path = "/index.html"
        return super().send_head()


class StaticAppServer(ThreadingHTTPServer):
    request_queue_size = 128


parser = argparse.ArgumentParser()
parser.add_argument("port", type=int)
parser.add_argument("--bind", default="127.0.0.1")
parser.add_argument("--directory", required=True)
args = parser.parse_args()
handler = partial(StaticAppHandler, directory=args.directory)
with StaticAppServer((args.bind, args.port), handler) as server:
    rules = Path(args.directory, "_redirects")
    server.spa_fallback = rules.is_file() and "/* /index.html 200" in rules.read_text().splitlines()
    server.serve_forever()
