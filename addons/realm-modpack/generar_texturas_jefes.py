"""Regenera las texturas originales de los jefes y sus coordenadas UV. Requiere Pillow."""

import json
import re
from pathlib import Path
from random import Random

from PIL import Image, ImageDraw

RP = Path(__file__).resolve().parent / "RP"
PALETTES = {
    "dragon_errante": ("#122b3e", "#346580", "#80cadd", "#c9fafd", "#98deef"),
    "dragon_ceniza": ("#331b20", "#84483e", "#d6764c", "#ffdc8a", "#df9460"),
    "dragon_ancestral": ("#251939", "#644881", "#a974b7", "#ffd27c", "#d6ad70"),
    "frostbite_alfa": ("#243a50", "#506f87", "#9dc5d8", "#baf9ff", "#c1d8d8"),
    "wither_ceniza": ("#211d25", "#524049", "#a46a57", "#ffc478", "#ab9b86"),
    "warden_abismo": ("#10272a", "#2a4242", "#49756b", "#88ffee", "#b0b797"),
}
MODELS = {
    "dragon_errante": ("dragon_errante", "dragon_ceniza", "dragon_ancestral"),
    "frostbite_alfa": ("frostbite_alfa",),
    "wither_ceniza": ("wither_ceniza",),
    "warden_abismo": ("warden_abismo",),
}


def rgb(hex_color):
    return tuple(int(hex_color[i:i+2], 16) for i in (1, 3, 5))


def mix(a, b, ratio):
    return tuple(round(x + (y - x) * ratio) for x, y in zip(a, b))


def allocate(model, size):
    x, y, row = 1, 1, 0
    for bone in model["bones"]:
        for index, cube in enumerate(bone.get("cubes", [])):
            w, h, d = cube["size"]
            span, rise = 2 * (w + d), d + h
            if x + span >= size:
                x, y, row = 1, y + row + 2, 0
            if y + rise >= size:
                raise ValueError(f"El atlas no tiene espacio para {bone['name']}.")
            cube["uv"] = [x, y]
            yield bone["name"], index, cube
            x += span + 2
            row = max(row, rise)


def faces(cube):
    u, v = cube["uv"]
    w, h, d = cube["size"]
    return {
        "west": (u, v+d, d, h),
        "north": (u+d, v+d, w, h),
        "east": (u+d+w, v+d, d, h),
        "south": (u+2*d+w, v+d, w, h),
        "up": (u+d, v, w, d),
        "down": (u+d+w, v, w, d),
    }


def paint_face(atlas, rect, face, bone, index, theme, palette, rng):
    u, v, w, h = rect
    dark, base, light, accent, trim = map(rgb, palette)
    tile = Image.new("RGB", (w, h))
    draw = ImageDraw.Draw(tile)
    is_dragon = theme.startswith("dragon")
    wing = bone.startswith("wing")
    horns = (is_dragon and bone == "head" and index >= 2) or (
        theme == "warden_abismo" and bone == "head" and index > 0)
    armor = theme in ("frostbite_alfa", "warden_abismo") and not horns
    for y in range(h):
        for x in range(w):
            ratio = 0.36 + rng.random() * 0.25
            if wing:
                ratio = 0.2 + 0.55 * min(1, (y + 2) / max(1, h))
            if face == "up":
                ratio += 0.14
            if face == "down":
                ratio -= 0.15
            color = mix(dark, base, max(0, min(1, ratio)))
            if (x + (y // 2) * 2) % 4 == 1 and y % 2 == 0:
                color = mix(color, light, 0.36)
            if x == 0 or y == h - 1:
                color = mix(color, dark, 0.35)
            if horns:
                color = mix(base, trim, max(0.15, 0.9 - y / max(1, h)))
            draw.point((x, y), fill=color)

    if wing:
        if face in ("up", "down") and h > 6:
            # Venas acentuadas sobre membrana oscura.
            joint = (0 if bone == "wing_left" else w-1, h//3)
            for fraction in (0.18, 0.42, 0.68, 0.92):
                tip = (round((w-1)*fraction), h-2)
                draw.line((joint, tip), fill=mix(base, light, 0.6), width=1)
            draw.line((0, h-1, w-1, h-1), fill=dark, width=2)
    elif face == "north" and bone.startswith("head") and index == 0:
        ey = max(2, h//3)
        for left in (max(0, w//5 - 1), min(w-3, (w*3)//5)):
            draw.rectangle((left, ey-1, min(w-1, left+2), ey+1), fill=dark)
            draw.line((left, ey, min(w-1, left+1), ey), fill=accent)
        if theme.startswith("wither"):
            draw.line((w//3, h-3, max(w//3, 2*w//3), h-3), fill=accent)
        elif theme == "warden_abismo":
            draw.rectangle((w//3, h-4, 2*w//3, h-2), fill=mix(base, accent, 0.35), outline=dark)
        elif theme == "frostbite_alfa":
            draw.line((0, h-2, w-1, h-2), fill=trim)
    elif face == "north" and is_dragon and bone == "head" and index == 1:
        draw.line((1, h-2, w-2, h-2), fill=dark)
        for x in range(1, w-1, 2):
            draw.point((x, h-2), fill=trim)
    elif face == "north" and armor and bone == "body":
        for x in range(1, w-1, 3):
            draw.line((x, 2, min(w-2, x+2), h-3), fill=mix(base, light, 0.45))
        cx, cy = w//2, h//2
        draw.polygon(((cx, cy-3), (cx+2, cy), (cx, cy+3), (cx-2, cy)), fill=accent)
    elif face == "north" and armor and ("arm" in bone or "leg" in bone):
        draw.line((1, 1, w-2, 1), fill=trim)
        draw.line((1, h-3, w-2, h-3), fill=light)
    elif theme == "wither_ceniza" and bone == "body" and index >= 2:
        draw.line((1, h//2, w-2, h//2), fill=trim)
    elif is_dragon and bone in ("body", "tail", "neck") and face in ("up", "north"):
        for y in range(2, h, 5):
            draw.line((w//3, y, 2*w//3, y), fill=mix(base, light, 0.58))
    atlas.paste(tile, (u, v))


def main():
    for key, textures in MODELS.items():
        model_path = RP / "models/entity" / f"{key}.geo.json"
        source = model_path.read_text(encoding="utf-8")
        data = json.loads(source)
        model = data["minecraft:geometry"][0]
        size = 256 if key.startswith("dragon") else 128
        placements = list(allocate(model, size))
        uv = iter(cube["uv"] for _, _, cube in placements)
        source = re.sub(r'("texture_(?:width|height)"\s*:\s*)\d+', lambda match: f"{match[1]}{size}", source)
        source = re.sub(r'("uv"\s*:\s*)\[\s*\d+\s*,\s*\d+\s*\]', lambda match: match[1] + str(next(uv)), source)
        model_path.write_text(source, encoding="utf-8")
        for name in textures:
            atlas = Image.new("RGBA", (size, size))
            rng = Random(name)
            for bone, index, cube in placements:
                for face, rect in faces(cube).items():
                    paint_face(atlas, rect, face, bone, index, name, PALETTES[name], rng)
            atlas.save(RP / "textures/entity" / f"{name}.png")


if __name__ == "__main__":
    main()
