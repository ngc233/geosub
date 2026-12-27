"""Run from ai-price-site with Python 3.12 and fonttools==4.69.1. Offline."""
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

fonts = Path("assets/fonts")
for family in ("Arabic", "KR", "SC"):
    for weight, style in ((400, "Regular"), (700, "Bold")):
        font = TTFont(fonts / f"NotoSans{family}-VF.ttf", recalcTimestamp=False)
        axes = {a.axisTag: weight if a.axisTag == "wght" else a.defaultValue
                for a in font["fvar"].axes}
        instantiateVariableFont(font, axes, inplace=True, updateFontNames=True)
        assert font["OS/2"].usWeightClass == weight and "fvar" not in font
        name = f"GeoSubReport{family}"
        ps = f"{name}-{style}"
        for entry in font["name"].names:
            replacement = {1: name, 2: style, 3: ps, 4: f"{name} {style}", 6: ps,
                           16: name, 17: style}.get(entry.nameID)
            if replacement:
                entry.string = replacement.encode(entry.getEncoding())
        font.save(fonts / f"{ps}.ttf")
        print(ps, flush=True)
