"""Genera en formato Bedrock dos variantes de la villa navideña."""

from pathlib import Path
from struct import pack

SIZE = (55, 32, 53)
GROUND = 5
ANCHOR = (27, 1, 26)
ANCHOR_NAME = "aldeas_navidenas:inicio"
OUTPUT = Path(__file__).resolve().parent / "BP/structures/aldeas_navidenas"
VARIANTS = {
    "villa_acebo": ("dark_oak_planks", "stripped_dark_oak_log", "red_wool", "green_wool"),
    "villa_abeto": ("spruce_planks", "stripped_spruce_log", "green_wool", "red_wool"),
    "villa_mercado": ("spruce_planks", "stripped_dark_oak_log", "red_wool", "yellow_wool"),
    "villa_ladera": ("dark_oak_planks", "stripped_spruce_log", "blue_wool", "white_wool"),
    "villa_campanas": ("dark_oak_planks", "stripped_dark_oak_log", "yellow_wool", "red_wool"),
}
STAIR_DIRECTIONS = {(1, 0): 0, (-1, 0): 1, (0, 1): 2, (0, -1): 3}


class Village:
    def __init__(self):
        self.blocks = {}
        self.beds = {}
        self.villagers = []

    def put(self, x, y, z, block, **states):
        self.blocks[x, y, z] = (block, tuple(sorted(states.items())))

    def greenery(self, x, y, z):
        self.put(x, y, z, "spruce_leaves", persistent_bit=True, update_bit=False)

    def light(self, x, z, ground=GROUND):
        for lift, block in enumerate(("stone_bricks", "spruce_fence", "spruce_fence", "shroomlight", "snow"), 1):
            self.put(x, ground + lift, z, block)

    def gift(self, x, z, color, ribbon, ground=GROUND):
        self.put(x, ground + 1, z, color)
        self.put(x, ground + 2, z, ribbon + "_carpet")


def decorate_interior(put, half, depth, inward, palette, workplace):
    wood, timber, trim, accent = palette
    trim_carpet = trim.replace("_wool", "_carpet")
    accent_carpet = accent.replace("_wool", "_carpet")
    dx, dz = inward
    beam_axis = "x" if dz else "z"
    front = {(0, 1): "north", (0, -1): "south", (1, 0): "west", (-1, 0): "east"}[inward]

    def leaves(u, y, v):
        put(u, y, v, "spruce_leaves", persistent_bit=True, update_bit=False)

    # Masonry hearth, a recessed campfire and a grate across its only opening.
    for u in range(-2, 3):
        for y in range(1, 5):
            put(u, y, depth - 1, "brick_block")
        put(u, 3, depth - 2, "stone_brick_slab", **{"minecraft:vertical_half": "top"})
    for u in (-1, 0, 1):
        put(u, 0, depth - 2, "stone_bricks")
        put(u, 0, depth - 3, "stone_bricks")
    for u in (-1, 1):
        for y in (1, 2):
            put(u, y, depth - 2, "brick_block")
        put(u, 1, depth - 3, "stone_bricks")
    put(0, 1, depth - 2, "campfire", extinguished=False, **{"minecraft:cardinal_direction": front})
    put(0, 1, depth - 3, "iron_bars")
    for u in (-2, 2):
        leaves(u, 4, depth - 2)
        put(u, 2, depth - 2, "red_wool")
    put(0, 4, depth - 2, "lantern", hanging=False)

    # Seating and floor textiles are set to the sides of the central aisle.
    for u in range(-1, 2):
        for v in range(4, 7):
            put(u, 1, v, "red_carpet" if (u + v) % 2 else "white_carpet")
            put(u, 6, v, trim_carpet if abs(u) < 1 else accent_carpet)
    for v in range(4, 7):
        put(half - 2, 1, v, "spruce_stairs", weirdo_direction=STAIR_DIRECTIONS[(dz, -dx)], upside_down_bit=False)
    put(half - 1, 1, 6, wood)
    put(half - 1, 2, 6, "lantern", hanging=False)

    # An indoor tree with a crown and wrapped gifts beside the hearth.
    tree_u, tree_v = 2 - half, depth - 2
    put(tree_u, 1, tree_v, "spruce_log", pillar_axis="y")
    leaves(tree_u, 2, tree_v)
    leaves(tree_u, 3, tree_v)
    for u, v, block in ((tree_u - 1, tree_v, trim), (tree_u + 1, tree_v, accent),
                        (tree_u, tree_v - 1, "shroomlight")):
        put(u, 2, v, block)
    put(tree_u, 4, tree_v, "yellow_wool")
    for u, v, color, ribbon in ((tree_u - 1, tree_v + 1, "red_wool", "yellow_carpet"),
                                 (tree_u + 1, tree_v - 1, "blue_wool", "white_carpet")):
        put(u, 1, v, color)
        put(u, 2, v, ribbon)

    # Built-in shelves, bedside lamps and greenery under exposed beams.
    for u in (-1, 0, 1):
        put(u, 6, depth - 2, "bookshelf")
    put(-1, 7, depth - 2, "lantern", hanging=False)
    leaves(1, 7, depth - 2)
    for floor in (1, 6):
        put(half - 1, floor, 3 if floor == 1 else depth - 2, wood)
        put(half - 1, floor + 1, 3 if floor == 1 else depth - 2, "lantern", hanging=False)
    for v in (2, depth - 3):
        for u in range(1 - half, half):
            put(u, 10, v, timber, pillar_axis=beam_axis)
        for u in (2 - half, half - 2):
            put(u, 9, v, "lantern", hanging=True)
    for u in (-2, -1, 0, 1, 2):
        if u == 0:
            put(u, 9, depth - 1, trim)
        else:
            leaves(u, 9, depth - 1)
    if half == 8:
        put(half - 3, 1, 4, "jukebox")
        for u in (-3, 0, 3):
            put(u, 3, 1, "lantern", hanging=True)
            put(u, 4, 1, timber, pillar_axis=beam_axis)
        for u in (-2, 2):
            for v in range(4, 7):
                put(u, 1, v, "spruce_stairs", weirdo_direction=STAIR_DIRECTIONS[
                    (dz, -dx) if u > 0 else (-dz, dx)], upside_down_bit=False)
    else:
        supplies = {
            "cartography_table": ("bookshelf", "bookshelf"),
            "fletching_table": ("crafting_table", "spruce_planks"),
            "loom": (accent, trim),
            "smithing_table": ("blast_furnace", "anvil"),
        }
        for v, block in zip((depth - 3, depth - 2), supplies.get(workplace, (wood, "barrel"))):
            put(half - 1, 1, v, block)
        put(half - 2, 2, depth - 2, "lantern", hanging=False)


