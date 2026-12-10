"""Subidas multipart en streaming hacia input_dir (patrón
turtletrips/services/files.py: aiofiles por chunks + os.replace atómico).

Los `.part` viven en upload_tmp_dir (= input_dir/.rg-tmp, mismo filesystem
que el destino final — deliberado, ver config.upload_tmp_dir) para que la
finalización sea un os.replace atómico y nunca se vea un archivo a medias.
"""

import asyncio
import json
import logging
import os
import time
import uuid
from collections.abc import AsyncIterator
from dataclasses import dataclass
from pathlib import Path

import aiofiles
from fastapi import UploadFile

from ..config import Settings
from . import sidecars
from .paths import sanitize_filename
from .thumbs import kind_for

logger = logging.getLogger(__name__)

# streaming por chunks de 1 MiB (mismo tamaño que turtletrips/files.py)
CHUNK_SIZE = 1024 * 1024

# una sesión por trozos que nadie toca en un día es de un cliente que no va a
# volver (app desinstalada, datos del navegador borrados): sus bytes a medias
# se barren al abrir otra sesión, sin esperar al próximo reinicio. Si aun así
# vuelve, su GET de reanudación recibe 404 y el cliente abre otra.
STALE_SESSION_SECONDS = 24 * 60 * 60

# serializa resolver-colisión + os.replace: dos subidas simultáneas con el
# mismo nombre jamás deben elegir el mismo destino (os.replace pisa en silencio)
_finalize_lock = asyncio.Lock()


class UploadTooLargeError(Exception):
    """El archivo supera max_upload_mb (el router lo mapea a 413 file_too_large)."""


class UploadNotFoundError(Exception):
    """La sesión de subida por trozos no existe (404 upload_not_found)."""


class NotStoredError(Exception):
    """Un archivo que Reorganizer no guarda: el .LRF de los DJI, una copia en
    baja resolución del vídeo (ver services/sidecars) → 422 lrf_not_stored."""


class DuplicateFilenameError(Exception):
    """Con estrategia `skip`, ya hay un archivo con ese nombre en input_dir
    (el router lo mapea a 409 file_exists al ABRIR la sesión, para no subir
    los bytes de algo que se va a descartar)."""


class ChunkOutOfOrderError(Exception):
    """El offset del trozo deja un hueco respecto a lo ya recibido (409).

    Lleva `received` para que el cliente resincronice desde ahí."""

    def __init__(self, received: int) -> None:
        self.received = received
        super().__init__(f"received={received}")


class UploadIncompleteError(Exception):
    """Se pidió finalizar con menos bytes de los declarados (409).

    Lleva `received` para reanudar."""

    def __init__(self, received: int) -> None:
        self.received = received
        super().__init__(f"received={received}")


# estrategia por defecto de los servicios cuando el caller no pasa ninguna:
# la conservadora (nunca descarta bytes). La efectiva la resuelve el router
# leyendo `upload_duplicate_strategy` de ajustes.
DEFAULT_STRATEGY = "rename"


@dataclass(frozen=True)
class StoredUpload:
    """Resultado de una subida ya resuelta contra input_dir."""

    # nombre tal cual lo mandó el cliente (informativo; el frontend lo
    # renderiza siempre como nodo de texto, nunca HTML)
    original_name: str
    # nombre final en input_dir (saneado y des-colisionado). Con status
    # `skipped` es el del archivo que YA estaba allí
    stored_name: str
    size_bytes: int
    # photo|video|unknown por extensión (thumbs.kind_for)
    media_type: str
    # stored = aterrizó en input_dir; skipped = ya había un archivo con ese
    # nombre y la estrategia es `skip` (los bytes subidos se descartan)
    status: str = "stored"


