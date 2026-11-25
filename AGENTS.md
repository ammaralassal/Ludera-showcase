# Repository guidelines

Ludera is a demo-first platform for indie games. Players discover games through short video clips, play demos, follow developers, and support creators. The same app runs in the browser and in Electron.

Human setup and design notes live in `README.md` and `docs/`. This file is the guide for agents working in the repo.

## Project structure

This repo is split into `backend/` and `frontend/`. The FastAPI API lives in `backend/`, with routes in `backend/routers/`, SQLAlchemy models in `backend/models/`, schemas in `backend/schemas/`, DB setup in `backend/db/`, and storage and video helpers in `backend/services/`. The Next.js app lives in `frontend/app/`. Shared UI lives in `frontend/components/` and `frontend/app/components/`. Client helpers live in `frontend/lib/`. Electron entry files live in `frontend/electron/`. Local infrastructure is defined in `docker-compose.yml`.

## Commands

Start local services from the repo root with `docker compose up -d`. `docker compose ps` shows status. `docker compose down` stops the containers.

- `cd backend && uv sync` installs Python dependencies.
- `cd backend && uv add <package>` adds a dependency.
- `cd backend && uv run uvicorn main:app --reload` runs the API on `localhost:8000`.
- `cd backend && uv run python setup_minio.py` creates the local MinIO bucket.
- `cd frontend && pnpm install` installs frontend dependencies.
- `cd frontend && pnpm run dev` runs Next.js on `localhost:3000`.
- `cd frontend && pnpm run dev:electron` runs Next.js and Electron together. The script uses `concurrently` and `wait-on`. In dev, `frontend/electron/main.js` loads `http://localhost:3000`.
- `cd frontend && pnpm run build` is the production build.
- `cd frontend && pnpm run lint` runs Next.js ESLint.

Check the stack with `docker compose ps`, <http://localhost:8000/health/db>, and <http://localhost:3000>. A local upload walkthrough is in `docs/local-video-uploads.md`.

## Architecture

`backend/main.py` is the FastAPI entry point. Its lifespan handler creates tables, runs the idempotent SQL in `backend/db/migrations.py`, and seeds roles. Player is `1`, Developer is `2`, and Admin is `3`. Import every model in `main.py` so `Base.metadata` sees it.

`backend/db/database.py` builds the SQLAlchemy engine and session from `DATABASE_URL`. `backend/db/base.py` holds the declarative base. `backend/db/deps.py` exposes `get_db`. Users, games, and clips use UUID primary keys. Schemas in `backend/schemas/` are Pydantic v2.

Routers included from `main.py` are `videos`, `profiles`, `user_profiles`, `users`, `games`, `homepage`, `follows`, `posts`, `comments`, `admin`, and `donations`.

The frontend uses the Next.js App Router and the `@/*` path alias. Styling is Tailwind CSS v4 through `@tailwindcss/postcss`, plus the custom properties in `frontend/app/globals.css` (`--bg-primary`, `--accent-primary`, and the `.btn`, `.btn-primary`, `.btn-secondary`, and `.card` classes).

## Coding style

Use 4-space indentation in Python and 2-space indentation in TypeScript, TSX, JS, and CSS. Follow existing FastAPI and React patterns rather than introducing new structure. Use `PascalCase` for React components (`VideoUploader.tsx`), `camelCase` for hooks and helper modules (`useVideoUpload.ts`, `homepageApi.ts`), and lowercase route folders in `frontend/app/`. Prefer absolute imports through `@/*` in the frontend.

## Testing

Automated tests run on every pull request to `main` via GitHub Actions (`.github/workflows/tests.yaml`). Fix failing tests before merging.

The backend job starts Postgres 16 and runs `uv run pytest` with `TEST_DATABASE_URL=postgresql://capstone:capstone@localhost:5432/capstone_test`. Tests live in `backend/tests/test_*.py`. They use the throwaway `capstone_test` database, never the dev database or Neon. Use the helpers in `backend/tests/conftest.py` (`make_user`, `make_game`, `make_clip`, `auth_headers`) instead of creating data by hand.

Locally, with Docker running, create that database once.

```bash
docker exec capstone-db createdb -U capstone capstone_test
```

Then run the tests.

```bash
cd backend
TEST_DATABASE_URL=postgresql://capstone:capstone@localhost:5432/capstone_test uv run pytest
```

The frontend job runs `pnpm test`, which is Vitest. Tests live next to the feature as `*.test.ts` or `*.test.tsx`. Fake API calls with `vi.mock` or `vi.stubGlobal("fetch", ...)` rather than calling a real backend.

The E2E job runs Playwright (`pnpm run test:e2e`) against the real stack: Postgres 16 with a throwaway `capstone_e2e` database, MinIO, the API and a production Next.js build. Specs live in `frontend/e2e/`. Each test creates its own users, game and clip through the API (helpers in `frontend/e2e/helpers.ts`). Use role and label selectors, Playwright's auto-waits, and no fixed sleeps. The job also posts the screenshots on the PR. The local setup is in `README.md` ("End-to-end tests").

Manual S3 and MinIO debug scripts are in `backend/scripts/` (for example `uv run python -m scripts.debug_upload`). They are not tests.

Before opening a PR, run both test suites and `pnpm run lint`, and add or update tests for the behavior you changed.

## Git

Use a feature branch. Do not commit directly to `main`. Pull requests need at least one review. Recent history uses short imperative subjects with prefixes such as `feat:`, `fix:`, `docs:`, and `chore:`. One example is `feat: add homepage follow state`. Keep commits focused. A PR should include a clear summary, a linked issue or sprint item, setup or schema changes, and screenshots or recordings for frontend changes. Call out new env vars, ports, or seed data requirements.

## Configuration

## Authentication
Protected endpoints must get the caller from `db/deps.py`: `Depends(get_current_user)` for any signed-in user, or `Depends(require_role("developer"))` / `Depends(require_role("admin"))`. Never accept a user id from a header, query parameter, or request body to decide who is acting. On the frontend, use `lib/auth.ts` (`authHeaders()`, `useSession()`); do not store user ids in `localStorage`. In backend tests, sign in with the `auth_headers(user)` fixture.

## Configuration Tips
Copy `backend/.env.example` to `backend/.env` before running the API and set `JWT_SECRET_KEY`. Default local services expect PostgreSQL on `5432`, pgAdmin on `5050`, and MinIO on `9000` and `9001`.
