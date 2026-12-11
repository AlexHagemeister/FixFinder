"""Serve the stage for rehearsal and the talk. Nothing is cached, so a reload always shows the latest files."""
import http.server, os, re, sys

class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    # Answer byte-range requests, which a browser needs before it will jump to a point in a video (Part 5's clips).
    def send_head(self):
        m = re.fullmatch(r"bytes=(\d*)-(\d*)", self.headers.get("Range", ""))
        path = self.translate_path(self.path)
        if not m or not (m.group(1) or m.group(2)) or not os.path.isfile(path):
            return super().send_head()
        size = os.path.getsize(path)
        start = int(m.group(1)) if m.group(1) else max(0, size - int(m.group(2)))
        end = min(int(m.group(2)), size - 1) if m.group(1) and m.group(2) else size - 1
        if start > end:
            self.send_error(416)
            return None
        f = open(path, "rb")
        f.seek(start)
        self.send_response(206)
        self.send_header("Content-Type", self.guess_type(path))
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
        self.send_header("Content-Length", str(end - start + 1))
        self.end_headers()
        self.range_left = end - start + 1
        return f

    def copyfile(self, source, out):
        left = getattr(self, "range_left", None)
        if left is None:
            return super().copyfile(source, out)
        self.range_left = None
        while left > 0:
            chunk = source.read(min(65536, left))
            if not chunk:
                break
            out.write(chunk)
            left -= len(chunk)

os.chdir(os.path.dirname(os.path.abspath(__file__)))
# A browser opens many connections at once; the default waiting line of 5 made some script files fail to load.
class Server(http.server.ThreadingHTTPServer):
    request_queue_size = 128
    daemon_threads = True

Server(("127.0.0.1", int(sys.argv[1]) if len(sys.argv) > 1 else 4180), Handler).serve_forever()
