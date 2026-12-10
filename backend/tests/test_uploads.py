import asyncio
import os
import shutil
import time
from io import BytesIO

from fastapi import UploadFile

from app.config import get_settings
from app.services.uploads import STALE_SESSION_SECONDS, clean_stale_parts, store_upload


def post_files(client, *specs):
    """POST /uploads con specs (filename, content, content_type)."""
    files = [("files", (name, BytesIO(content), ctype)) for name, content, ctype in specs]
    return client.post("/api/v1/uploads", files=files)


def set_upload_strategy(client, value):
    """Ajusta `upload_duplicate_strategy` (el default de la app es `skip`)."""
    resp = client.put("/api/v1/settings", json={"upload_duplicate_strategy": value})
    assert resp.status_code == 200
    return resp


class FakeWS:
    """Cliente WS mínimo (el router ws real llega en la oleada 3)."""

    def __init__(self):
        self.sent: list[dict] = []

    async def send_json(self, data: dict) -> None:
        self.sent.append(data)


# ── POST /uploads: casos base ──────────────────────────────────────────────


def test_single_upload_lands_in_input_sanitized(client):
    # espacios repetidos y bordes: sanitize_filename los colapsa/recorta
    resp = post_files(client, ("  Foto   Playa.jpg ", b"contenido", "image/jpeg"))
    assert resp.status_code == 201
    assert resp.json() == [
        {
            "original_name": "  Foto   Playa.jpg ",
            "stored_name": "Foto Playa.jpg",
            "size_bytes": 9,
            "media_type": "photo",
            "status": "stored",
        }
    ]
    settings = get_settings()
    assert (settings.input_dir / "Foto Playa.jpg").read_bytes() == b"contenido"
    # cero .part huérfanos tras finalizar
    assert list(settings.upload_tmp_dir.glob("*.part")) == []


def test_hostile_filenames_no_traversal(client):
    resp = post_files(
        client,
        ("../../evil.jpg", b"x", "image/jpeg"),
        ("/etc/passwd", b"y", "application/octet-stream"),
    )
    assert resp.status_code == 201
    assert [r["stored_name"] for r in resp.json()] == ["evil.jpg", "passwd"]
    root = get_settings().input_dir
    assert (root / "evil.jpg").is_file()
    assert (root / "passwd").is_file()
    # nada escapó del input dir
    assert not (root.parent / "evil.jpg").exists()
    assert (root.parent / "etc") not in root.parent.iterdir()


def test_batch_of_three_and_media_type_classification(client):
    resp = post_files(
        client,
        ("a.jpg", b"1", "image/jpeg"),
        ("b.mp4", b"2", "video/mp4"),
        ("c.txt", b"3", "text/plain"),
    )
    assert resp.status_code == 201
    body = resp.json()
    assert len(body) == 3
    assert [r["media_type"] for r in body] == ["photo", "video", "unknown"]
    assert [r["stored_name"] for r in body] == ["a.jpg", "b.mp4", "c.txt"]


# ── colisiones ─────────────────────────────────────────────────────────────


def test_collision_appends_counter(client):
    set_upload_strategy(client, "rename")
    for expected in ("photo.jpg", "photo (1).jpg", "photo (2).jpg"):
        resp = post_files(client, ("photo.jpg", b"data", "image/jpeg"))
        assert resp.status_code == 201
        assert resp.json()[0]["stored_name"] == expected
        assert resp.json()[0]["status"] == "stored"
    stored = sorted(p.name for p in get_settings().input_dir.iterdir() if p.is_file())
    assert stored == ["photo (1).jpg", "photo (2).jpg", "photo.jpg"]


