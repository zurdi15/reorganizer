"""Limpieza de los .LRF que quedaron en la biblioteca de antes de que
Reorganizer dejara de guardarlos."""

from pathlib import Path

from app.config import get_settings
from app.services import maintenance

BASE = "/api/v1/maintenance/lrf"


def touch(path: Path, content: bytes = b"x") -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(content)
    return path


def seed_library(out: Path) -> dict[str, Path]:
    return {
        "video": touch(out / "2024/croacia/video/DJI_0001.MP4", b"video"),
        "paired": touch(out / "2024/croacia/video/DJI_0001.LRF", b"proxy1"),
        "paired_lower": touch(out / "2025/islandia/DJI_0002.lrf", b"proxy22"),
        "video2": touch(out / "2025/islandia/DJI_0002.mp4", b"video"),
        # sin su vídeo al lado: quizá lo único que queda de ese clip
        "orphan": touch(out / "2025/islandia/DJI_0003.LRF", b"solo"),
        # lo oculto no se toca (el temporal de una copia a medias, p. ej.)
        "hidden": touch(out / ".rg-tmp/DJI_0004.LRF", b"oculto"),
        "photo": touch(out / "2024/croacia/photo/IMG_0001.jpg", b"foto"),
    }


def test_scan_tells_paired_from_orphans_by_folder(client):
    seed_library(get_settings().output_dir)
    body = client.get(BASE).json()

    assert (body["paired"], body["paired_bytes"]) == (2, len(b"proxy1") + len(b"proxy22"))
    assert body["orphans"] == [{"path": "2025/islandia/DJI_0003.LRF", "bytes": 4}]
    assert body["orphan_bytes"] == 4
    assert body["folders"] == [
        {"path": "2025/islandia", "paired": 1, "orphans": 1, "bytes": 11},
        {"path": "2024/croacia/video", "paired": 1, "orphans": 0, "bytes": 6},
    ]


def test_scan_of_an_empty_library(client):
    assert client.get(BASE).json() == {
        "paired": 0, "paired_bytes": 0, "orphans": [], "orphan_bytes": 0, "folders": [],
    }


def test_delete_takes_only_the_paired_ones_by_default(client):
    files = seed_library(get_settings().output_dir)
    resp = client.post(f"{BASE}/delete", json={})
    assert resp.status_code == 200
    assert resp.json() == {"deleted": 2, "bytes": 13, "failed": []}

    assert not files["paired"].exists()
    assert not files["paired_lower"].exists()
    assert files["orphan"].exists()
    assert files["hidden"].exists()
    # los vídeos y las fotos, intactos
    assert all(files[k].exists() for k in ("video", "video2", "photo"))


def test_delete_can_include_the_orphans(client):
    files = seed_library(get_settings().output_dir)
    body = client.post(f"{BASE}/delete", json={"include_orphans": True}).json()
    assert (body["deleted"], body["bytes"]) == (3, 17)
    assert not files["orphan"].exists()
    assert files["hidden"].exists()
    assert client.get(BASE).json()["folders"] == []


def test_a_file_that_cannot_be_deleted_is_reported_and_the_rest_go(client, monkeypatch):
    files = seed_library(get_settings().output_dir)
    original_unlink = Path.unlink

    def refuse(self, *args, **kwargs):
        if self.name == "DJI_0001.LRF":
            raise PermissionError("solo lectura")
        return original_unlink(self, *args, **kwargs)

    monkeypatch.setattr(Path, "unlink", refuse)
    body = client.post(f"{BASE}/delete", json={}).json()
    assert body == {"deleted": 1, "bytes": 7, "failed": ["2024/croacia/video/DJI_0001.LRF"]}
    assert files["paired"].exists()
    assert not files["paired_lower"].exists()


def test_find_does_not_follow_symlinks_out_of_the_library(tmp_path):
    outside = tmp_path / "fuera"
    touch(outside / "A.MP4")
    touch(outside / "A.LRF")
    lib = tmp_path / "lib"
    lib.mkdir()
    (lib / "enlace").symlink_to(outside, target_is_directory=True)
    assert maintenance.find_lrf(lib) == []
