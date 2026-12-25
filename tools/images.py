"""Reprend l'image de chaque jeu et refait og.jpg, l'image de la page commune. Usage : python tools/images.py
Les autres jeux sont cherchés à côté de ce dossier (pifometre, pile-pareil, mots-louches). La case « On joue à quoi ? » est gardée telle quelle."""
from pathlib import Path
from PIL import Image
R = Path(__file__).resolve().parent.parent
for nom, src in {"medium": R / "medium/og.jpg", **{n: R.parent / n / "og.jpg" for n in ("pifometre", "pile-pareil", "mots-louches")}}.items():
    if src.exists(): (R / f"img/{nom}.jpg").write_bytes(src.read_bytes())
og = Image.open(R / "og.jpg").convert("RGB")
for nom, x, y, w in [("medium", 0, 0, 800), ("pifometre", 800, 0, 400), ("pile-pareil", 800, 210, 400), ("mots-louches", 400, 420, 400), ("le-siecle-noir", 800, 420, 400)]:
    og.paste(Image.open(R / f"img/{nom}.jpg").convert("RGB").resize((w, w * 630 // 1200), Image.LANCZOS), (x, y))
og.save(R / "og.jpg", quality=90)