def house(villa, x, z, inward, half, depth, palette, workplace, chimney, ground=GROUND):
    wood, timber, trim, accent = palette
    dx, dz = inward

    def xyz(u, y, v):
        return x + u * dz + v * dx, ground + y, z - u * dx + v * dz

    def put(u, y, v, block, **states):
        villa.put(*xyz(u, y, v), block, **states)

    for u in range(-half, half + 1):
        for v in range(depth + 1):
            put(u, 0, v, wood)
            wall = abs(u) == half or v in (0, depth)
            for y in range(1, 11):
                block = "air"
                if wall:
                    post = abs(u) == half or (v in (0, depth) and abs(u) in (1, half - 3))
                    block = timber if post or y in (1, 5, 10) else "white_terracotta"
                    front_window = v in (0, depth) and 2 <= abs(u) < half and not post
                    side_window = abs(u) == half and v in (2, 3, depth - 3, depth - 2)
                    if (front_window or side_window) and y in (3, 4, 7, 8, 9):
                        block = "glass"
                    if v == 0 and abs(u) <= 1 and y <= 3:
                        block = "air"
                elif y == 5 and not (u == -half + 2 and 2 <= v <= 6):
                    block = wood
                put(u, y, v, block)

    for u in range(-half - 1, half + 2):
        roof_y = 11 + half + 1 - abs(u)
        for v in range(-1, depth + 2):
            put(u, roof_y, v, wood)
            put(u, roof_y + 1, v, "snow")
        if abs(u) <= half:
            for v in (0, depth):
                for y in range(11, roof_y):
                    block = "glass" if abs(u) == 1 and 12 <= y <= 15 else timber
                    put(u, y, v, block)

    stair_direction = STAIR_DIRECTIONS[inward]
    for step in range(5):
        put(-half + 2, step + 1, step + 2, "spruce_stairs", weirdo_direction=stair_direction, upside_down_bit=False)
    for u in range(-half + 1, half):
        if abs(u) > 1:
            if u % 3:
                villa.greenery(*xyz(u, 5, -1))
            else:
                put(u, 5, -1, trim)
    for u in (-2, 2):
        put(u, 2, -1, "spruce_fence")
        put(u, 3, -1, "shroomlight")
        put(u, 4, -1, "snow")
    for u, y in ((-1, 12), (0, 11), (0, 13), (1, 12)):
        villa.greenery(*xyz(u, y, -1))
    put(0, 12, -1, trim)
    put(0, 11, -2, "shroomlight")
    for u, color, ribbon in ((1 - half, accent, "white"), (half - 1, trim, "yellow")):
        gift_x, _, gift_z = xyz(u, 0, -2)
        villa.gift(gift_x, gift_z, color, ribbon, ground)

    put(half - 2, 1, depth - 2, workplace)
    put(half - 3, 1, depth - 2, "crafting_table")
    decorate_interior(put, half, depth, inward, palette, workplace)
    for y in range(11, 18):
        put(chimney * (half - 2), y, depth - 2, "brick_block")

    bed_direction = {(0, 1): 0, (-1, 0): 1, (0, -1): 2, (1, 0): 3}[inward]
    for y, head in ((1, 3), (6, depth - 2)):
        for v, is_head in ((head, True), (head - 1, False)):
            position = xyz(half - 2, y, v)
            villa.put(*position, "bed", direction=bed_direction, head_piece_bit=is_head, occupied_bit=False)
            villa.beds[position] = 14
    vx, vy, vz = xyz(0, 1, 3)
    villa.villagers.append((vx + 0.5, float(vy), vz + 0.5))