def test_collision_skipped_by_default(client):
    # `skip` es el default: re-subir el mismo nombre NO crea "photo (1).jpg"
    first = post_files(client, ("photo.jpg", b"original", "image/jpeg"))
    assert first.json()[0]["status"] == "stored"

    resp = post_files(client, ("photo.jpg", b"otra cosa distinta", "image/jpeg"))
    assert resp.status_code == 201
    assert resp.json() == [
        {
            "original_name": "photo.jpg",
            "stored_name": "photo.jpg",
            # tamaño del archivo que YA estaba (los bytes subidos se descartan)
            "size_bytes": 8,
            "media_type": "photo",
            "status": "skipped",
        }
    ]
    input_dir = get_settings().input_dir
    # ni copia renombrada ni contenido pisado, y cero .part huérfanos
    assert [p.name for p in input_dir.iterdir() if p.is_file()] == ["photo.jpg"]
    assert (input_dir / "photo.jpg").read_bytes() == b"original"
    assert list(get_settings().upload_tmp_dir.glob("*.part")) == []


def test_skipped_batch_does_not_broadcast_input_changed(app, client):
    post_files(client, ("photo.jpg", b"original", "image/jpeg"))
    fake = FakeWS()
    app.state.broadcaster.add(fake)
    # el lote entero se salta: el input no cambió, así que no se emite nada
    resp = post_files(client, ("photo.jpg", b"otra", "image/jpeg"))
    assert resp.json()[0]["status"] == "skipped"
    assert fake.sent == []


async def test_parallel_same_name_uploads_do_not_clobber(media_dirs):
    settings = get_settings()

    def mk(i: int) -> UploadFile:
        return UploadFile(BytesIO(f"contenido-{i}".encode()), filename="photo.jpg")

    results = await asyncio.gather(
        *(store_upload(mk(i), settings, "rename") for i in range(5))
    )
    names = [r.stored_name for r in results]
    # todos distintos: nadie pisó a nadie
    assert len(set(names)) == 5
    assert sorted(names) == [
        "photo (1).jpg",
        "photo (2).jpg",
        "photo (3).jpg",
        "photo (4).jpg",
        "photo.jpg",
    ]
    # y cada archivo conserva su contenido íntegro
    contents = sorted((settings.input_dir / n).read_bytes() for n in names)
    assert contents == sorted(f"contenido-{i}".encode() for i in range(5))
    assert list(settings.upload_tmp_dir.glob("*.part")) == []


# ── límite de tamaño ───────────────────────────────────────────────────────


def test_oversize_upload_413_no_leftovers(client, monkeypatch):
    settings = get_settings()
    # get_settings está lru_cacheado y el env se fijó antes de importar la app:
    # se parchea el atributo del objeto vivo (monkeypatch lo restaura al salir)
    monkeypatch.setattr(settings, "max_upload_mb", 1)
    # 2 MiB con límite de 1 MiB: el corte ocurre A MITAD de stream (chunk 2)
    resp = post_files(client, ("grande.mp4", b"\0" * (2 * 1024 * 1024), "video/mp4"))
    assert resp.status_code == 413
    assert resp.json()["detail"] == "file_too_large"
    # ni .part huérfano ni archivo final
    assert list(settings.upload_tmp_dir.glob("*.part")) == []
    assert not (settings.input_dir / "grande.mp4").exists()


# ── validaciones de la request ─────────────────────────────────────────────


def test_no_files_rejected(client):
    resp = client.post("/api/v1/uploads")
    assert resp.status_code == 422
    assert resp.json()["detail"] == "no_files"


def test_more_than_50_files_rejected(client):
    specs = [(f"f{i}.jpg", b"x", "image/jpeg") for i in range(51)]
    resp = post_files(client, *specs)
    assert resp.status_code == 422
    assert resp.json()["detail"] == "too_many_files"
    # nada llegó a escribirse
    assert list(get_settings().input_dir.glob("*.jpg")) == []


# ── clean_stale_parts ──────────────────────────────────────────────────────


def test_clean_stale_parts_removes_what_no_upload_can_resume(media_dirs):
    settings = get_settings()
    tmp = settings.upload_tmp_dir
    tmp.mkdir(parents=True, exist_ok=True)
    # store_upload cortado a mitad: su .part nunca tiene .meta
    (tmp / "un-solo-envio.part").write_bytes(b"x")
    # sesión finalizada o abierta a medias: .meta sin .part
    (tmp / "sin-datos.meta").write_text("{}")
    # solo se barren *.part/*.meta: cualquier otra cosa se respeta
    (tmp / "ajeno.txt").write_bytes(b"z")
    clean_stale_parts(settings)
    assert sorted(path.name for path in tmp.iterdir()) == ["ajeno.txt"]