def clean_stale_parts(settings: Settings) -> None:
    """Al arrancar, borra de upload_tmp_dir lo que ninguna subida puede retomar
    (idempotente, tolera que el dir no exista):

    - un `.part` sin `.meta`: el de una subida de un solo envío (store_upload no
      escribe `.meta`), cortada a mitad por el reinicio;
    - un `.meta` sin `.part`: una sesión que se finalizó o se abrió a medias;
    - las sesiones que nadie toca desde hace STALE_SESSION_SECONDS.

    Una sesión por trozos con su `.part` y su `.meta` SÍ sobrevive: todo su
    estado está en disco (`received` = tamaño del `.part`; un trozo escrito a
    medias se trunca cuando el cliente lo reenvía desde su offset), así que la
    subida que iba por la mitad cuando un despliegue reinició el pod sigue
    donde estaba en vez de volver a subir el archivo entero. Nunca lanza: un
    tmp dir raro no debe impedir el arranque (solo se loguea).
    """
    tmp_dir = settings.upload_tmp_dir
    try:
        tmp_dir.mkdir(parents=True, exist_ok=True)
        parts = {path.stem for path in tmp_dir.glob("*.part")}
        metas = {path.stem for path in tmp_dir.glob("*.meta")}
    except OSError as exc:
        logger.warning("no se pudo preparar el dir de subidas %s: %s", tmp_dir, exc)
        return
    # diferencia simétrica: los stems que solo tienen una de las dos mitades
    for stem in parts ^ metas:
        for orphan in (tmp_dir / f"{stem}.part", tmp_dir / f"{stem}.meta"):
            if not orphan.exists():
                continue
            try:
                orphan.unlink()
                logger.info("borrado huérfano de un arranque anterior: %s", orphan.name)
            except OSError as exc:
                logger.warning("no se pudo borrar el huérfano %s: %s", orphan, exc)
    kept = len(parts & metas) - sweep_stale_sessions(settings)
    if kept:
        logger.info("%d subida(s) por trozos a medias se conservan para reanudarse", kept)


def sweep_stale_sessions(settings: Settings, now: float | None = None) -> int:
    """Borra las sesiones (`.part` + `.meta`) que nadie ha tocado en
    STALE_SESSION_SECONDS. Cuenta la última escritura de cualquiera de los
    dos: cada trozo que llega refresca el `.part`. Nunca lanza."""
    tmp_dir = settings.upload_tmp_dir
    now = time.time() if now is None else now
    swept = 0
    try:
        stems = {path.stem for path in (*tmp_dir.glob("*.part"), *tmp_dir.glob("*.meta"))}
    except OSError:
        return 0
    for stem in stems:
        files = [tmp_dir / f"{stem}.part", tmp_dir / f"{stem}.meta"]
        try:
            touched = max(path.stat().st_mtime for path in files if path.exists())
        except (OSError, ValueError):
            continue
        if now - touched < STALE_SESSION_SECONDS:
            continue
        for path in files:
            path.unlink(missing_ok=True)
        swept += 1
        logger.info("sesión de subida abandonada, borrada: %s", stem)
    return swept


# ── subida por trozos, reanudable ────────────────────────────────────────────
# Sesión = <upload_id>.part (datos, se rellena por append) + <upload_id>.meta
# (JSON {original_name, total_size}). `received` = tamaño del .part en disco, así
# que reanudar tras un corte de red es un GET del estado. Un PUT con offset ≤
# recibido trunca a ese offset y reescribe (retry idempotente); offset > recibido
# es un hueco → 409. Trozos pequeños ⇒ ni el ingress ni la memoria son problema.


def _session_paths(settings: Settings, upload_id: str) -> tuple[Path, Path]:
    safe = uuid.UUID(hex=upload_id).hex  # valida el id (evita path tricks)
    tmp = settings.upload_tmp_dir
    return tmp / f"{safe}.part", tmp / f"{safe}.meta"


def _load_meta(settings: Settings, upload_id: str) -> tuple[Path, dict]:
    try:
        part, meta = _session_paths(settings, upload_id)
    except ValueError as exc:  # id no-uuid
        raise UploadNotFoundError(upload_id) from exc
    if not meta.exists() or not part.exists():
        raise UploadNotFoundError(upload_id)
    return part, json.loads(meta.read_text())


def check_storable(filename: str | None) -> str:
    """El nombre saneado con el que aterrizaría en la bandeja, o
    NotStoredError si es de lo que no se guarda (el .LRF de los DJI)."""
    clean = sanitize_filename(filename or "")
    if sidecars.is_sidecar_name(Path(clean)):
        raise NotStoredError(filename)
    return clean


