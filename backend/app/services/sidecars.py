"""Acompañantes de un vídeo: archivos que solo tienen sentido junto a él.

Los DJI (Avata 2, Osmo, Mini…) graban junto a cada `.MP4` un `.LRF` con el
mismo nombre: una copia en baja resolución que DJI Fly/Mimo usan de vista
previa. Reorganizer no los guarda: la subida los rechaza (routers/uploads), y
los que llegan a la bandeja por otra vía (Samba, SSH) no salen como archivos
propios ni pasan por las reglas; se anuncian en su vídeo y, al organizar en
modo move, se borran con él (services/jobs).

El emparejamiento es por carpeta y nombre sin extensión exactos, y la
extensión del acompañante sin distinguir mayúsculas. Un `.LRF` sin su vídeo
al lado no es acompañante de nada: cuenta como un archivo más (desconocido),
a la vista para que el usuario decida.
"""

import os
from collections.abc import Iterable
from pathlib import Path

from . import thumbs

# sufijos (en minúsculas) de lo que solo acompaña a un vídeo y no se guarda
SIDECAR_SUFFIXES = frozenset({".lrf"})


def is_sidecar_name(path: Path) -> bool:
    return path.suffix.lower() in SIDECAR_SUFFIXES


def pair(paths: Iterable[Path]) -> tuple[list[Path], dict[Path, list[Path]]]:
    """Separa los acompañantes de sus vídeos.

    Devuelve los archivos que cuentan por sí mismos (en el orden recibido,
    sin los acompañantes emparejados) y, por vídeo, sus acompañantes.
    """
    paths = list(paths)
    videos: dict[tuple[Path, str], Path] = {}
    for path in paths:
        if thumbs.kind_for(path) == "video":
            videos.setdefault((path.parent, path.stem), path)
    primary: list[Path] = []
    sidecars: dict[Path, list[Path]] = {}
    for path in paths:
        if is_sidecar_name(path):
            video = videos.get((path.parent, path.stem))
            if video is not None:
                sidecars.setdefault(video, []).append(path)
                continue
        primary.append(path)
    return primary, sidecars


def sidecars_of(video: Path) -> list[Path]:
    """Los acompañantes en disco de UN vídeo (la sheet de detalle, el borrado)."""
    if thumbs.kind_for(video) != "video":
        return []
    try:
        with os.scandir(video.parent) as entries:
            found = [
                Path(entry.path)
                for entry in entries
                if entry.is_file()
                and not entry.name.startswith(".")
                and Path(entry.name).stem == video.stem
                and is_sidecar_name(Path(entry.name))
            ]
    except OSError:
        return []
    return sorted(found)

