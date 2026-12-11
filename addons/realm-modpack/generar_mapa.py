"""Genera el atlas pixelado que usa el mapa del Diario (requiere Pillow)."""

from pathlib import Path
from random import Random

from PIL import Image, ImageDraw, ImageFont

SIZE = 16
TERRAIN = [
    ("#172127", "#25323b"), ("#719944", "#afd15d"), ("#3d612e", "#83a94a"),
    ("#192d78", "#3567bd"), ("#c4a363", "#ead591"), ("#69706c", "#adb4a7"),
    ("#815837", "#b08658"), ("#abbec7", "#f2f2e2"), ("#577d9f", "#a1d7d5"),
    ("#b04124", "#ed9b34"), ("#3c414c", "#707783"), ("#6b383c", "#a95a4a"),
]
INK = "#24251b"
GOLD = "#f1df9d"
OLIVE = "#454c28"
MARKERS = [
    ("$", "#a1e3a1"), ("?", "#a6d6fb"), ("!", "#ff7976"), ("*", "#f9d85e"),
    ("+", "#f3abaa"), ("<>", "#db9df4"), ("F", "#ffa36b"), ("@", "#ffe0ae"),
    ("x", "#fc7f72"), ("o", "#eee0ac"), ("?", "#dedec5"),
]
LETTERS = {
    "N": ("10001","11001","10101","10011","10001"),
    "S": ("01111","10000","01110","00001","11110"),
    "W": ("10001","10001","10101","10101","01010"),
    "E": ("11111","10000","11110","10000","11111"),
    "?": ("00100","01110","11111","01110","00100"),
}


def pixel_letter(draw, char, fill, x=3, y=3):
    for row, line in enumerate(LETTERS[char]):
        for col, bit in enumerate(line):
            if bit == "1":
                px, py = x + col * 2, y + row * 2
                draw.rectangle((px, py, px + 1, py + 1), fill=fill)


def terrain(index):
    rng = Random(410 + index)
    dark, light = TERRAIN[index]
    tile = Image.new("RGBA", (SIZE, SIZE), dark)
    draw = ImageDraw.Draw(tile)
    for y in range(0, SIZE, 2):
        for x in range(0, SIZE, 2):
            shade = rng.choice((0.12, 0.27, 0.42, 0.56, 0.74))
            if index == 0:
                shade *= 0.4
            rgb = tuple(round(int(dark[j:j+2], 16) * (1-shade) + int(light[j:j+2], 16) * shade)
                        for j in (1, 3, 5))
            draw.rectangle((x, y, x + 1, y + 1), fill=rgb)
    if index == 2:
        draw.rectangle((3, 4, 11, 11), fill="#36542b")
        draw.rectangle((5, 2, 9, 12), fill="#527635")
        draw.rectangle((5, 4, 8, 7), fill="#73924a")
    if index in (3, 8):
        draw.line((2, 5, 7, 5), fill=light)
        draw.line((9, 12, 13, 12), fill=light)
    return tile


def marker(tile, index):
    draw = ImageDraw.Draw(tile)
    if index <= 8:
        directions = ((0, 1), (-1, 1), (-1, 0), (-1, -1), (0, -1), (1, -1), (1, 0), (1, 1))
        dx, dy = directions[index - 1]
        tip = (8 + dx * 6, 8 + dy * 6)
        base = (8 - dx * 3, 8 - dy * 3)
        draw.polygon((tip, (base[0] - dy * 4, base[1] + dx * 4),
                      (8, 8), (base[0] + dy * 4, base[1] - dx * 4)),
                     fill="#fff2bd", outline=INK, width=2)
        return
    label, fill = MARKERS[index - 9]
    draw.rectangle((1, 1, 14, 14), fill=INK, outline=fill)
    font = ImageFont.load_default()
    if label == "?":
        pixel_letter(draw, label, fill)
    elif label == "F":
        draw.line((5, 5, 5, 12), fill=GOLD, width=2)
        draw.polygon(((6, 4), (12, 6), (6, 8)), fill=fill)
    else:
        if label == "<>":
            label = "W"
        bounds = draw.textbbox((0, 0), label, font=font)
        x = (16 - bounds[2] + bounds[0]) // 2 - bounds[0]
        y = (16 - bounds[3] + bounds[1]) // 2 - bounds[1]
        draw.text((x, y), label, fill=fill, font=font)


def frame(index):
    tile = Image.new("RGBA", (SIZE, SIZE), OLIVE)
    draw = ImageDraw.Draw(tile)
    if index in (0, 1, 2, 3):
        draw.rectangle((0, 0, 15, 15), fill="#8f854b", outline=INK)
        draw.rectangle((2, 2, 13, 13), outline=GOLD, width=2)
        pixel_letter(draw, "?", "#d5ba6f")
    elif index in (4, 5, 6, 7):
        if index in (4, 5):
            draw.line((0, 2, 15, 2), fill=GOLD, width=2)
            draw.line((0, 13, 15, 13), fill=INK, width=2)
        else:
            draw.line((2, 0, 2, 15), fill=GOLD, width=2)
            draw.line((13, 0, 13, 15), fill=INK, width=2)
    else:
        draw.rectangle((1, 1, 14, 14), fill=INK, outline=GOLD)
        pixel_letter(draw, "NSWE"[index - 8], "#fe8267" if index == 8 else GOLD)
    return tile


def main():
    atlas = Image.new("RGBA", (256, 256))
    for terrain_index in range(len(TERRAIN)):
        for marker_index in range(20):
            tile = terrain(terrain_index)
            if marker_index:
                marker(tile, marker_index)
            index = terrain_index * 20 + marker_index
            atlas.paste(tile, (index % 16 * SIZE, index // 16 * SIZE))
    for offset in range(12):
        index = 240 + offset
        atlas.paste(frame(offset), (index % 16 * SIZE, index // 16 * SIZE))
    out = Path(__file__).resolve().parent / "RP/font/glyph_E7.png"
    out.parent.mkdir(parents=True, exist_ok=True)
    atlas.save(out)


if __name__ == "__main__":
    main()