def create_session(
    filename: str,
    total_size: int,
    settings: Settings,
    strategy: str = DEFAULT_STRATEGY,
) -> dict:
    """Abre una sesión de subida por trozos y devuelve {upload_id, received,
    total_size}. 413 si total_size supera el límite.

    Con `skip`, un nombre que YA está en input corta aquí
    (DuplicateFilenameError → 409): así el cliente no gasta la red subiendo
    varios GB que se iban a descartar al finalizar. La comprobación se repite
    en complete_session — esta es solo el atajo barato.
    """
    max_bytes = settings.max_upload_mb * 1024 * 1024
    if total_size < 0 or total_size > max_bytes:
        raise UploadTooLargeError(filename)
    # se compara el nombre YA saneado: es el que aterrizaría en la bandeja
    clean = check_storable(filename)
    sweep_stale_sessions(settings)
    existing = settings.input_dir / clean
    if strategy == "skip" and existing.exists():
        raise DuplicateFilenameError(filename)
    settings.upload_tmp_dir.mkdir(parents=True, exist_ok=True)
    upload_id = uuid.uuid4().hex
    part, meta = _session_paths(settings, upload_id)
    part.touch()
    meta.write_text(json.dumps({"original_name": filename, "total_size": total_size}))
    return {"upload_id": upload_id, "received": 0, "total_size": total_size}


def session_status(upload_id: str, settings: Settings) -> dict:
    """{received, total_size} para reanudar; 404 si la sesión no existe."""
    part, data = _load_meta(settings, upload_id)
    return {"received": part.stat().st_size, "total_size": data["total_size"]}


async def append_chunk(
    upload_id: str, offset: int, stream: AsyncIterator[bytes], settings: Settings
) -> int:
    """Escribe el trozo en `offset` y devuelve el nuevo `received`.

    offset == recibido → append normal. offset < recibido → retry: se trunca a
    offset y se reescribe (idempotente). offset > recibido → hueco (409). El
    límite total se re-verifica a mitad de stream.
    """
    part, data = _load_meta(settings, upload_id)
    total_size = data["total_size"]
    received = part.stat().st_size
    if offset > received:
        raise ChunkOutOfOrderError(received)
    if offset < 0 or offset > total_size:
        raise ChunkOutOfOrderError(received)

    # trunca a offset (idempotencia de retries) y reescribe desde ahí
    written = offset
    async with aiofiles.open(part, "r+b") as out:
        await out.truncate(offset)
        await out.seek(offset)
        async for chunk in stream:
            written += len(chunk)
            if written > total_size:
                # cliente hostil o corrupto: aborta la sesión entera
                abort_session(upload_id, settings)
                raise UploadTooLargeError(data["original_name"])
            await out.write(chunk)
    return written


async def complete_session(
    upload_id: str, settings: Settings, strategy: str = DEFAULT_STRATEGY
) -> StoredUpload:
    """Finaliza: valida received == total, sanea el nombre, resuelve colisión
    bajo lock y os.replace atómico a input_dir. Borra el .meta.

    Con `skip` y el nombre ya presente (p. ej. otra subida ganó la carrera
    mientras esta iba por sus trozos) el .part se descarta y el resultado sale
    con status `skipped` — este es el punto de enforcement real; el 409 de
    create_session solo evita el viaje de los bytes.
    """
    part, data = _load_meta(settings, upload_id)
    received = part.stat().st_size
    total_size = data["total_size"]
    if received != total_size:
        raise UploadIncompleteError(received)
    clean = sanitize_filename(data["original_name"] or "")
    async with _finalize_lock:
        final = _resolve_destination(settings.input_dir, clean, strategy)
        if final is not None:
            os.replace(part, final)  # atómico: mismo filesystem
    _, meta = _session_paths(settings, upload_id)
    meta.unlink(missing_ok=True)
    if final is None:
        part.unlink(missing_ok=True)  # los bytes subidos se descartan
        return _skipped_result(data["original_name"] or "", settings.input_dir / clean)
    logger.info(
        "subida completada: %s (%.1f MB) → input", final.name, received / 1024 / 1024
    )
    return StoredUpload(
        original_name=data["original_name"] or final.name,
        stored_name=final.name,
        size_bytes=received,
        media_type=kind_for(final),
    )