def test_clean_stale_parts_sweeps_sessions_abandoned_long_ago(media_dirs):
    settings = get_settings()
    tmp = settings.upload_tmp_dir
    tmp.mkdir(parents=True, exist_ok=True)
    (tmp / "vieja.part").write_bytes(b"x")
    (tmp / "vieja.meta").write_text("{}")
    old = time.time() - STALE_SESSION_SECONDS - 60
    for path in tmp.glob("vieja.*"):
        os.utime(path, (old, old))
    clean_stale_parts(settings)
    assert list(tmp.glob("vieja.*")) == []


def test_clean_stale_parts_survives_missing_dir(media_dirs):
    settings = get_settings()
    # ni siquiera existe input_dir: no debe lanzar y deja el tmp creado
    shutil.rmtree(settings.input_dir, ignore_errors=True)
    clean_stale_parts(settings)
    assert settings.upload_tmp_dir.is_dir()


# ── broadcast input-changed ────────────────────────────────────────────────


def test_upload_broadcasts_input_changed(app, client):
    fake = FakeWS()
    app.state.broadcaster.add(fake)
    resp = post_files(
        client,
        ("a.jpg", b"x", "image/jpeg"),
        ("b.txt", b"y", "text/plain"),
    )
    assert resp.status_code == 201
    # un único evento por batch, con los contadores frescos del input
    events = [e for e in fake.sent if e["type"] == "input-changed"]
    assert events == [
        {
            "type": "input-changed",
            "data": {"counts": {"total": 2, "photo": 1, "video": 0, "unknown": 1}},
        }
    ]
    assert len(fake.sent) == 1
    # y queda apuntado en el ring de replay para el state-sync
    assert events[0] in app.state.broadcaster.events


# ── subida por trozos, reanudable ────────────────────────────────────────────

CHUNK = "/api/v1/uploads/session"


def _put_chunk(client, upload_id, offset, data):
    return client.put(
        f"{CHUNK}/{upload_id}",
        content=data,
        headers={"X-Chunk-Offset": str(offset)},
    )


def test_chunked_upload_survives_a_server_restart(client):
    # un despliegue reemplaza el pod a mitad de subida: el arranque nuevo no
    # debe tirar los bytes ya recibidos, el cliente sigue desde donde iba
    body = b"B" * 5000
    uid = client.post(CHUNK, json={"filename": "reinicio.bin", "total_size": 5000}).json()[
        "upload_id"
    ]
    assert _put_chunk(client, uid, 0, body[:3000]).status_code == 200

    clean_stale_parts(get_settings())

    assert client.get(f"{CHUNK}/{uid}").json()["received"] == 3000
    assert _put_chunk(client, uid, 3000, body[3000:]).json()["received"] == 5000
    done = client.post(f"{CHUNK}/{uid}/complete")
    assert done.status_code == 201
    assert (get_settings().input_dir / "reinicio.bin").read_bytes() == body


def test_chunked_upload_full_flow(client):
    body = b"A" * 5000
    sess = client.post(CHUNK, json={"filename": "grande.bin", "total_size": len(body)})
    assert sess.status_code == 201
    uid = sess.json()["upload_id"]
    assert sess.json() == {"upload_id": uid, "received": 0, "total_size": 5000}
    # tres trozos de 2000/2000/1000
    for off, size in [(0, 2000), (2000, 2000), (4000, 1000)]:
        r = _put_chunk(client, uid, off, body[off : off + size])
        assert r.status_code == 200
        assert r.json()["received"] == off + size
    # estado reanudable
    assert client.get(f"{CHUNK}/{uid}").json() == {
        "upload_id": uid,
        "received": 5000,
        "total_size": 5000,
    }
    done = client.post(f"{CHUNK}/{uid}/complete")
    assert done.status_code == 201
    assert done.json()["stored_name"] == "grande.bin"
    assert done.json()["size_bytes"] == 5000
    landed = get_settings().input_dir / "grande.bin"
    assert landed.read_bytes() == body