def festive_tree(villa, x, z, trim, accent):
    for y in range(1, 15):
        villa.put(x, GROUND + y, z, "spruce_log", pillar_axis="y")
    ornaments = (trim, "shroomlight", accent, "yellow_wool")
    for base, radius in ((3, 5), (6, 4), (9, 3), (12, 2)):
        for lift in range(3):
            spread = max(0, radius - lift)
            y = GROUND + base + lift
            for dx in range(-spread, spread + 1):
                for dz in range(-spread, spread + 1):
                    distance = abs(dx) + abs(dz)
                    if distance > spread + 1 or distance == 0:
                        continue
                    if distance >= spread and (dx * 5 + dz * 7 + base + lift) % 4 == 0:
                        villa.put(x + dx, y, z + dz, ornaments[(dx + y - dz) % 4])
                    else:
                        villa.greenery(x + dx, y, z + dz)
    villa.put(x, GROUND + 15, z, "shroomlight")
    villa.put(x, GROUND + 16, z, "gold_block")
    for dx, dz in ((-1, 0), (1, 0), (0, -1), (0, 1)):
        villa.put(x + dx, GROUND + 16, z + dz, "yellow_wool")
    villa.put(x, GROUND + 17, z, "yellow_wool")
    for dx, dz, color, ribbon in ((-3, 2, trim, "yellow"), (2, 3, accent, "white"),
                                  (3, -2, trim, "white"), (-2, -3, accent, "yellow")):
        villa.gift(x + dx, z + dz, color, ribbon)