def abort_session(upload_id: str, settings: Settings) -> None:
    """Borra .part y .meta (idempotente; el DELETE del router y el overflow lo
    usan). Un id inválido o inexistente es un no-op silencioso."""
    try:
        part, meta = _session_paths(settings, upload_id)
    except ValueError:
        return
    part.unlink(missing_ok=True)
    meta.unlink(missing_ok=True)


async def store_upload(
    upload: UploadFile, settings: Settings, strategy: str = DEFAULT_STRATEGY
) -> StoredUpload:
    """Streamea `upload` a `<uuid>.part` y lo finaliza en input_dir.

    Límite max_upload_mb enforzado A MITAD de stream (un cliente hostil no
    llena el disco antes del 413); cualquier fallo — límite, desconexión del
    cliente, short read — deja cero `.part` huérfanos (finally). El nombre
    final sale de sanitize_filename + resolución de colisiones bajo lock
    (`stem (n).ext` con `rename`; con `skip` se descarta el archivo y el
    resultado sale con status `skipped`), y aterriza con os.replace atómico
    (mismo filesystem).
    """
    tmp_dir = settings.upload_tmp_dir
    # parents=True crea también input_dir si faltara (el tmp cuelga de él)
    tmp_dir.mkdir(parents=True, exist_ok=True)
    part = tmp_dir / f"{uuid.uuid4().hex}.part"
    max_bytes = settings.max_upload_mb * 1024 * 1024

    size = 0
    try:
        async with aiofiles.open(part, "wb") as out:
            while chunk := await upload.read(CHUNK_SIZE):
                size += len(chunk)
                if size > max_bytes:
                    raise UploadTooLargeError(upload.filename or part.name)
                await out.write(chunk)
        clean = sanitize_filename(upload.filename or "")
        async with _finalize_lock:
            final = _resolve_destination(settings.input_dir, clean, strategy)
            if final is not None:
                # atómico: .part y destino comparten filesystem (config.upload_tmp_dir)
                os.replace(part, final)
    finally:
        # tras un os.replace exitoso el .part ya no existe y esto es un no-op;
        # en cualquier fallo (límite, desconexión…) — y en un skip — borra el parcial
        part.unlink(missing_ok=True)

    if final is None:
        return _skipped_result(upload.filename or "", settings.input_dir / clean)
    logger.info("subida completada: %s (%.1f MB) → input", final.name, size / 1024 / 1024)
    return StoredUpload(
        original_name=upload.filename or final.name,
        stored_name=final.name,
        size_bytes=size,
        media_type=kind_for(final),
    )


def _resolve_destination(directory: Path, name: str, strategy: str) -> Path | None:
    """Destino final del archivo, o None si hay que SALTÁRSELO.

    `skip` + nombre ya presente → None (el caller descarta los bytes);
    `rename` → primer hueco libre `stem (n).ext`. Debe llamarse con
    _finalize_lock cogido (ver _next_free_path).
    """
    candidate = directory / name
    if not candidate.exists():
        return candidate
    if strategy == "skip":
        return None
    return _next_free_path(directory, name)


def _skipped_result(original_name: str, existing: Path) -> StoredUpload:
    """StoredUpload de un archivo NO subido: describe el que ya estaba en
    input (su tamaño es el del archivo presente, no el de los bytes que se
    acaban de descartar)."""
    try:
        size = existing.stat().st_size
    except OSError:  # borrado entre la comprobación y el stat: no es fatal
        size = 0
    logger.info("subida saltada: %s ya existe en input", existing.name)
    return StoredUpload(
        original_name=original_name or existing.name,
        stored_name=existing.name,
        size_bytes=size,
        media_type=kind_for(existing),
        status="skipped",
    )


def _next_free_path(directory: Path, name: str) -> Path:
    """Primer destino libre: `foto.jpg`, `foto (1).jpg`, `foto (2).jpg`…

    Debe llamarse con _finalize_lock cogido: el par comprobar-existe +
    os.replace tiene que ser atómico dentro del proceso.
    """
    candidate = directory / name
    if not candidate.exists():
        return candidate
    stem, ext = Path(name).stem, Path(name).suffix
    counter = 1
    while True:
        candidate = directory / f"{stem} ({counter}){ext}"
        if not candidate.exists():
            return candidate
        counter += 1
