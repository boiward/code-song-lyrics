"""Bundle the public site into a single HTML file using only stdlib."""
from base64 import b64encode
from pathlib import Path
import sys

root = Path(__file__).resolve().parents[1]
output = Path(sys.argv[1])
if output.resolve().is_relative_to(root):
    raise SystemExit("Elige un archivo fuera del repositorio.")


def read(name):
    return (root / name).read_text(encoding="utf-8")


def inline(name, mime):
    data = b64encode((root / name).read_bytes()).decode("ascii")
    return f"data:{mime};base64,{data}"


html = read("index.html")
for name in ["style.css", "discover.css", "themes.css", "director.css"]:
    html = html.replace(f'<link rel="stylesheet" href="{name}">', f"<style>{read(name)}</style>")
for name in ["scenes.js", "pulse.js", "themes.js", "tracks.js", "app.js", "lyrics.js", "mp4.js", "transcription.js", "alignment.js", "library.js", "director.js", "video.js", "discover.js"]:
    html = html.replace(f'<script defer src="{name}"></script>', "")
    html = html.replace("</body>", f"<script>{read(name)}</script>\n</body>")
module = "vendor/mediabunny/mediabunny.min.mjs"
html = html.replace("./"+module, inline(module, "text/javascript"))
html += "\n<!-- " + read("vendor/mediabunny/NOTICE.txt") + "\n" + read("vendor/mediabunny/LICENSE") + " -->"
for name in ["night.png", "covers.png", "skyline.png"]:
    html = html.replace(name, inline(name, "image/png"))
html = html.replace("favicon.svg", inline("favicon.svg", "image/svg+xml"))
for name in ["music/medianoche.mp3", "music/orbita.mp3"]:
    html = html.replace(name, inline(name, "audio/mpeg"))
for asset in (root / "art").glob("*.svg"):
    name = "art/" + asset.name
    html = html.replace(name, inline(name, "image/svg+xml"))
for font in (root / "fonts").glob("*.woff2"):
    name = "fonts/" + font.name
    html = html.replace(name, inline(name, "font/woff2"))
    license_text = font.with_suffix(".txt").read_text(encoding="utf-8")
    html += "\n<!-- " + license_text + " -->"
output.write_text(html, encoding="utf-8")