def terrain_height(style, z):
    if style != "villa_ladera":
        return GROUND
    return GROUND + min(3, max(0, (25 - z) // 2 + 1))


def market_stall(villa, x, z, color, second_color):
    for u in range(-2, 3):
        for dz in range(3):
            villa.put(x + u, GROUND + 4, z + dz, color if u % 2 else second_color)
    for u in (-2, 2):
        for dz in (0, 2):
            for height in range(1, 4):
                villa.put(x + u, GROUND + height, z + dz, "spruce_fence")
    for u, goods in ((-1, "barrel"), (0, "crafting_table"), (1, "barrel")):
        villa.put(x + u, GROUND + 1, z + 2, goods)
    villa.put(x - 1, GROUND + 2, z + 2, "lantern", hanging=False)
    villa.gift(x + 1, z + 1, color, "white")


def candy_cane(villa, x, z, direction):
    for height in range(1, 7):
        villa.put(x, GROUND + height, z, "red_wool" if height % 2 else "white_wool")
    villa.put(x + direction, GROUND + 6, z, "red_wool")
    villa.put(x + direction * 2, GROUND + 6, z, "white_wool")
    villa.put(x + direction * 2, GROUND + 5, z, "red_wool")


def snowy_pine(villa, x, z, ground):
    for height in range(1, 8):
        villa.put(x, ground + height, z, "spruce_log", pillar_axis="y")
    for height, radius in ((3, 2), (4, 2), (5, 1), (6, 1), (7, 0)):
        for dx in range(-radius, radius + 1):
            for dz in range(-radius, radius + 1):
                if abs(dx) + abs(dz) > radius + 1:
                    continue
                if dx or dz or height == 7:
                    villa.greenery(x + dx, ground + height, z + dz)
                if abs(dx) + abs(dz) > radius and height in (4, 6):
                    villa.put(x + dx, ground + height + 1, z + dz, "snow")


def bell_tower(villa, x, z):
    for dx in range(-1, 2):
        for dz in range(-1, 2):
            for height in range(1, 13):
                if height <= 2 or (abs(dx) == abs(dz) == 1) or height in (8, 12):
                    block = "brick_block" if height in (2, 8) else "stone_bricks"
                    villa.put(x + dx, GROUND + height, z + dz, block)
            villa.put(x + dx, GROUND + 13, z + dz, "red_wool")
    villa.put(x, GROUND + 9, z, "bell", attachment="standing", direction=0, toggle_bit=False)
    villa.put(x, GROUND + 14, z, "shroomlight")
    villa.put(x, GROUND + 15, z, "snow")


def layout(palette, style="clasica"):
    villa = Village()
    trim, accent = palette[-2:]
    northern_z = {"villa_ladera": 12, "villa_campanas": 21}.get(style, 15)
    southern_z = {"villa_mercado": 39, "villa_ladera": 40, "villa_campanas": 41}.get(style, 38)
    for x in range(SIZE[0]):
        for z in range(SIZE[2]):
            if abs(x - 27) + abs(z - 26) > 48:
                continue
            ground = terrain_height(style, z)
            edge = min(x, SIZE[0] - 1 - x, z, SIZE[2] - 1 - z)
            for y in range(max(0, 3 - edge), ground):
                villa.put(x, y, z, "cobblestone")
            plaza = 16 <= x <= 38 and 17 <= z <= 43
            avenue = 24 <= x <= 30
            side_street = 9 <= x <= 45 and (abs(z - northern_z) <= 2 or abs(z - southern_z) <= 2)
            stone = "brick_block" if style == "villa_campanas" and plaza else "stone_bricks"
            if (x + z) % 6 == 0:
                stone = "polished_andesite"
            villa.put(x, ground, z, stone if plaza or avenue or side_street else "snow")
            for y in range(ground + 1, ground + 5):
                villa.put(x, y, z, "air")

    if style == "villa_mercado":
        north_homes = ((10, 12, (0, -1)), (44, 12, (0, -1)))
    else:
        north_homes = ((13, northern_z, (-1, 0)), (41, northern_z, (1, 0)))
    for (x, z, inward), job, chimney in zip(north_homes, ("cartography_table", "fletching_table"), (-1, 1)):
        house(villa, x, z, inward, 6, 10, palette, job, chimney, terrain_height(style, z))
    house(villa, 13, southern_z, (-1, 0), 6, 11, palette, "loom", 1)
    house(villa, 41, southern_z, (1, 0), 6, 11, palette, "smithing_table", -1)
    hall_z = 14 if style in ("villa_campanas", "villa_ladera") else 12
    house(villa, 27, hall_z, (0, -1), 8, 11, palette, "crafting_table", 1, terrain_height(style, hall_z))
    tree_z = {"villa_mercado": 24, "villa_ladera": 33, "villa_campanas": 32}.get(style, 28)
    festive_tree(villa, 27, tree_z, trim, accent)
    for x, z in ((19, 19), (35, 19), (19, 32), (35, 32), (19, 41), (35, 41), (22, 49), (32, 49)):
        villa.light(x, z, terrain_height(style, z))
    for x in (17, 37):
        for z in (22, 34):
            for step in range(3):
                villa.greenery(x, terrain_height(style, z + step) + 1, z + step)
            villa.put(x, terrain_height(style, z + 1) + 2, z + 1, trim)

    if style == "villa_mercado":
        market_stall(villa, 21, 34, "red_wool", "white_wool")
        market_stall(villa, 33, 34, "green_wool", "yellow_wool")
        candy_cane(villa, 23, 46, -1)
        candy_cane(villa, 31, 46, 1)
    elif style == "villa_ladera":
        for z in range(1, SIZE[2]):
            ground = terrain_height(style, z)
            if terrain_height(style, z - 1) > ground:
                for x in range(24, 31):
                    villa.put(x, ground + 1, z, "stone_brick_stairs", weirdo_direction=3, upside_down_bit=False)
        for x, z in ((6, 27), (48, 27), (7, 47), (47, 47)):
            snowy_pine(villa, x, z, terrain_height(style, z))
    elif style == "villa_campanas":
        for x in (20, 34):
            bell_tower(villa, x, 16)
        for x in (23, 31):
            for z in (30, 34):
                villa.put(x, GROUND, z, "gold_block")
    villa.put(*ANCHOR, "jigsaw", facing_direction=3, rotation=0)
    return villa


def nbt_string(text):
    data = text.encode("utf-8")
    return pack("<H", len(data)) + data


def field(kind, name, payload):
    return bytes([kind]) + nbt_string(name) + payload


def compound(*fields):
    return b"".join(fields) + b"\0"


def nbt_list(kind, payloads):
    values = list(payloads)
    return pack("<Bi", kind, len(values)) + b"".join(values)


def integer(value):
    return pack("<i", value)


def block_entry(block):
    name, states = block
    properties = []
    for key, value in states:
        if isinstance(value, bool):
            properties.append(field(1, key, pack("<b", value)))
        elif isinstance(value, int):
            properties.append(field(3, key, integer(value)))
        else:
            properties.append(field(8, key, nbt_string(value)))
    return compound(field(8, "name", nbt_string("minecraft:" + name)),
                    field(10, "states", compound(*properties)),
                    field(3, "version", integer(0x01155A00)))


def villager_entry(index, position):
    return compound(
        field(8, "identifier", nbt_string("minecraft:villager_v2")),
        field(4, "UniqueID", pack("<q", index + 1)),
        field(9, "Pos", nbt_list(5, (pack("<f", value) for value in position))),
        field(9, "Motion", nbt_list(5, (pack("<f", 0) for _ in range(3)))),
        field(9, "Rotation", nbt_list(5, (pack("<f", 0) for _ in range(2)))),
        field(1, "Persistent", bytes([1])),
        field(2, "Health", pack("<h", 20)),
    )


def block_entity(position, kind, *fields):
    x, y, z = position
    _, sy, sz = SIZE
    index = (x * sy + y) * sz + z
    data = compound(
        field(8, "id", nbt_string(kind)),
        field(3, "x", integer(x)), field(3, "y", integer(y)), field(3, "z", integer(z)),
        *fields,
    )
    return field(10, str(index), compound(field(10, "block_entity_data", data)))


def encode(villa):
    palette = sorted(set(villa.blocks.values()))
    palette_indices = {block: index for index, block in enumerate(palette)}
    sx, sy, sz = SIZE
    indices = [palette_indices.get(villa.blocks.get((x, y, z)), -1)
               for x in range(sx) for y in range(sy) for z in range(sz)]
    tiles = [
        block_entity(position, "Bed", field(1, "color", pack("<b", color)))
        for position, color in sorted(villa.beds.items())
    ]
    tiles.append(block_entity(
        ANCHOR, "JigsawBlock",
        field(8, "name", nbt_string(ANCHOR_NAME)),
        field(8, "target", nbt_string("minecraft:empty")),
        field(8, "target_pool", nbt_string("minecraft:empty")),
        field(8, "final_state", nbt_string("minecraft:cobblestone")),
        field(8, "joint", nbt_string("rollable")),
        field(3, "placement_priority", integer(0)),
        field(3, "selection_priority", integer(0)),
        field(1, "isMovable", bytes([1])),
    ))
    default_palette = compound(field(9, "block_palette", nbt_list(10, map(block_entry, palette))),
                               field(10, "block_position_data", compound(*tiles)))
    layers = (nbt_list(3, map(integer, indices)), nbt_list(3, (integer(-1) for _ in indices)))
    structure = compound(
        field(9, "block_indices", nbt_list(9, layers)),
        field(9, "entities", nbt_list(10, (villager_entry(i, pos) for i, pos in enumerate(villa.villagers)))),
        field(10, "palette", compound(field(10, "default", default_palette))),
    )
    return field(10, "", compound(
        field(3, "format_version", integer(1)),
        field(9, "size", nbt_list(3, map(integer, SIZE))),
        field(10, "structure", structure),
        field(9, "structure_world_origin", nbt_list(3, map(integer, (0, 0, 0)))),
    ))


if __name__ == "__main__":
    OUTPUT.mkdir(parents=True, exist_ok=True)
    for name, palette in VARIANTS.items():
        (OUTPUT / f"{name}.mcstructure").write_bytes(encode(layout(palette, name)))
