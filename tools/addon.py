"""Creación, comprobación y empaquetado de addons de Minecraft Bedrock."""

import argparse
import io
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path
from tempfile import NamedTemporaryFile
from uuid import UUID, uuid4
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parents[1]
ADDONS = ROOT / "addons"
TEXT_SUFFIXES = {".json", ".js", ".lang", ".mcfunction", ".md", ".txt"}
DEV_FLAG_RE = re.compile(r"\bDEV_MODE\s*=\s*true\b")
DEV_SWAP_RE = re.compile(r"(export\s+const\s+DEV_MODE\s*=\s*)false(\s*;)")


def write_manifest(path, name, kind, dependencies=()):
    version = [0, 1, 0]
    manifest = {
        "format_version": 2,
        "header": {
            "name": name,
            "description": name,
            "uuid": str(uuid4()),
            "version": version,
            "min_engine_version": [1, 21, 110],
        },
        "modules": [{"type": kind, "uuid": str(uuid4()), "version": version}],
        "metadata": {"product_type": "addon"},
    }
    if dependencies:
        manifest["dependencies"] = list(dependencies)
    path.mkdir(parents=True)
    (path / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    return manifest["header"]


def create(slug, name, with_resources):
    folder = ADDONS / slug
    folder.mkdir(parents=True)
    dependencies = []
    if with_resources:
        resources = write_manifest(folder / "RP", f"{name} RP", "resources")
        dependencies.append({key: resources[key] for key in ("uuid", "version")})
    write_manifest(folder / "BP", f"{name} BP", "data", dependencies)
    (folder / "README.md").write_text(
        f"# {name}\n\n"
        f"Namespace reservado: `{slug.replace('-', '_')}`.\n\n"
        "Completar propósito, equipo responsable y pasos de prueba en Bedrock.\n",
        encoding="utf-8",
    )
    print(folder.relative_to(ROOT))


def _check_bp_assets(bp, manifest):
    node = shutil.which("node")
    for module in manifest["modules"]:
        if module.get("type") == "script":
            entry = bp / module.get("entry", "")
            if not entry.is_file():
                raise ValueError(f"No existe el punto de entrada de script: {module.get('entry')}")
    for script in sorted((bp / "scripts").rglob("*.js")) if (bp / "scripts").exists() else []:
        text = script.read_text(encoding="utf-8-sig")
        if DEV_FLAG_RE.search(text):
            raise ValueError(f"{script.relative_to(bp)} tiene DEV_MODE = true (usa build --dev)")
        if node:
            res = subprocess.run([node, "--check", str(script)], capture_output=True, text=True)
            if res.returncode != 0:
                raise ValueError(f"Error de sintaxis JS en {script.relative_to(bp)}: {res.stderr.strip()}")
    entities_dir = bp / "entities"
    if entities_dir.exists():
        for path in sorted(entities_dir.rglob("*.json")):
            data = json.loads(path.read_text(encoding="utf-8-sig"))
            loot = data.get("minecraft:entity", {}).get("components", {}).get("minecraft:loot", {})
            table = loot.get("table") if isinstance(loot, dict) else None
            if table and not (bp / table).is_file():
                raise ValueError(f"Falta loot table referenciada en {path.name}: {table}")


def _check_rp_assets(rp):
    atlas = rp / "textures" / "item_texture.json"
    if not atlas.is_file():
        return
    data = json.loads(atlas.read_text(encoding="utf-8-sig"))
    for key, entry in data.get("texture_data", {}).items():
        tex = entry.get("textures") if isinstance(entry, dict) else None
        paths = [tex] if isinstance(tex, str) else (tex if isinstance(tex, list) else [])
        for rel in paths:
            if not any((rp / f"{rel}{ext}").is_file() for ext in (".png", ".tga", "")):
                raise ValueError(f"Falta textura '{rel}' para icono '{key}' en item_texture.json")


def check(folder, seen):
    packs = [folder / "BP"]
    if (folder / "RP").exists():
        packs.append(folder / "RP")
    manifests = {}
    for pack in packs:
        try:
            for path in sorted(pack.rglob("*.json")):
                json.loads(path.read_text(encoding="utf-8-sig"))
            manifest = json.loads((pack / "manifest.json").read_text(encoding="utf-8-sig"))
            header = manifest["header"]
            modules = manifest["modules"]
            kind = {"BP": "data", "RP": "resources"}[pack.name]
            if manifest["format_version"] != 2 or not any(m["type"] == kind for m in modules):
                raise ValueError(f"Se requiere manifest v2 con un módulo {kind}")
            for section in [header, *modules]:
                version = section["version"]
                if not isinstance(version, list) or len(version) != 3 or any(
                    type(n) is not int or n < 0 for n in version
                ):
                    raise ValueError("La versión debe tener tres enteros no negativos")
                identifier = UUID(section["uuid"])
                if identifier in seen:
                    raise ValueError(f"UUID repetido {identifier}, también en {seen[identifier]}")
                seen[identifier] = pack.relative_to(ROOT)
            if pack.name == "BP":
                _check_bp_assets(pack, manifest)
            else:
                _check_rp_assets(pack)
            manifests[pack.name] = manifest
        except (OSError, ValueError, KeyError, TypeError, AttributeError) as error:
            raise ValueError(f"{pack.relative_to(ROOT)}: {error}") from error
    if "RP" in manifests:
        resources = manifests["RP"]["header"]
        if not any(
            dep.get("uuid") == resources["uuid"] and dep.get("version") == resources["version"]
            for dep in manifests["BP"].get("dependencies", [])
        ):
            raise ValueError(f"{folder.name}: BP debe referenciar el UUID y la versión del RP")
    print(f"Verificado: {folder.name}")
    return packs


def _pack_bytes(path, dev):
    raw = path.read_bytes()
    if path.suffix.lower() not in TEXT_SUFFIXES:
        return raw
    text = raw.decode("utf-8-sig").replace("\r\n", "\n")
    if dev and path.suffix.lower() == ".js":
        text = DEV_SWAP_RE.sub(r"\1true\2", text)
    return text.encode("utf-8")


def build(folder, packs, dev=False):
    out_dir = ROOT / ("dist-dev" if dev else "dist")
    suffix = "-dev.mcaddon" if dev else ".mcaddon"
    output = out_dir / f"{folder.name}{suffix}"
    output.parent.mkdir(exist_ok=True)
    with NamedTemporaryFile(dir=output.parent, suffix=".tmp", delete=False) as temporary:
        temporary_path = Path(temporary.name)
    try:
        with ZipFile(temporary_path, "w", ZIP_DEFLATED) as addon:
            for pack in packs:
                buffer = io.BytesIO()
                with ZipFile(buffer, "w", ZIP_DEFLATED) as archive:
                    for path in sorted(pack.rglob("*")):
                        relative = path.relative_to(pack)
                        if path.is_file() and not any(part.startswith(".") for part in relative.parts):
                            archive.writestr(relative.as_posix(), _pack_bytes(path, dev))
                addon.writestr(f"{folder.name}_{pack.name}.mcpack", buffer.getvalue())
        temporary_path.replace(output)
    finally:
        temporary_path.unlink(missing_ok=True)
    print(output.relative_to(ROOT))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    new = commands.add_parser("new")
    new.add_argument("slug")
    new.add_argument("--name", required=True)
    new.add_argument("--with-resources", action="store_true")
    commands.add_parser("check").add_argument("slug", nargs="?")
    build_cmd = commands.add_parser("build")
    build_cmd.add_argument("slug")
    build_cmd.add_argument("--dev", action="store_true", help="Compila en dist-dev/ con DEV_MODE=true")
    args = parser.parse_args()
    if args.slug is not None and not re.fullmatch(r"[a-z][a-z0-9]*(?:-[a-z0-9]+)*", args.slug):
        parser.error("Usa un nombre de carpeta como equipo-decoracion")
    if args.command == "new":
        create(args.slug, args.name, args.with_resources)
        return
    folders = [ADDONS / args.slug] if args.slug else sorted(p for p in ADDONS.iterdir() if p.is_dir())
    seen = {}
    for folder in folders:
        packs = check(folder, seen)
        if args.command == "build":
            build(folder, packs, dev=args.dev)


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError) as error:
        sys.exit(str(error))
