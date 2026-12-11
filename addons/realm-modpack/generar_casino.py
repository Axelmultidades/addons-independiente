"""Genera los recursos pixelados de los rodillos del casino. Requiere Pillow."""

import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent
NAMES = ("totem", "dorada", "corazon", "tarta", "estofado", "manzana", "papa", "pan")
MASK = [
    ("..ggg..", "..go g..", "..ggg..", "ggggggg", "g.ggg.g", "..ggg..", "..g.g.."),
    ("...l...", "..lg...", ".gg.gg.", "ggggggg", "ggggggg", ".ggggg.", "..ggg.."),
    (".......", ".rr.rr.", "rrrrrrr", "rrrrrrr", ".rrrrr.", "..rrr..", "...r..."),
    (".......", "..r.r..", ".wwwww.", "wwwwwww", "wcwcwcw", "ccccccc", "ccccccc"),
    ("..s.s..", ".s.....", "ooooooo", "oggoggo", ".ccccc.", ".ccccc.", "..ccc.."),
    ("...l...", "..lg...", ".rr.rr.", "rrrrrrr", "rrrrrrr", ".rrrrr.", "..rrr.."),
    (".......", "..ccc..", ".cgggc.", "cgggggc", "cgogggc", ".cgggc.", "..ccc.."),
    (".......", "..cc...", ".cggc..", "cggggc.", "cgcgggc", ".cgcggc", "..cccc."),
]
COLORS = {"g": "#efbe52", "o": "#59743c", "l": "#85a552", "r": "#d54f50",
          "w": "#fff1d7", "c": "#9d5730", "s": "#dadbae"}


def icon(index):
    image = Image.new("RGBA", (16, 16))
    draw = ImageDraw.Draw(image)
    for y, line in enumerate(MASK[index]):
        for x, char in enumerate(line.replace(" ", "")):
            if char not in COLORS:
                continue
            color = COLORS[char]
            if char == "r" and index == 2:
                color = "#fb667d" if y < 4 else "#b42653"
            draw.rectangle((1 + 2*x, 1 + 2*y, 2 + 2*x, 2 + 2*y), fill=color)
            if x == 2 and y == 3:
                draw.point((1 + 2*x, 1 + 2*y), fill="#fff0ae")
    return image


def frame(index):
    image = Image.new("RGBA", (32, 32), "#201d22")
    draw = ImageDraw.Draw(image)
    draw.rectangle((1, 1, 30, 30), outline="#864c2d", width=2)
    draw.rectangle((3, 3, 28, 28), outline="#e3b65d")
    draw.rectangle((5, 5, 26, 26), fill="#f2daa2")
    draw.line((5, 10, 26, 10), fill="#d9b97e")
    draw.line((5, 22, 26, 22), fill="#d9b97e")
    draw.rectangle((7, 1, 24, 2), fill="#ffdb76")
    draw.rectangle((12, 29, 19, 30), fill="#a6324b")
    if index is not None:
        tile = icon(index)
        image.paste(tile, (8, 8), tile)
    return image


def write_json(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def main():
    textures = ROOT / "RP/textures"
    target = textures / "blocks/casino"
    target.mkdir(parents=True, exist_ok=True)
    atlas = {}
    permutations = []
    for index, name in enumerate(NAMES):
        key = f"rmp_rodillo_{name}"
        frame(index).save(target / f"{name}.png")
        atlas[key] = {"textures": f"textures/blocks/casino/{name}"}
        permutations.append({
            "condition": f"query.block_state('realm_modpack:symbol') == {index}",
            "components": {"minecraft:material_instances": {
                "*": {"texture": key, "render_method": "opaque"}
            }},
        })
    panel = Image.new("RGBA", (32, 32), "#19171c")
    draw = ImageDraw.Draw(panel)
    draw.rectangle((1, 1, 30, 30), outline="#ad8242", width=2)
    draw.rectangle((6, 5, 25, 19), fill="#711827", outline="#ed9e61", width=2)
    draw.rectangle((9, 7, 22, 14), fill="#e44353")
    draw.line((10, 8, 20, 8), fill="#ffa5a1", width=2)
    draw.text((16, 24), "GIRAR", fill="#ffd96e", font=ImageFont.load_default(size=8), anchor="mm")
    panel.save(target / "control.png")
    atlas["rmp_casino_control"] = {"textures": "textures/blocks/casino/control"}
    write_json(textures / "terrain_texture.json", {
        "resource_pack_name": "realm_modpack", "texture_name": "atlas.terrain",
        "padding": 8, "num_mip_levels": 4, "texture_data": atlas,
    })
    icon(2).save(textures / "items/corazon_gremio.png")
    items = textures / "item_texture.json"
    item_atlas = json.loads(items.read_text(encoding="utf-8"))
    item_atlas["texture_data"]["rmp_corazon_gremio"] = {"textures": "textures/items/corazon_gremio"}
    write_json(items, item_atlas)
    write_json(ROOT / "BP/blocks/casino_rodillo.json", {
        "format_version": "1.21.90",
        "minecraft:block": {
            "description": {
                "identifier": "realm_modpack:casino_rodillo",
                "states": {"realm_modpack:reel": [0, 1, 2], "realm_modpack:symbol": list(range(len(NAMES)))},
            },
            "components": {
                "minecraft:geometry": "minecraft:geometry.full_block",
                "minecraft:material_instances": {"*": {"texture": "rmp_rodillo_tarta", "render_method": "opaque"}},
                "minecraft:destructible_by_mining": False,
                "minecraft:destructible_by_explosion": False,
                "minecraft:light_emission": 4,
                "realm_modpack:jugar_casino": {},
            },
            "permutations": permutations,
        },
    })
    write_json(ROOT / "BP/blocks/casino_control.json", {
        "format_version": "1.21.90",
        "minecraft:block": {
            "description": {"identifier": "realm_modpack:casino_control"},
            "components": {
                "minecraft:geometry": "minecraft:geometry.full_block",
                "minecraft:material_instances": {"*": {"texture": "rmp_casino_control", "render_method": "opaque"}},
                "minecraft:destructible_by_mining": False,
                "minecraft:destructible_by_explosion": False,
                "minecraft:light_emission": 5,
                "realm_modpack:jugar_casino": {},
            },
        },
    })


if __name__ == "__main__":
    main()
