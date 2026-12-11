"""Bring the real app's parts onto the stage.

Reads the app's built stylesheet and the rendered /parts page, and writes:
  app.css       the app's styles, every rule kept inside .app so they can't touch the stage's own
  app-parts.js  each Part's rendered HTML, by its name on /parts (AppParts["Feed card"])

Run from the repo root, with the app's dev server up:
  bunx vite build --outDir <tmp>/appdist --emptyOutDir
  "<Chrome>" --headless=new --virtual-time-budget=6000 --dump-dom http://localhost:5173/parts > <tmp>/parts.html
  python3 deck/tools/harvest.py <tmp>/appdist <tmp>/parts.html
"""
import glob, json, os, re, shutil, sys

dist, parts_html = sys.argv[1], sys.argv[2]
here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
css = open(glob.glob(os.path.join(dist, "assets", "index-*.css"))[0]).read()

def blocks(text):
    """Split CSS into (prelude, body) at the top level of `text`."""
    out, i, n = [], 0, len(text)
    while i < n:
        j = text.find("{", i)
        if j < 0: break
        depth, k = 1, j + 1
        while depth:
            if text[k] == "{": depth += 1
            elif text[k] == "}": depth -= 1
            k += 1
        out.append((text[i:j].strip(), text[j + 1:k - 1]))
        i = k
    return out

def split_selectors(sel):
    out, depth, cur = [], 0, ""
    for ch in sel:
        if ch in "([": depth += 1
        elif ch in ")]": depth -= 1
        if ch == "," and depth == 0: out.append(cur); cur = ""
        else: cur += ch
    out.append(cur)
    return [s.strip() for s in out if s.strip()]

ROOTS = re.compile(r"^(:root|html|body|#root)(?![\w-])")
def scope(sel):
    if ROOTS.match(sel): return ROOTS.sub(".app", sel, 1)
    return ".app " + sel

def emit(text):
    out = []
    for prelude, body in blocks(text):
        if prelude.startswith("@font-face"):
            def font(m):
                name = os.path.basename(m.group(1))
                if name.endswith(".woff2") and "latin" in name:
                    shutil.copy(os.path.join(dist, "assets", name), os.path.join(here, "fonts", "app", name))
                return "url(fonts/app/%s)" % name
            if "latin-ext" in body or "latin" not in body: continue
            out.append("@font-face{%s}" % re.sub(r"url\(/assets/([^)]+)\)", font, body))
        elif prelude.startswith("@keyframes"):
            out.append("%s{%s}" % (prelude, body))
        elif prelude.startswith("@media"):
            out.append("%s{%s}" % (prelude, emit(body)))
        else:
            sels = [s for s in split_selectors(prelude) if "leaflet" not in s]
            if sels: out.append("%s{%s}" % (",".join(scope(s) for s in sels), body))
    return "\n".join(out)

open(os.path.join(here, "app.css"), "w").write(
    "/* Made by tools/harvest.py from the app's own stylesheet. Don't edit; run it again. */\n" + emit(css) +
    "\n.app .ui-screen{min-height:0;background:none}\n.app{height:auto}\n")

html = open(parts_html).read()
parts = {}
for m in re.finditer(r'<section class="ui-part" aria-label="([^"]+)">', html):
    start, depth, i = m.end(), 1, m.end()
    for t in re.finditer(r"<(/?)section\b", html[start:]):
        depth += -1 if t.group(1) else 1
        if depth == 0: i = start + t.start(); break
    body = html[start:i]
    body = re.sub(r'src="/src/ui/parts/', 'src="img/', body)
    parts[m.group(1).replace("&amp;", "&")] = body
open(os.path.join(here, "app-parts.js"), "w").write(
    "// Made by tools/harvest.py from the app's /parts page. Don't edit; run it again.\nconst AppParts = " + json.dumps(parts, indent=0) + ";\n")
print(len(parts), "parts;", sum(len(v) for v in parts.values()), "chars")