def test_chunk_retry_is_idempotent(client):
    body = b"0123456789" * 100  # 1000 bytes
    uid = client.post(CHUNK, json={"filename": "a.bin", "total_size": 1000}).json()["upload_id"]
    _put_chunk(client, uid, 0, body[:600])
    # retry del MISMO offset (el ack se perdió): trunca a 400 y reescribe
    r = _put_chunk(client, uid, 400, body[400:1000])
    assert r.status_code == 200
    assert r.json()["received"] == 1000
    client.post(f"{CHUNK}/{uid}/complete")
    assert (get_settings().input_dir / "a.bin").read_bytes() == body


def test_chunk_out_of_order_returns_received(client):
    uid = client.post(CHUNK, json={"filename": "a.bin", "total_size": 1000}).json()["upload_id"]
    _put_chunk(client, uid, 0, b"x" * 500)
    # hueco: offset 800 con solo 500 recibidos
    r = _put_chunk(client, uid, 800, b"y" * 100)
    assert r.status_code == 409
    assert r.json()["detail"] == {"slug": "chunk_out_of_order", "received": 500}


def test_chunk_session_not_found(client):
    import uuid

    missing = uuid.uuid4().hex
    assert client.get(f"{CHUNK}/{missing}").status_code == 404
    assert _put_chunk(client, missing, 0, b"x").status_code == 404
    assert client.post(f"{CHUNK}/{missing}/complete").status_code == 404
    # id no-uuid tampoco revienta: 404
    assert client.get(f"{CHUNK}/../etc").status_code in (404, 400)


def test_chunk_session_too_large(client):
    max_mb = get_settings().max_upload_mb
    resp = client.post(CHUNK, json={"filename": "x.bin", "total_size": (max_mb * 1024 * 1024) + 1})
    assert resp.status_code == 413
    assert resp.json()["detail"] == "file_too_large"


def test_chunk_overflow_aborts_session(client, monkeypatch):
    monkeypatch.setattr(get_settings(), "max_upload_mb", 1)
    uid = client.post(CHUNK, json={"filename": "a.bin", "total_size": 500}).json()["upload_id"]
    # se declara 500 pero se manda más → 413 y la sesión se aborta
    r = _put_chunk(client, uid, 0, b"z" * 900)
    assert r.status_code == 413
    assert client.get(f"{CHUNK}/{uid}").status_code == 404


def test_complete_incomplete_returns_received(client):
    uid = client.post(CHUNK, json={"filename": "a.bin", "total_size": 1000}).json()["upload_id"]
    _put_chunk(client, uid, 0, b"x" * 400)
    r = client.post(f"{CHUNK}/{uid}/complete")
    assert r.status_code == 409
    assert r.json()["detail"] == {"slug": "upload_incomplete", "received": 400}


def test_chunk_collision_and_delete(client):
    set_upload_strategy(client, "rename")
    (get_settings().input_dir / "a.bin").write_bytes(b"previo")
    uid = client.post(CHUNK, json={"filename": "a.bin", "total_size": 3}).json()["upload_id"]
    _put_chunk(client, uid, 0, b"new")
    done = client.post(f"{CHUNK}/{uid}/complete")
    assert done.json()["stored_name"] == "a (1).bin"
    # DELETE de una sesión (aborto) es idempotente
    uid2 = client.post(CHUNK, json={"filename": "b.bin", "total_size": 3}).json()["upload_id"]
    assert client.delete(f"{CHUNK}/{uid2}").status_code == 204
    assert client.get(f"{CHUNK}/{uid2}").status_code == 404


# ── skip de duplicados en la subida por trozos ───────────────────────────────


def test_chunk_session_rejected_when_name_exists(client):
    """Con `skip` (default) el 409 llega al ABRIR la sesión: los GB no viajan."""
    (get_settings().input_dir / "a.bin").write_bytes(b"previo")
    resp = client.post(CHUNK, json={"filename": "a.bin", "total_size": 3})
    assert resp.status_code == 409
    assert resp.json()["detail"] == "file_exists"
    # ni sesión ni .part: no se ha reservado nada
    assert list(get_settings().upload_tmp_dir.glob("*.part")) == []
    assert (get_settings().input_dir / "a.bin").read_bytes() == b"previo"


