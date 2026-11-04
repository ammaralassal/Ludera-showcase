# Ludera


# Team Members

| Name               | GitHub                                          | Seneca Email           | Role            |
| ------------------ | ----------------------------------------------- | ---------------------- | --------------- |
| Ammar Alassal      | [ammaralassal](https://github.com/ammaralassal) | aalassal@myseneca.ca   | Backend         |
| Thai Zyong Nguyen  | [jooohneth](https://github.com/jooohneth)       | tznguyen@myseneca.ca   | Project Manager |
| Alikhan Ongdassyn  | [Skylixx0](https://github.com/Skylixx0)         | aongdassyn@myseneca.ca | Frontend        |
| Assylzhan Nurgazin | [zhanNurgazin](https://github.com/zhanNurgazin) | anurgazin1@myseneca.ca | Database        |

## Project Description

**Ludera** is a curated platform designed to spotlight independent game developers by providing players with instant access to playable demos across mobile and desktop devices. Unlike Steam's massive catalog that can bury indie titles, we focus exclusively on showcasing emerging indie games through a streamlined, demo-first experience.

The platform empowers developers to build their audience before launch while giving players a low-commitment way to discover hidden gems. With features like developer profiles, community feedback tools, and cross-platform demo streaming, PlaceHolder bridges the gap between indie creators and their target audience, fostering a vibrant ecosystem where quality indie games gain the visibility they deserve without competing against AAA titles for attention.

**Key Differentiators:**

- Demo-focused discovery (play before you wishlist)
- Indie-exclusive curation to reduce noise
- Seamless cross-platform demo experience
- Direct developer-player engagement tools
- Lower platform fees to support independent creators

**Tech Stack**

- Frontend: React.js or Next.js (Web) or Flutter (Mobile) for the smooth vertical scroll UI.
- Backend: FastAPI
- Database: \* PostgreSQL: For user accounts, crowdfunding transactions, and game metadata.
- Neo4j (Optional/Advanced): A graph database to manage social connections and the recommendation engine. (NOT TENTATIVE)
- Video Infrastructure: AWS S3 for storage, coupled with AWS CloudFront (CDN) or Mux for optimized video delivery/transcoding.
- Payments: Stripe API for the crowdfunding/donation mechanism.

---

## Getting Started

### Prerequisites

- [Docker](https://docs.docker.com/get-docker/) (for database)
- [UV](https://docs.astral.sh/uv/) (for Python package management)
- [Node.js](https://nodejs.org/) (for frontend)

Install UV:
```bash
curl -LsSf https://astral.sh/uv/install.sh | sh
```

### 1. Start Local Services

From the project root:
```bash
docker compose up -d
```

This starts:
- **PostgreSQL** on `localhost:5432`
- **pgAdmin** on `localhost:5050`
- **MinIO** (local S3) on `localhost:9000` (API) and `localhost:9001` (Console)

#### Accessing pgAdmin
1. Open http://localhost:5050
2. Login: `admin@admin.com` / `admin`
3. Add a new server connection:
   - **Host**: `postgres`
   - **Port**: `5432`
   - **Username**: `capstone`
   - **Password**: `capstone`
   - **Database**: `capstone`

### 2. Configure Environment

```bash
cd backend
cp .env.example .env
```

Edit `.env` if needed (defaults work for local Docker setup).

Set `JWT_SECRET_KEY` to a long random value; it signs login tokens. Generate one with:

```bash
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

### 3. Setup MinIO (Local S3 Storage)

MinIO provides S3-compatible object storage for local development. Create the required bucket:

```bash
cd backend
uv run python setup_minio.py
```

This will:
- Create the `gameplay-clips` bucket in MinIO
- Output credentials and console URL

You can also access the MinIO web console:
- URL: <http://localhost:9001>
- Username: `minioadmin`
- Password: `minioadmin`

### 4. Start the Backend

```bash
cd backend
uv sync          # Creates venv and installs dependencies
uv run uvicorn main:app --reload
```

The API runs at <http://localhost:8000>

**On first startup, the backend will automatically:**

- Create all database tables (users, roles, games, user_roles, video_clips, etc.)
- Seed the `roles` table with default roles: Player, Developer, Admin
- Hash any old plain-text passwords (safe to run on every startup)
- Create the demo accounts below

#### Troubleshooting

If you see `Address already in use` error, kill the existing process:
```bash
lsof -ti:8000 | xargs kill -9
```

#### UV Quick Reference

| Task | Command |
|------|---------|
| Add a package | `uv add package-name` |
| Remove a package | `uv remove package-name` |
| Update lockfile | `uv lock` |
| Sync dependencies | `uv sync` |
| Run a command | `uv run <command>` |

### 4. Start the Frontend

```bash
cd frontend
pnpm install
pnpm run dev:electron
```

This starts Next.js on `localhost:3000` and opens an Electron window that loads the app.

#### Available Scripts

| Script | Command | Description |
|--------|---------|-------------|
| Dev (Electron) | `pnpm run dev:electron` | Runs Next.js + Electron together |
| Dev (Browser) | `pnpm run dev` | Runs Next.js only (open http://localhost:3000) |
| Build | `pnpm run build` | Builds Next.js for production |
| Package | `pnpm run dist:mac` / `dist:win` / `dist:linux` | Builds the installer for the current OS in `frontend/dist/` |
| Lint | `pnpm run lint` | Runs ESLint |
| Unit tests | `pnpm test` | Runs Vitest |
| E2E tests | `pnpm run test:e2e` | Runs Playwright against a running stack (see [End-to-end tests](#end-to-end-tests-playwright)) |

#### Desktop app (packaged demo build)

Classmates do **not** need Docker, UV, or pnpm to run the packaged app; they only need the `.dmg`/`.zip` and internet access to the demo backend.

**Build it** (maintainer, Node >= 20.19 / 22 / 24). Each installer must be built **on its own OS** (the bundled server contains platform-specific binaries):

| OS | Command | Output in `frontend/dist/` |
|----|---------|----------------------------|
| macOS | `pnpm run dist:mac` | `Ludera-<version>-mac-<arch>.dmg` + `.zip` |
| Windows | `pnpm run dist:win` | `Ludera-<version>-win-x64.exe` (NSIS installer) |
| Linux | `pnpm run dist:linux` | `Ludera-<version>-linux-x64.AppImage` + `.deb` |

```bash
cd frontend
pnpm install
NEXT_PUBLIC_API_URL=https://<demo-backend-url> pnpm run dist:mac      # macOS / Linux shell
# PowerShell: $env:NEXT_PUBLIC_API_URL="https://<demo-backend-url>"; pnpm run dist:win
```
`NEXT_PUBLIC_API_URL` is baked in at build time. The `dist:*` scripts stop with an error if it is missing, so a demo installer can't accidentally point at `localhost`. For a build against your own local backend, set `LUDERA_ALLOW_LOCAL_API=1` instead.

Share the `.dmg` (or `.zip`) from `frontend/dist/` with classmates, for example as a GitHub release asset or a shared-drive link. They don't need the repo.

**Install and run** (teammate):

*macOS*
1. Open `Ludera-<version>-mac-arm64.dmg` and drag **Ludera** to Applications (or unzip the `.zip`). The build is Apple Silicon only.
2. The build is unsigned, so macOS refuses the first launch ("Ludera is damaged" or "cannot be verified"). Open Terminal and run once:
   ```bash
   xattr -dr com.apple.quarantine /Applications/Ludera.app
   ```
   (or try to open Ludera, then go to System Settings > Privacy & Security and click **Open Anyway**).
3. Open Ludera from Applications. Closing the window keeps it running in the Dock; click the Dock icon to bring it back.

*Windows*: run the `.exe`. The installer is unsigned, so SmartScreen shows a warning: click **More info > Run anyway**.

*Linux*: `chmod +x Ludera-*.AppImage && ./Ludera-*.AppImage`, or `sudo apt install ./Ludera-*.deb`.

Needs internet to reach the demo backend. See [docs/desktop-packaging.md](docs/desktop-packaging.md) for design notes.

If nothing opens and you launch from a terminal, run `unset ELECTRON_RUN_AS_NODE` first.

#### Troubleshooting

If port 3000 is already in use:
```bash
lsof -ti:3000 | xargs kill -9
```

### Verify Everything Works

- **Database**: `docker compose ps` shows containers running
- **Backend**: <http://localhost:8000/health/db> returns `{"db_status": "connected"}`
- **MinIO**: <http://localhost:9001> shows the MinIO console
- **Frontend**: Electron window opens with the app

### Demo Accounts

The backend seeds these accounts on startup (local development only). Log in at <http://localhost:3000/login>.

| Email | Password | Role | Use it for |
| ----- | -------- | ---- | ---------- |
| `admin@ludera.dev` | `ludera123` | Admin | `/admin/moderation` (approve/reject games and clips) |
| `aurora@ludera.dev` | `ludera123` | Developer | Aurora Studio: create games, upload clips |
| `pixel@ludera.dev` | `ludera123` | Developer | Pixel Forge |
| `neon@ludera.dev` | `ludera123` | Developer | Neon Games |
| `ember@ludera.dev` | `ludera123` | Developer | Ember Works |
| `player@ludera.dev` | `ludera123` | Player | `demo_player`: personalized feed demo |

Anyone can create a player account at `/signup` (tick "I'm a game developer" to publish games).

### Authentication

- `POST /auth/register` and `POST /auth/login` return a JWT. The frontend sends it as `Authorization: Bearer <token>`.
- Protected routes take the user from the token only. IDs sent in headers, query strings, or the body are never trusted.
- Developer routes need the Developer role and admin routes need the Admin role (403 otherwise). A missing, expired, or invalid token returns 401.

---

## Running Tests

### Backend (pytest)

Backend tests use a separate throwaway database called `capstone_test`. Tests empty it before every test, so they never touch your dev data or Neon.

One-time setup (with Docker running):

```bash
docker compose up -d
docker exec capstone-db createdb -U capstone capstone_test
```

Run the tests:

```bash
cd backend
uv run pytest
```

Tests live in `backend/tests/` as `test_*.py`. Shared helpers (`make_user`, `make_game`, `make_clip`, `auth_headers`) are in `backend/tests/conftest.py`.

### Frontend (Vitest)

```bash
cd frontend
pnpm test
```

Tests live next to the code they test as `*.test.ts` / `*.test.tsx`. Backend calls are faked, so the backend does not need to be running.

### End-to-end tests (Playwright)

Four browser tests in `frontend/e2e/` drive the real app: Next.js, the FastAPI API, Postgres and MinIO.

| Spec | What it checks |
|------|----------------|
| `01-auth.spec.ts` | Sign up a fresh user, log out, log back in |
| `02-feed-playback.spec.ts` | A signed-in player opens the feed and a clip actually plays |
| `03-game-page.spec.ts` | A feed clip's title opens its game page with the game details |
| `04-developer-upload.spec.ts` | A developer uploads a clip (stored in MinIO) and sees it in their clip list |

Every test makes its own users, game and clip through the API, with unique names, so tests don't depend on each other or on seeded accounts. The clips use the small committed file `frontend/e2e/fixtures/test-clip.mp4` (VP9 in MP4, which Playwright's Chromium can play). The seeded admin (`admin@ludera.dev`) approves the test games and clips.

Use a **separate, throwaway database** (for example `capstone_e2e`), never your dev database or Neon. The API seeds it on startup. Each run adds a few users, games and clips, so drop and recreate it now and then.

1. Start Postgres and MinIO (`docker compose up -d`), then create the database and the bucket:

   ```bash
   docker exec capstone-db createdb -U capstone capstone_e2e
   cd backend && uv run python setup_minio.py
   ```

2. Start the API on the E2E database. Environment variables override `backend/.env`:

   ```bash
   cd backend
   DATABASE_URL=postgresql://capstone:capstone@localhost:5432/capstone_e2e \
     uv run uvicorn main:app --host 127.0.0.1 --port 8000
   ```

3. In another terminal, build and start the frontend against that API, then run the tests:

   ```bash
   cd frontend
   pnpm exec playwright install chromium   # once
   NEXT_PUBLIC_API_URL=http://127.0.0.1:8000 pnpm run build
   pnpm exec next start -H 127.0.0.1 -p 3000 &
   E2E_BASE_URL=http://127.0.0.1:3000 E2E_API_URL=http://127.0.0.1:8000 pnpm run test:e2e
   ```

`E2E_BASE_URL` and `E2E_API_URL` default to ports 3100 and 8100. Failed tests keep a trace in `frontend/test-results/`; open it with `pnpm exec playwright show-trace <path>/trace.zip`, or open the HTML report with `pnpm exec playwright show-report`. The key screenshot of each test is saved to `frontend/e2e-screenshots/`.

Vitest ignores `frontend/e2e/`, and Playwright only looks in `frontend/e2e/`.

### Continuous Integration

`.github/workflows/tests.yaml` runs on every pull request to `main`. It has three jobs: backend (pytest), frontend (Vitest), and E2E (Playwright). A pull request with failing tests shows a red ❌ and must be fixed before merging.

The E2E job starts Postgres 16 (service container, database `capstone_e2e`) and MinIO, creates the bucket, starts the API (which seeds the empty database), builds and starts Next.js, then runs Playwright. Whether the tests pass or fail, it then:

- writes a pass/fail summary to the run's summary page;
- uploads the HTML report, traces, screenshots and server logs as the `e2e-report` artifact;
- pushes the screenshots to the `ci-e2e-screenshots` branch (one folder per PR and run), and posts or updates one comment on the PR with the summary and the screenshots inline.

Don't merge or delete `ci-e2e-screenshots` by hand while PRs are open; old comments link to its images. To prune it, delete old `pr-*` folders.

---

## Switching to Neon (Production Database)

The backend can easily migrate from local Docker PostgreSQL to [Neon](https://neon.tech) (serverless PostgreSQL).

1. Sign up at [neon.tech](https://neon.tech) and create a project
2. Copy the connection string from the Neon dashboard
3. Update `backend/.env`:
   ```
   DATABASE_URL=postgresql://username:password@ep-xyz.us-east-1.aws.neon.tech/dbname?sslmode=require
   ```
4. Restart the backend - tables will be created automatically

No code changes required.

## Docs

- [Local video uploads](docs/local-video-uploads.md) explains how to upload a clip with local MinIO.
- [Desktop packaging](docs/desktop-packaging.md) explains how the Electron installers are built.
- [Discovery ranking](docs/recommendation-system.md) explains how the feed is ranked.
- [Game demos](docs/game-demos.md) explains which demo URLs play on the game page and the iframe limits.
- [Definition of Done](docs/team/definition-of-done.md) is the team checklist for finished work.
- [Working agreement](docs/team/working-agreement.md) is the team Scrum agreement.

Repository guidelines for agents are in [AGENTS.md](AGENTS.md).
