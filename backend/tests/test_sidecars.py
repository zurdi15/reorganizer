"""Acompañantes de un vídeo (el .LRF de los DJI, una copia en baja
resolución): la subida los rechaza, y los que llegan a la bandeja por otra vía
no son entradas propias ni items de un job; al organizar moviendo, se borran
con su vídeo. Nunca se guardan."""

import shutil
import time
from pathlib import Path

from app.config import get_settings
from app.services import sidecars

BASE = "/api/v1/jobs"


def touch(path: Path, content: bytes = b"x") -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(content)
    return path


def wait_for_job(client, job_id: int, statuses, timeout: float = 15.0) -> dict:
    deadline = time.monotonic() + timeout
    data: dict = {}
    while time.monotonic() < deadline:
        data = client.get(f"{BASE}/{job_id}").json()
        if data["status"] in statuses:
            return data
        time.sleep(0.02)
    raise AssertionError(f"job {job_id} no llegó a {statuses}: quedó en {data.get('status')}")


def plan(client, **body) -> dict:
    created = client.post(BASE, json={"dest_path": "d", **body}).json()
    return wait_for_job(client, created["id"], {"planned"})


def run(client, job_id: int) -> dict:
    assert client.post(f"{BASE}/{job_id}/execute").status_code == 202
    return wait_for_job(client, job_id, {"completed", "completed_with_errors"})


def items_by_source(client, job_id: int) -> dict[str, dict]:
    return {i["source_path"]: i for i in client.get(f"{BASE}/{job_id}/items").json()}


def seed_dji(root: Path, folder: str = "") -> tuple[Path, Path]:
    base = root / folder if folder else root
    video = touch(base / "DJI_20240817_0001_D.MP4", b"video")
    lrf = touch(base / "DJI_20240817_0001_D.LRF", b"proxy")
    return video, lrf


# ── emparejamiento ─────────────────────────────────────────────────────────


def test_pair_takes_sidecars_to_their_video_only(tmp_path):
    video = tmp_path / "a" / "clip.MP4"
    lrf = tmp_path / "a" / "clip.lrf"
    elsewhere = tmp_path / "b" / "clip.LRF"  # otra carpeta: no es suyo
    orphan = tmp_path / "a" / "solo.LRF"  # sin vídeo al lado
    photo_twin = tmp_path / "a" / "foto.LRF"
    photo = tmp_path / "a" / "foto.jpg"  # una foto no tiene acompañantes
    paths = [video, lrf, elsewhere, orphan, photo_twin, photo]

    primary, companions = sidecars.pair(paths)

    assert primary == [video, elsewhere, orphan, photo_twin, photo]
    assert companions == {video: [lrf]}


# ── bandeja ────────────────────────────────────────────────────────────────


def test_inbox_hides_a_paired_lrf_and_marks_its_video(client):
    root = get_settings().input_dir
    seed_dji(root, "dron")
    touch(root / "suelto.LRF")

    body = client.get("/api/v1/input/files").json()
    assert body["total"] == 2
    by_path = {f["path"]: f for f in body["files"]}
    assert set(by_path) == {"dron/DJI_20240817_0001_D.MP4", "suelto.LRF"}
    assert by_path["dron/DJI_20240817_0001_D.MP4"]["sidecars"] == ["DJI_20240817_0001_D.LRF"]
    # sin su vídeo no acompaña a nada: un archivo más, desconocido
    assert by_path["suelto.LRF"]["sidecars"] == []
    assert by_path["suelto.LRF"]["kind"] == "unknown"

    summary = client.get("/api/v1/input/summary").json()
    assert (summary["total"], summary["video"], summary["unknown"]) == (2, 1, 1)


def test_probe_lists_the_sidecars(client):
    seed_dji(get_settings().input_dir)
    probe = client.get("/api/v1/input/probe", params={"path": "DJI_20240817_0001_D.MP4"}).json()
    assert probe["sidecars"] == ["DJI_20240817_0001_D.LRF"]


def test_deleting_a_video_deletes_its_sidecars(client):
    video, lrf = seed_dji(get_settings().input_dir)
    resp = client.delete("/api/v1/input/files", params={"path": "DJI_20240817_0001_D.MP4"})
    assert resp.status_code == 204
    assert not video.exists()
    assert not lrf.exists()


# ── planning y ejecución ───────────────────────────────────────────────────


