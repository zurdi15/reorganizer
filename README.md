<p align="center">
  <img src="docs/assets/logo.svg" width="96" alt="Reorganizer logo" />
</p>

<h1 align="center">Reorganizer</h1>

<p align="center">
  Organize your photos and videos in your own structure.
</p>

<p align="center">
  <a href="https://github.com/zurdi15/reorganizer/actions/workflows/ci.yml"><img src="https://github.com/zurdi15/reorganizer/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI" /></a>
  <a href="https://github.com/zurdi15/reorganizer/tags"><img src="https://img.shields.io/github/v/tag/zurdi15/reorganizer?sort=semver&amp;label=release&amp;color=orange" alt="Release" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/zurdi15/reorganizer" alt="License" /></a>
</p>

Reorganizer is a self-hosted web frontend to organize photos and videos. You upload files (from your phone or browser), choose a destination folder, and Reorganizer classifies and moves them into a folder structure under your library — designed so [Immich](https://immich.app) can scan it as an **external library** while keeping your on-disk structure. It ships as a single Docker image (FastAPI + SQLite + a Vue PWA).

## Features

- **Installable PWA** — Android and iOS: multi-select uploads from the gallery with per-file progress. 100% responsive, mobile-first.
- **Large resumable uploads** — files of multiple GB are chunked on the client and uploaded in parts; a network drop or your phone going to the background does not kill the upload — it resumes from the last confirmed chunk once the connection is back. If the app is closed mid-upload, it lists what did not finish and, when you add those files again, each one picks up where it left off. The browser only keeps each upload's details, never the file itself: nothing is copied into your phone's storage. Half-uploaded parts nobody comes back for are swept from the server after a day. Small chunks avoid reverse proxy/ingress size limits.
- **No duplicate uploads** — if the file already exists in the inbox by name, it is skipped (by default) instead of being saved as `photo (1).jpg` — and its bytes are not uploaded. Configurable in Settings (skip / rename).
- **Free destination path** — `2025/08/croatia`, `2025/diary`, whatever you want. EXIF suggests year/month for the batch; you compose the path with autocompletion from the existing tree. No structure is ever forced.
- **Configurable classification rules** — an editor in Settings: by type, orientation, filename pattern, or camera. By default it reproduces `photo/` + `video/{horizontal|vertical}/{phone|drone/mini3}` with fixed DJI detection (works with `DJI_0001.MP4` and camera metadata).
- **DJI `.LRF` files are never stored** — the low-resolution proxy that DJI cameras (Avata, Osmo, Mini…) record next to each `.MP4` is left out of uploads before a byte travels (the server refuses it too). One that reaches the inbox another way (Samba, SSH) is paired with its video by name: it does not appear as a file of its own (the video shows a clip with `LRF`), and organizing in move mode deletes it along with the video. An `.LRF` without its video beside it is just another unclassified file, left for you to decide. Those organized before this live on in the library: **Settings → Tools** finds them and deletes the ones next to their video (and, if you tick it, the loose ones too).
- **One guided flow** — upload, pick the destination, review the plan, organize: four steps on one screen, with the actions always within thumb's reach.
- **Always dry-run first** — first it plans (reading EXIF/ffprobe for each file) and you can see the full plan — duplicate warnings and files without a rule (`_unknown/`) — before executing.
- **Persistent jobs** — SQLite-backed history with per-file result, cancellation, recovery after restart, live progress over WebSocket.
- **Smart duplicate handling** — if the destination already has an identical file (hash), move mode removes it from input; if it differs, you choose the strategy (rename / skip / overwrite): a default in Settings, changeable for a single run.
- **Single sign-on** — optional login through any OpenID Connect provider.
- **Immich** — when a job finishes, it triggers scanning of your external library through the API (URL + API key in Settings, with connection test and library selector).

## Screenshots

<p align="center">
  <img src="docs/screenshots/inbox.png" alt="Inbox: the photos and videos waiting to be organized" width="100%" />
</p>

<table align="center">
  <tr>
    <td align="center"><img src="docs/screenshots/mobile-inbox.png" alt="Upload: the inbox with photos and videos from the phone" width="240" /><br /><sub>Upload</sub></td>
    <td align="center"><img src="docs/screenshots/mobile-review.png" alt="Dry run: where every file will go, before anything moves" width="240" /><br /><sub>Dry run</sub></td>
    <td align="center"><img src="docs/screenshots/mobile-done.png" alt="Result: the job's log, file by file" width="240" /><br /><sub>Result</sub></td>
  </tr>
</table>

<details>
  <summary>More screenshots</summary>
  <br />

<table align="center">
  <tr>
    <td align="center" width="50%"><img src="docs/screenshots/review.png" alt="Dry run on a desktop" /><br /><sub>Dry run</sub></td>
    <td align="center" width="50%"><img src="docs/screenshots/history.png" alt="Job history with per-file results" /><br /><sub>History</sub></td>
  </tr>
</table>

<table align="center">
  <tr>
    <td align="center"><img src="docs/screenshots/mobile-destination.png" alt="Destination: browse the library and pick a folder" width="240" /><br /><sub>Destination</sub></td>
    <td align="center"><img src="docs/screenshots/mobile-history.png" alt="Job history on a phone" width="240" /><br /><sub>History</sub></td>
  </tr>
</table>

</details>

## Quick start

```yaml
services:
  reorganizer:
    image: ghcr.io/zurdi15/reorganizer:latest
    ports: ["8000:8000"]
    environment:
      PUID: 1000   # owner uid of your media folders
      PGID: 1000
    volumes:
      - ./data:/data                       # DB + thumbnail cache
      - /path/to/uploads:/input            # input tray
      - /path/to/library:/output           # your library (the one Immich scans)
    restart: unless-stopped
```

```
docker compose up -d
```

Open `http://localhost:8000`. There is nothing to set up on first run, and no login unless you [configure one](#reverse-proxy--authentication). The commented compose file is [docker-compose.example.yml](docker-compose.example.yml).

## Configuration

All settings are environment variables with the `RG_` prefix (`PUID`/`PGID` are read by the container entrypoint).

| Variable | Default | Description |
|---|---|---|
| `RG_DATA_DIR` | `/data` | SQLite + thumbnails |
| `RG_INPUT_DIR` | `/input` | Input tray |
| `RG_OUTPUT_DIR` | `/output` | Destination library |
| `RG_MAX_UPLOAD_MB` | `10240` | Per-uploaded-file limit (10 GiB) |
| `RG_OIDC_ISSUER` | — | OpenID Connect issuer URL. Setting it turns on sign-in, and the four variables below become mandatory (the app refuses to start without them) |
| `RG_OIDC_CLIENT_ID` | — | Confidential client with PKCE S256 and redirect URI `<RG_PUBLIC_URL>/api/v1/auth/callback` |
| `RG_OIDC_CLIENT_SECRET` | — | Client secret |
| `RG_PUBLIC_URL` | — | External URL of the app |
| `RG_OIDC_LOGOUT_URL` | — | Where to go after signing out to also end the provider's session (for Authelia, `https://<authelia>/logout?rd=<RG_PUBLIC_URL>`) |
| `RG_SESSION_SECRET` | — | Long random string that signs the session cookie |
| `RG_SESSION_TTL_DAYS` | `30` | Session lifetime |
| `RG_SERVE_STATIC` | `true` | Serve the SPA (disable only in dev) |
| `PUID` / `PGID` | `1000` | Effective process owner (Docker only) |

Immich settings, upload-duplicate behavior, and organizer transfer/duplicate defaults are stored in the database and edited from **Settings** in the app.

### Data

`/data` holds the SQLite database and the thumbnail cache; `/input` and `/output` are your own folders. The container starts as root only to align the internal user with `PUID/PGID`, then drops privileges (`gosu`) before running the app. It never runs `chown` on `/input` or `/output`: set `PUID/PGID` to the real owner of your folders. Pure non-root alternative: `user: "1000:1000"` in compose (then `/data` must be writable by that uid in advance).

### Reverse proxy & authentication

Sign-in is optional and goes through **OpenID Connect** (Authelia, Authentik, Keycloak…): set the `RG_OIDC_*` variables above and every API call and the WebSocket require a session; any user your provider authenticates gets in. Without them Reorganizer **has no login**: anyone who can reach the port can view and move your files, so expose it only on LAN/VPN (Tailscale, WireGuard) or behind a reverse proxy with authentication. If you use a proxy, it needs **WebSocket upgrade** support for `/api/v1/ws`. Large uploads use chunks (small requests), so you do not need to raise body size limits; only if you also use single-POST upload (`POST /uploads`, for curl/scripts), then consider:

```nginx
client_max_body_size 0;          # or >= RG_MAX_UPLOAD_MB (single POST only)
proxy_request_buffering off;
```

## Immich

1. In Immich, create an **external library** pointing to the same path you mount at `/output`.
2. Generate an API key for an **administrator** user (the scan endpoint requires it).
3. In Reorganizer → Settings → Immich: URL, API key, "Test connection", and select the library. With the toggle enabled, each completed job triggers scanning.

## Development

Requirements: [uv](https://docs.astral.sh/uv/), Node 22+ and `ffmpeg` (ffprobe) in PATH.

```bash
./dev.sh         # backend :8000 + frontend :5173, both with hot reload
./dev.sh back    # backend only (creates ./data/{input,output})
./dev.sh front   # frontend only
```

```
backend/    FastAPI · SQLAlchemy 2 · Alembic · SQLite
frontend/   Vue 3 · Vite 7 · TypeScript · Tailwind 4 · [Audhumla](https://github.com/zurdi15/audhumla) (shared UI library, reorganizer theme)
Dockerfile  multi-stage: frontend build → python runtime
```

Use the app at `http://localhost:5173`; the API and its docs live at `http://localhost:8000/api/docs`. Tests: `cd backend && uv run pytest` · `cd frontend && npm test` (`npm run build` includes the token guards).

## License

MIT — see [LICENSE](LICENSE).
