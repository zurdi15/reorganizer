from pydantic import BaseModel


class LrfFolderRead(BaseModel):
    # carpeta relativa a output_dir ('' = la raíz)
    path: str
    paired: int
    orphans: int
    bytes: int


class LrfOrphanRead(BaseModel):
    path: str
    bytes: int


class LrfScan(BaseModel):
    """Los .LRF de la biblioteca: los que están junto a su vídeo (se pueden
    borrar sin perder nada) y los sueltos (quizá lo único de ese clip)."""

    paired: int
    paired_bytes: int
    orphans: list[LrfOrphanRead]
    orphan_bytes: int
    folders: list[LrfFolderRead]


class LrfDeleteRequest(BaseModel):
    include_orphans: bool = False


class LrfDeleteResult(BaseModel):
    deleted: int
    bytes: int
    # rutas rel a output_dir que no se pudieron borrar
    failed: list[str]
