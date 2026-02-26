# Testing Video Upload with Local MinIO

This guide walks you through testing the video upload feature using local MinIO storage.

## Quick Start

### 1. Start all services

```bash
# From project root
docker compose up -d

# Verify containers are running
docker compose ps
```

You should see:

- `capstone-db` (PostgreSQL)
- `capstone-pgadmin` (pgAdmin)
- `capstone-minio` (MinIO)

### 2. Setup MinIO bucket

```bash
cd backend
cp .env.example .env
uv sync
uv run python setup_minio.py
```

### 3. Create test data

Connect to PostgreSQL and create a developer user + game:

```bash
docker exec -it capstone-db psql -U capstone -d capstone
```

```sql
-- Create test developer user
INSERT INTO users (user_id, username, email, password_hash)
VALUES (
  '11111111-1111-1111-1111-111111111111',
  'testdev',
  'dev@test.com',
  'dummy-hash'
);

-- Assign Developer role (role_id=2)
INSERT INTO user_roles (user_id, role_id)
VALUES ('11111111-1111-1111-1111-111111111111', 2);

-- Create test game
INSERT INTO games (game_id, developer_id, title, description, platform, status)
VALUES (
  '22222222-2222-2222-2222-222222222222',
  '11111111-1111-1111-1111-111111111111',
  'Test Game',
  'A test game for clip uploads',
  'PC',
  'development'
);

-- Exit
\q
```

### 4. Start the backend

```bash
cd backend
uv run uvicorn main:app --reload
```

The API will be available at <http://localhost:8000>

### 5. Test via API (curl)

**Upload a test video:**

```bash
curl -X POST http://localhost:8000/videos/upload \
  -H "X-Developer-Id: 11111111-1111-1111-1111-111111111111" \
  -F "game_id=22222222-2222-2222-2222-222222222222" \
  -F "title=Test Gameplay Clip" \
  -F "file=@/home/ammar/capstone/PlaceHolderName/backend/test_video/test.mp4"
```

**Expected response (201):**

```json
{
  "clip_id": "uuid-here",
  "game_id": "22222222-2222-2222-2222-222222222222",
  "developer_id": "11111111-1111-1111-1111-111111111111",
  "title": "Test Gameplay Clip",
  "playback_url": "http://localhost:9000/gameplay-clips/clips/...",
  "file_size_bytes": 1234567,
  "duration_seconds": 45,
  "status": "active",
  "uploaded_at": "2026-02-26T..."
}
```

**List all clips:**

```bash
curl http://localhost:8000/videos \
  -H "X-Developer-Id: 11111111-1111-1111-1111-111111111111"
```

### 6. Test via Frontend

**Start the frontend:**

```bash
cd frontend
npm install
npm run dev
```

**Set localStorage credentials:**

Open <http://localhost:3000/developer/clips> and run in browser console:

```javascript
localStorage.setItem("developer_id", "11111111-1111-1111-1111-111111111111");
localStorage.setItem("game_id", "22222222-2222-2222-2222-222222222222");
```

Refresh the page — you should now see the upload interface.

**Upload flow:**

1. Click "New clip"
2. Drag-and-drop or browse for an MP4 file (<50 MB, <2 min)
3. Enter a title
4. Click "Upload clip"
5. Watch the progress bar
6. Success card appears with playback preview
7. Clip appears in "Your clips" list

### 7. Verify in MinIO Console

1. Open <http://localhost:9001>
2. Login: `minioadmin` / `minioadmin`
3. Navigate to "Object Browser" → `gameplay-clips` bucket
4. You should see `clips/<clip-id>/gameplay.mp4`
5. Click the file to download or get a shareable link

---

## Test Validation Errors

### File too large (>50 MB)

```bash
# Create a dummy 60MB file
dd if=/dev/zero of=large.mp4 bs=1M count=60

curl -X POST http://localhost:8000/videos/upload \
  -H "X-Developer-Id: 11111111-1111-1111-1111-111111111111" \
  -F "game_id=22222222-2222-2222-2222-222222222222" \
  -F "title=Large File" \
  -F "file=@large.mp4"
```

**Expected:** 413 Request Entity Too Large

### Wrong format

```bash
curl -X POST http://localhost:8000/videos/upload \
  -H "X-Developer-Id: 11111111-1111-1111-1111-111111111111" \
  -F "game_id=22222222-2222-2222-2222-222222222222" \
  -F "title=Wrong Format" \
  -F "file=@/path/to/file.avi"
```

**Expected:** 422 Unprocessable Entity (invalid format)

### Missing Developer role

```bash
curl -X POST http://localhost:8000/videos/upload \
  -H "X-Developer-Id: 99999999-9999-9999-9999-999999999999" \
  -F "game_id=22222222-2222-2222-2222-222222222222" \
  -F "title=Unauthorized" \
  -F "file=@/path/to/test.mp4"
```

**Expected:** 403 Forbidden

---

## Troubleshooting

**"Connection refused" to MinIO:**

```bash
docker compose ps
# If minio is not running:
docker compose up -d minio
```

**"Bucket does not exist":**

```bash
cd backend
uv run python setup_minio.py
```

**"ffprobe not found":**

Install ffmpeg (duration will be `null` without it):

```bash
# Ubuntu/Debian
sudo apt install ffmpeg

# macOS
brew install ffmpeg

# Verify
ffprobe -version
```

**Clean up test data:**

```bash
# Stop containers
docker compose down

# Remove volumes (⚠️ deletes all data)
docker compose down -v

# Restart fresh
docker compose up -d
cd backend
uv run python setup_minio.py
```

---

## API Documentation

Interactive docs available at:

- **Swagger UI:** <http://localhost:8000/docs>
- **ReDoc:** <http://localhost:8000/redoc>

You can test all endpoints directly from Swagger UI.
