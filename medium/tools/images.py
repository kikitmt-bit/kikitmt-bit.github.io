"""Fabrique l'icône (icons/) et l'aperçu des liens partagés (og.jpg) à partir des têtes du jeu.
Usage : python tools/images.py"""
import functools, http.server, io, threading
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent

class H(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript"}
    def log_message(self, *a): pass

RINGS = "background:repeating-radial-gradient(circle at %s,#F25C3B 0 %dpx,#FF7F5C %dpx %dpx,#F25C3B %dpx)"
FONTS = "@font-face{font-family:Righteous;src:url(css/fonts/righteous.woff2)}@font-face{font-family:Lexend;font-weight:100 900;src:url(css/fonts/lexend.woff2)}"
ICON = f"<style>body{{margin:0;width:512px;height:512px;overflow:hidden;position:relative;{RINGS % ('46% 46%', 60, 61, 120, 121)}}}svg{{position:absolute;left:44px;top:46px;width:440px;height:auto}}</style>HEAD"
OG = f"""<style>{FONTS} body{{margin:0;width:1200px;height:630px;overflow:hidden;color:#3A0E26;position:relative;{RINGS % ('918px 270px', 66, 67, 132, 133)}}}
svg{{position:absolute;right:20px;top:26px;width:560px;height:auto}} h1{{position:absolute;left:60px;top:86px;margin:0;font:400 150px/1 Righteous;text-transform:uppercase}} p{{position:absolute;left:66px;top:270px;margin:0;font:800 58px/1.12 Lexend;width:560px}} b{{position:absolute;left:60px;bottom:62px;font:700 32px Lexend;background:#3A0E26;color:#FFE9DC;border-radius:18px;padding:16px 26px}}</style>
<h1>Médium</h1><p>Que pense Maxime&nbsp;?</p><b>Lis dans la tête des autres</b>HEAD"""

srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(H, directory=str(ROOT)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome"); pg = b.new_page()
    pg.goto(f"http://127.0.0.1:{srv.server_port}/index.html?local=atelier"); pg.wait_for_timeout(500)
    draw = lambda i, c: pg.evaluate("async ([i, c]) => (await import('./js/heads.js')).head(i, c ? { center: '<text x=\"172\" y=\"232\" text-anchor=\"middle\" style=\"font:400 120px Righteous;fill:#3A0E26\">?</text>' } : {})", [i, c])
    def shoot(h, w, ht):
        pg.set_viewport_size({"width": w, "height": ht})
        pg.evaluate("h => { document.body.className = ''; document.body.innerHTML = h; document.querySelectorAll('link[href*=\"css/\"]').forEach((l) => l.remove()); }", h)
        pg.evaluate("Promise.all(['400 40px Righteous', '800 40px Lexend'].map((f) => document.fonts.load(f)))"); pg.wait_for_timeout(400)
        return Image.open(io.BytesIO(pg.screenshot())).convert("RGB")
    og, ic = draw(1, True), draw(1, False)
    shoot(OG.replace("HEAD", og), 1200, 630).save(ROOT / "og.jpg", quality=88)
    icon = shoot(ICON.replace("HEAD", ic), 512, 512)
    for s in (512, 192): icon.resize((s, s), Image.LANCZOS).save(ROOT / "icons" / f"icon-{s}.png", optimize=True)
    b.close()
