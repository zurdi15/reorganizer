"""Utilidades de mantenimiento de la biblioteca: hoy, borrar los .LRF de DJI
que se organizaron antes de que dejaran de guardarse."""

import asyncio

from fastapi import APIRouter, HTTPException

from ..config import get_settings
from ..schemas.maintenance import (
    LrfDeleteRequest,
    LrfDeleteResult,
    LrfFolderRead,
    LrfOrphanRead,
    LrfScan,
)
from ..services import maintenance

router = APIRouter(prefix="/maintenance", tags=["maintenance"])

# un borrado cada vez: dos pestañas pulsando a la vez no se pisan
_delete_lock = asyncio.Lock()


@router.get("/lrf", response_model=LrfScan)
async def scan_lrf() -> LrfScan:
    root = get_settings().output_dir
    if not root.is_dir():
        return LrfScan(paired=0, paired_bytes=0, orphans=[], orphan_bytes=0, folders=[])
    # el recorrido (os.walk + stat de miles de archivos) fuera del event loop
    found = await asyncio.to_thread(maintenance.find_lrf, root)
    orphans = [lrf for lrf in found if not lrf.paired]
    return LrfScan(
        paired=len(found) - len(orphans),
        paired_bytes=sum(lrf.size for lrf in found if lrf.paired),
        orphans=[
            LrfOrphanRead(path=lrf.path.relative_to(root).as_posix(), bytes=lrf.size)
            for lrf in orphans
        ],
        orphan_bytes=sum(lrf.size for lrf in orphans),
        folders=[
            LrfFolderRead(path=f.rel, paired=f.paired, orphans=f.orphans, bytes=f.bytes)
            for f in maintenance.by_folder(root, found)
        ],
    )


@router.post("/lrf/delete", response_model=LrfDeleteResult)
async def delete_lrf(body: LrfDeleteRequest) -> LrfDeleteResult:
    root = get_settings().output_dir
    if _delete_lock.locked():
        raise HTTPException(status_code=409, detail="maintenance_busy")
    async with _delete_lock:
        if not root.is_dir():
            return LrfDeleteResult(deleted=0, bytes=0, failed=[])
        result = await asyncio.to_thread(maintenance.delete_lrf, root, body.include_orphans)
    return LrfDeleteResult(deleted=result.deleted, bytes=result.bytes, failed=result.failed)
