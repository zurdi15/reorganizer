"""Mantenimiento de la biblioteca (output_dir): los .LRF que quedaron de antes.

Reorganizer ya no guarda los .LRF de los DJI (ver services/sidecars), pero
los organizados antes de eso siguen en la biblioteca. Aquí se buscan y se
borran. Un .LRF junto a su vídeo es prescindible: es una copia en baja
resolución del mismo clip. Uno sin su vídeo al lado puede ser lo único que
queda de ese clip, así que solo se borra si se pide expresamente.

Se recorre el árbol entero (en un servidor real, ~70 000 archivos en unos
segundos); sin dotfiles ni dot-dirs, como el resto de walkers, y sin seguir
enlaces simbólicos.
"""

import logging
import os
from collections.abc import Iterator
from dataclasses import dataclass, field
from pathlib import Path

from . import sidecars

logger = logging.getLogger(__name__)


@dataclass
class LrfFile:
    path: Path
    size: int
    # junto a su vídeo (prescindible) o suelto (quizá lo único de ese clip)
    paired: bool


@dataclass
class LrfFolder:
    rel: str
    paired: int = 0
    orphans: int = 0
    bytes: int = 0


@dataclass
class DeleteResult:
    deleted: int = 0
    bytes: int = 0
    failed: list[str] = field(default_factory=list)


def _walk(root: Path) -> Iterator[Path]:
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = sorted(d for d in dirnames if not d.startswith("."))
        for name in sorted(filenames):
            if not name.startswith("."):
                yield Path(dirpath) / name


def find_lrf(root: Path) -> list[LrfFile]:
    """Todos los .LRF de la biblioteca, cada uno marcado como emparejado con
    su vídeo o suelto. Un archivo que desaparece a mitad se omite."""
    primary, companions = sidecars.pair(_walk(root))
    candidates = [(side, True) for sides in companions.values() for side in sides]
    candidates += [(path, False) for path in primary if sidecars.is_sidecar_name(path)]
    found: list[LrfFile] = []
    for path, paired in candidates:
        try:
            size = path.lstat().st_size
        except OSError:
            continue
        found.append(LrfFile(path=path, size=size, paired=paired))
    found.sort(key=lambda lrf: lrf.path)
    return found


def by_folder(root: Path, found: list[LrfFile]) -> list[LrfFolder]:
    """Por carpeta, de la que más ocupa a la que menos."""
    folders: dict[Path, LrfFolder] = {}
    for lrf in found:
        parent = lrf.path.parent
        folder = folders.get(parent)
        if folder is None:
            rel = parent.relative_to(root).as_posix()
            folder = folders[parent] = LrfFolder(rel="" if rel == "." else rel)
        if lrf.paired:
            folder.paired += 1
        else:
            folder.orphans += 1
        folder.bytes += lrf.size
    return sorted(folders.values(), key=lambda f: (-f.bytes, f.rel))


def delete_lrf(root: Path, include_orphans: bool) -> DeleteResult:
    """Vuelve a buscar y borra lo que toca en ese momento: los emparejados y,
    si se pide, también los sueltos. Un fallo no para el resto."""
    result = DeleteResult()
    for lrf in find_lrf(root):
        if not lrf.paired and not include_orphans:
            continue
        try:
            lrf.path.unlink()
        except FileNotFoundError:
            continue
        except OSError:
            logger.warning("no se pudo borrar %s", lrf.path, exc_info=True)
            result.failed.append(lrf.path.relative_to(root).as_posix())
            continue
        result.deleted += 1
        result.bytes += lrf.size
    logger.info(
        "limpieza de .LRF: %d borrados (%.1f GB), %d fallidos, sueltos incluidos=%s",
        result.deleted, result.bytes / 1e9, len(result.failed), include_orphans,
    )
    return result
