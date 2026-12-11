"""Convierte pistas MP3 y actualiza el catálogo de la radio."""

import argparse
import json
import math
from pathlib import Path
import re
import shutil
import subprocess
from tempfile import NamedTemporaryFile
import unicodedata
import wave


ROOT = Path(__file__).resolve().parent
TRACKS = ROOT / "RP/sounds/pistas"
SOUND_DEFINITIONS = ROOT / "RP/sounds/sound_definitions.json"
SCRIPT_CATALOG = ROOT / "BP/scripts/pistas.js"
TRACK_NAME = re.compile(r"[a-z0-9][a-z0-9_-]*")
RADIO_SLOTS = 8
RADIO_RANGE = 16


def convert_mp3(source, ffmpeg):
    if source.suffix.lower() != ".mp3" or not source.is_file():
        raise ValueError(f"Se esperaba un MP3 existente: {source}")
    ascii_name = unicodedata.normalize("NFKD", source.stem).encode("ascii", "ignore").decode()
    slug = re.sub(r"[^a-z0-9]+", "_", ascii_name.lower()).strip("_")
    if not slug:
        raise ValueError(f"Ponle un nombre con letras o números al MP3: {source.name}")
    output = TRACKS / f"{slug}.ogg"
    if output.exists() or (TRACKS / f"{slug}.wav").exists():
        raise ValueError(f"Ya existe una pista con el nombre {slug}. Renombra el MP3 antes de convertirlo.")

    with NamedTemporaryFile(dir=TRACKS, suffix=".tmp", delete=False) as temporary:
        path = Path(temporary.name)
    try:
        subprocess.run([
            ffmpeg, "-hide_banner", "-loglevel", "error", "-nostdin", "-y",
            "-i", str(source.resolve()), "-map", "0:a:0", "-map_metadata", "-1",
            "-c:a", "libvorbis", "-q:a", "4", "-ar", "44100", "-ac", "1", "-f", "ogg", str(path),
        ], check=True)
        vorbis_length(path)
        # rename evita sobreescribir en Windows si apareció otra pista mientras se convertía.
        if output.exists():
            raise ValueError(f"La pista ya existe: {output.name}")
        path.rename(output)
    finally:
        path.unlink(missing_ok=True)
    print(f"Convertido: {output.name}")


def vorbis_length(path):
    with path.open("rb") as file:
        sample_rate = 0
        final_sample = 0
        while header := file.read(27):
            if len(header) != 27 or header[:5] != b"OggS\0" or not header[26]:
                raise ValueError(f"Archivo OGG inválido: {path.name}")
            segments = file.read(header[26])
            if len(segments) != header[26]:
                raise ValueError(f"Archivo OGG incompleto: {path.name}")
            page = file.read(sum(segments))
            if len(page) != sum(segments):
                raise ValueError(f"Archivo OGG incompleto: {path.name}")
            if sample_rate == 0:
                if len(page) < 16 or not page.startswith(b"\x01vorbis"):
                    raise ValueError(f"{path.name} debe estar codificado en OGG Vorbis.")
                if page[11] != 1:
                    raise ValueError(f"{path.name} debe estar en mono para reproducirse por proximidad.")
                sample_rate = int.from_bytes(page[12:16], "little")
            final_sample = max(final_sample, int.from_bytes(header[6:14], "little", signed=True))
        if not sample_rate or not final_sample:
            raise ValueError(f"No se pudo determinar la duración de {path.name}")
        return math.ceil(final_sample * 20 / sample_rate)


def update_catalog():
    definitions = {}
    tracks = []
    seen = set()
    for path in sorted(TRACKS.iterdir()):
        if not path.is_file() or path.suffix.lower() not in (".ogg", ".wav"):
            continue
        if path.suffix != path.suffix.lower() or not TRACK_NAME.fullmatch(path.stem):
            raise ValueError(f"Usa minúsculas, números, guiones o guiones bajos: {path.name}")
        if path.stem in seen:
            raise ValueError(f"Hay dos archivos con el mismo nombre de pista: {path.stem}")
        seen.add(path.stem)

        if path.suffix == ".ogg":
            ticks = vorbis_length(path)
        else:
            with wave.open(str(path), "rb") as audio:
                if audio.getnchannels() != 1:
                    raise ValueError(f"{path.name} debe estar en mono para reproducirse por proximidad.")
                if audio.getnframes() <= 0:
                    raise ValueError(f"El WAV está vacío: {path.name}")
                ticks = math.ceil(audio.getnframes() * 20 / audio.getframerate())
        sound_id = f"radio.pista.{path.stem}"
        for slot in range(RADIO_SLOTS):
            definitions[f"{sound_id}.{slot}"] = {
                "category": "record",
                "max_distance": RADIO_RANGE,
                "min_distance": 2,
                "sounds": [{
                    "name": f"sounds/pistas/{path.stem}", "is3D": True,
                    "stream": path.suffix == ".ogg", "allow_concurrent_streaming": True,
                }],
            }
        title = path.stem.replace("_", " ").replace("-", " ").capitalize()
        tracks.append({"id": sound_id, "title": title, "ticks": ticks})

    SOUND_DEFINITIONS.write_text(
        json.dumps({"format_version": "1.20.20", "sound_definitions": definitions}, indent=2) + "\n",
        encoding="utf-8",
    )
    SCRIPT_CATALOG.write_text(
        f"// Generado por preparar_musica.py.\nexport const RADIO_SLOTS = {RADIO_SLOTS};\nexport const tracks = "
        + json.dumps(tracks, ensure_ascii=False, indent=4) + ";\n",
        encoding="utf-8",
    )
    print(f"Catálogo actualizado: {len(tracks)} pista(s).")


def bump_version():
    behavior_path = ROOT / "BP/manifest.json"
    resources_path = ROOT / "RP/manifest.json"
    behavior = json.loads(behavior_path.read_text(encoding="utf-8"))
    resources = json.loads(resources_path.read_text(encoding="utf-8"))
    major, minor, patch = max(behavior["header"]["version"], resources["header"]["version"])
    version = [major, minor, patch + 1]
    for path, manifest in ((resources_path, resources), (behavior_path, behavior)):
        for section in (manifest["header"], *manifest["modules"]):
            section["version"] = version
        for dependency in manifest.get("dependencies", []):
            if dependency.get("uuid") == resources["header"]["uuid"]:
                dependency["version"] = version
        path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(f"Versión de importación: {major}.{minor}.{patch + 1}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mp3", nargs="*", type=Path, help="Archivos MP3 para convertir e incluir.")
    parser.add_argument("--ffmpeg", help="Ruta a FFmpeg si no está en el PATH.")
    parser.add_argument("--subir-version", action="store_true", help="Incrementa la versión de ambos packs.")
    args = parser.parse_args()
    TRACKS.mkdir(parents=True, exist_ok=True)
    if args.mp3:
        ffmpeg = shutil.which(args.ffmpeg or "ffmpeg")
        if not ffmpeg:
            parser.exit(1, "Para convertir MP3, agrega FFmpeg al PATH o indica su ruta con --ffmpeg.\n")
        try:
            for source in args.mp3:
                convert_mp3(source, ffmpeg)
        finally:
            update_catalog()
    else:
        update_catalog()
    if args.subir_version:
        bump_version()


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, EOFError, wave.Error, subprocess.CalledProcessError) as error:
        raise SystemExit(str(error)) from None
