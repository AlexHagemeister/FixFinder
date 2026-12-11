// Serves one video file with range support, plus a page that shows the current time.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const port = Number(process.argv[2] || 4190);
const dir = process.argv[3];

const page = (name) => `<!doctype html><meta charset="utf-8"><title>FixFinder video: ${name}</title>
<style>
  body{margin:0;background:#0f1012;color:#e8eaed;font:16px -apple-system,system-ui,sans-serif;display:flex;flex-direction:column;align-items:center;gap:12px;padding:16px}
  video{width:min(100%,1280px);background:#000;border-radius:8px}
  #t{font:700 40px ui-monospace,Menlo,monospace}
  small{color:#9aa0a6}
</style>
<video id="v" src="/file/${encodeURIComponent(name)}" controls playsinline></video>
<div id="t">0:00.0</div>
<small>${name} · space plays and pauses · left and right arrows step 1 second · , and . step one frame</small>
<script>
  const v=document.getElementById("v"),t=document.getElementById("t");
  const show=()=>{const s=v.currentTime;t.textContent=Math.floor(s/60)+":"+(s%60).toFixed(1).padStart(4,"0");requestAnimationFrame(show)};show();
  addEventListener("keydown",e=>{
    if(e.target!==document.body&&e.target!==v)return;
    // With the video focused, its own controls already handle space; handling it here too would play then pause at once.
    if(e.key===" "&&e.target===document.body){e.preventDefault();v.paused?v.play():v.pause()}
    if(e.key==="ArrowLeft"){e.preventDefault();v.currentTime-=1}
    if(e.key==="ArrowRight"){e.preventDefault();v.currentTime+=1}
    if(e.key===","){v.pause();v.currentTime-=1/30}
    if(e.key==="."){v.pause();v.currentTime+=1/30}
  });
</script>`;

http
  .createServer((req, res) => {
    const url = new URL(req.url, "http://x");
    if (url.pathname.startsWith("/file/")) {
      const name = path.basename(decodeURIComponent(url.pathname.slice(6)));
      const file = path.join(dir, name);
      if (!fs.existsSync(file)) return res.writeHead(404).end("not found");
      const size = fs.statSync(file).size;
      const m = /bytes=(\d*)-(\d*)/.exec(req.headers.range || "");
      const start = m && m[1] ? Number(m[1]) : 0;
      const end = m && m[2] ? Number(m[2]) : size - 1;
      res.writeHead(m ? 206 : 200, {
        "Content-Type": "video/mp4",
        "Accept-Ranges": "bytes",
        "Content-Length": end - start + 1,
        ...(m ? { "Content-Range": `bytes ${start}-${end}/${size}` } : {}),
        "Cache-Control": "no-store",
      });
      return fs.createReadStream(file, { start, end }).pipe(res);
    }
    const name = url.searchParams.get("v") || "rough-cut-v2.mp4";
    res.writeHead(200, { "Content-Type": "text/html" }).end(page(path.basename(name)));
  })
  .listen(port, () => console.log(`watching ${dir} on http://localhost:${port}`));