def test_chunk_session_skip_uses_the_sanitized_name(client):
    # el nombre se compara ya saneado: "  a.bin " aterrizaría como "a.bin"
    (get_settings().input_dir / "a.bin").write_bytes(b"previo")
    resp = client.post(CHUNK, json={"filename": "  a.bin ", "total_size": 3})
    assert resp.status_code == 409


def test_chunk_complete_skips_when_the_name_appears_mid_upload(client, app):
    """El enforcement REAL está en complete: si el nombre aparece mientras
    la subida iba por sus trozos, los bytes se descartan."""
    session = client.post(CHUNK, json={"filename": "a.bin", "total_size": 3})
    uid = session.json()["upload_id"]
    _put_chunk(client, uid, 0, b"new")
    # otra subida (u otro proceso) gana la carrera
    (get_settings().input_dir / "a.bin").write_bytes(b"previo")

    fake = FakeWS()
    app.state.broadcaster.add(fake)
    done = client.post(f"{CHUNK}/{uid}/complete")
    assert done.status_code == 201
    assert done.json()["status"] == "skipped"
    assert done.json()["stored_name"] == "a.bin"
    assert (get_settings().input_dir / "a.bin").read_bytes() == b"previo"
    # la sesión se limpia entera (nada de .part de varios GB colgando) y el
    # input no cambió, así que tampoco se emite input-changed
    tmp = get_settings().upload_tmp_dir
    assert list(tmp.glob("*.part")) == list(tmp.glob("*.meta")) == []
    assert fake.sent == []


# ── subidas interrumpidas ──────────────────────────────────────────────────


def test_an_interrupted_upload_never_blocks_the_next_one(client):
    """Una subida cortada a mitad deja sus bytes en .rg-tmp, nunca un archivo
    con el nombre final en la bandeja: la siguiente subida de ese nombre no se
    salta (ni con `skip`) y llega entera."""
    sess = client.post(CHUNK, json={"filename": "VID_0001.mp4", "total_size": 10}).json()
    assert _put_chunk(client, sess["upload_id"], 0, b"12345").status_code == 200
    # ... y el cliente desaparece: en la bandeja no hay nada con ese nombre
    assert client.get("/api/v1/input/files").json()["total"] == 0

    again = client.post(CHUNK, json={"filename": "VID_0001.mp4", "total_size": 10})
    assert again.status_code == 201
    uid = again.json()["upload_id"]
    assert _put_chunk(client, uid, 0, b"0123456789").status_code == 200
    assert client.post(f"{CHUNK}/{uid}/complete").status_code == 201
    assert (get_settings().input_dir / "VID_0001.mp4").read_bytes() == b"0123456789"


def test_sessions_nobody_touched_in_a_day_are_swept(client):
    import os
    import time

    from app.services import uploads as uploads_service

    tmp = get_settings().upload_tmp_dir
    old = client.post(CHUNK, json={"filename": "viejo.mp4", "total_size": 10}).json()["upload_id"]
    _put_chunk(client, old, 0, b"12345")
    fresh = client.post(CHUNK, json={"filename": "nuevo.mp4", "total_size": 10}).json()["upload_id"]
    _put_chunk(client, fresh, 0, b"12345")
    day_ago = time.time() - uploads_service.STALE_SESSION_SECONDS - 60
    for suffix in (".part", ".meta"):
        os.utime(tmp / f"{old}{suffix}", (day_ago, day_ago))

    # abrir otra sesión barre las abandonadas
    client.post(CHUNK, json={"filename": "otro.mp4", "total_size": 3})
    assert not (tmp / f"{old}.part").exists()
    assert not (tmp / f"{old}.meta").exists()
    # el cliente que vuelva tarde recibe 404 y abre otra; la reciente sigue
    assert client.get(f"{CHUNK}/{old}").status_code == 404
    assert client.get(f"{CHUNK}/{fresh}").json()["received"] == 5
