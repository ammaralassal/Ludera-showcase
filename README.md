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
| Lint | `pnpm run lint` | Runs ESLint |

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

### Continuous Integration

`.github/workflows/tests.yaml` runs both test suites automatically on every pull request to `main`. A pull request with failing tests shows a red ❌ and must be fixed before merging.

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