def test_plan_puts_the_lrf_in_its_video_item(client):
    seed_dji(get_settings().input_dir)
    job = plan(client)
    assert job["total"] == 1
    items = items_by_source(client, job["id"])
    assert list(items) == ["DJI_20240817_0001_D.MP4"]
    assert items["DJI_20240817_0001_D.MP4"]["sidecars"] == ["DJI_20240817_0001_D.LRF"]


def test_moving_a_video_discards_its_lrf(client):
    root = get_settings().input_dir
    _, lrf = seed_dji(root)
    job = plan(client)
    run(client, job["id"])

    item = items_by_source(client, job["id"])["DJI_20240817_0001_D.MP4"]
    assert item["status"] == "done"
    assert item["error"] is None
    out = get_settings().output_dir
    assert (out / item["final_dest"]).read_bytes() == b"video"
    # no se guarda en ningún sitio, ni queda en la bandeja
    assert list(out.rglob("*.LRF")) == []
    assert not lrf.exists()
    assert client.get("/api/v1/input/files").json()["total"] == 0


def test_copy_mode_neither_copies_nor_touches_the_lrf(client):
    _, lrf = seed_dji(get_settings().input_dir)
    job = plan(client, transfer_mode="copy")
    run(client, job["id"])
    assert list(get_settings().output_dir.rglob("*.LRF")) == []
    assert lrf.read_bytes() == b"proxy"


def test_a_skipped_video_keeps_its_lrf_in_the_inbox(client):
    root = get_settings().input_dir
    _, lrf = seed_dji(root)
    first = plan(client)
    planned = items_by_source(client, first["id"])["DJI_20240817_0001_D.MP4"]["planned_dest"]
    client.delete(f"{BASE}/{first['id']}")
    touch(get_settings().output_dir / planned, b"otro video")

    job = plan(client, duplicate_strategy="skip")
    run(client, job["id"])

    assert items_by_source(client, job["id"])["DJI_20240817_0001_D.MP4"]["status"] == "skipped"
    assert lrf.is_file()
    files = client.get("/api/v1/input/files").json()["files"]
    assert files[0]["sidecars"] == ["DJI_20240817_0001_D.LRF"]


def test_an_identical_duplicate_also_discards_its_lrf(client):
    root = get_settings().input_dir
    video, lrf = seed_dji(root)
    first = plan(client)
    planned = items_by_source(client, first["id"])["DJI_20240817_0001_D.MP4"]["planned_dest"]
    client.delete(f"{BASE}/{first['id']}")
    dest = get_settings().output_dir / planned
    dest.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(video, dest)

    job = plan(client)
    run(client, job["id"])

    assert items_by_source(client, job["id"])["DJI_20240817_0001_D.MP4"]["status"] == "duplicate"
    assert not lrf.exists()
    assert list(get_settings().output_dir.rglob("*.LRF")) == []


def test_a_failed_discard_does_not_undo_its_video(client, monkeypatch):
    root = get_settings().input_dir
    _, lrf = seed_dji(root)
    job = plan(client)
    original_unlink = Path.unlink

    def refuse_lrf(self, *args, **kwargs):
        if self.suffix == ".LRF":
            raise PermissionError("solo lectura")
        return original_unlink(self, *args, **kwargs)

    monkeypatch.setattr(Path, "unlink", refuse_lrf)
    result = run(client, job["id"])

    item = items_by_source(client, job["id"])["DJI_20240817_0001_D.MP4"]
    assert item["status"] == "done"
    assert item["error"] == "sidecar_failed"
    assert (get_settings().output_dir / item["final_dest"]).is_file()
    assert lrf.is_file()
    assert (result["done"], result["errors"]) == (1, 0)


# ── subida ─────────────────────────────────────────────────────────────────


def test_an_lrf_upload_session_is_refused_before_any_byte(client):
    resp = client.post("/api/v1/uploads/session", json={"filename": "DJI_0001.lrf", "total_size": 3})
    assert resp.status_code == 422
    assert resp.json()["detail"] == "lrf_not_stored"
    assert list(get_settings().upload_tmp_dir.glob("*.part")) == []


def test_a_batch_with_an_lrf_stores_nothing(client):
    resp = client.post(
        "/api/v1/uploads",
        files=[
            ("files", ("DJI_0001.MP4", b"video", "video/mp4")),
            ("files", ("DJI_0001.LRF", b"proxy", "application/octet-stream")),
        ],
    )
    assert resp.status_code == 422
    assert resp.json()["detail"] == "lrf_not_stored"
    # ni el vídeo del mismo lote: nada en la bandeja (la .rg-tmp no cuenta)
    assert [p.name for p in get_settings().input_dir.iterdir() if not p.name.startswith(".")] == []
