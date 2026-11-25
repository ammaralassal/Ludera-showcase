# Test a video upload on local MinIO

Use this when you want to upload an MP4 through the API or the developer clips page, against the MinIO service in `docker-compose.yml`.

## Start storage and the API

From the repo root, start PostgreSQL, pgAdmin, and MinIO.

```bash
docker compose up -d
docker compose ps
```

You should see `capstone-db`, `capstone-pgadmin`, and `capstone-minio`.

Create the backend env file, install dependencies, and create the bucket.

```bash
cd backend
cp .env.example .env
uv sync
uv run python setup_minio.py
```

Start the API. On startup it creates tables and seeds roles. Player is `1`, Developer is `2`, and Admin is `3`.

```bash
uv run uvicorn main:app --reload
```

The API listens at <http://localhost:8000>. Swagger UI is at <http://localhost:8000/docs>.

## Insert a developer and an approved game

Run this only after the API has started, so the tables and roles exist.

`POST /videos/upload` returns 403 unless the `X-Developer-Id` user has the Developer role and the game's `approval_status` is `approved`.

```bash
docker exec -it capstone-db psql -U capstone -d capstone
```

```sql
INSERT INTO users (user_id, username, email, password_hash)
VALUES (
	'11111111-1111-1111-1111-111111111111',
	'testdev',
	'dev@test.com',
	'dummy-hash'
);

INSERT INTO user_roles (user_id, role_id)
VALUES ('11111111-1111-1111-1111-111111111111', 2);

INSERT INTO games (
	game_id,
	developer_id,
	title,
	description,
	platform,
	status,
	approval_status
)
VALUES (
	'22222222-2222-2222-2222-222222222222',
	'11111111-1111-1111-1111-111111111111',
	'Test Game',
	'A test game for clip uploads',
	'PC',
	'development',
	'approved'
);
```

## Upload with curl

Point `file=@` at an MP4 on your machine.

```bash
curl -X POST http://localhost:8000/videos/upload \
	-H "X-Developer-Id: 11111111-1111-1111-1111-111111111111" \
	-F "game_id=22222222-2222-2222-2222-222222222222" \
	-F "title=Test Gameplay Clip" \
	-F "file=@./clip.mp4"
```

A successful upload returns 201. `status` is `pending_approval`. `playback_url` is a presigned URL, signed from the clip's `s3_key`. Every response that returns a clip signs a new one. Each link expires after `S3_PRESIGNED_URL_EXPIRY` seconds (default 3600), so a clip keeps playing however long ago it was uploaded.

List that developer's clips. The body is an `items` array plus `total`.

```bash
curl http://localhost:8000/videos \
	-H "X-Developer-Id: 11111111-1111-1111-1111-111111111111"
```

## Upload from the clips page

```bash
cd frontend
pnpm install
pnpm run dev
```

Open <http://localhost:3000/developer/clips>. If the page says **Access Restricted**, set both keys in the browser console, then reload.

```javascript
localStorage.setItem("developer_id", "11111111-1111-1111-1111-111111111111");
localStorage.setItem("game_id", "22222222-2222-2222-2222-222222222222");
```

Click **New clip**. Choose an MP4 under 50 MB and under 2 minutes. Enter a title. Click **Upload clip**. The clip appears under **Your clips** with a **Pending review** badge.

If **New clip** is missing, the game is not `approved`.

## Check the object in MinIO

Open <http://localhost:9001>. Sign in with username `minioadmin` and password `minioadmin`. Open the `gameplay-clips` bucket. The object key is `clips/<clip-id>/gameplay.mp4`.

## Expect these validation errors

A file over 50 MB returns 413 when the content type is `video/mp4` or `application/mp4` and the name ends in `.mp4`. The size check runs before the MP4 header check, so the bytes do not need a valid MP4 header.

```bash
dd if=/dev/zero of=large.mp4 bs=1M count=60

curl -X POST http://localhost:8000/videos/upload \
	-H "X-Developer-Id: 11111111-1111-1111-1111-111111111111" \
	-F "game_id=22222222-2222-2222-2222-222222222222" \
	-F "title=Large File" \
	-F "file=@large.mp4"
```

A file that is not `video/mp4` or does not end in `.mp4` returns 422. A valid UUID with no Developer role returns 403.

## Fix common failures

If MinIO refuses the connection, check `docker compose ps`. Start it with `docker compose up -d minio`.

If the bucket does not exist, run `uv run python setup_minio.py` from `backend/`.

If `ffprobe` is missing, the upload still succeeds and `duration_seconds` is null. The 2 minute limit is not applied until `ffprobe` is on `PATH`. On Debian or Ubuntu, run `sudo apt install ffmpeg`. On macOS, run `brew install ffmpeg`. Check with `ffprobe -version`.

To wipe local Postgres and MinIO data, stop the stack and delete the volumes, then create the bucket again.

```bash
docker compose down -v
docker compose up -d
cd backend
uv run python setup_minio.py
```

`docker compose down -v` deletes the Postgres and MinIO volumes.

## Limits

`backend/.env.example` sets `MAX_CLIP_SIZE_BYTES` to 52428800 (50 MB) and `MAX_CLIP_DURATION_SECONDS` to 120. The server checks the content type, the `.mp4` extension, the size, the MP4 header, and the duration.
