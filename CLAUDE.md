# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Indie game discovery platform (working name "Ludera") — a demo-first platform for indie game developers. Players discover games through short video clips, play demos, follow developers, and support creators. The app runs as both a web app and an Electron desktop app.

## Commands

### Database (Docker)
```bash
docker compose up -d          # Start PostgreSQL (5432) + pgAdmin (5050)
docker compose ps             # Check container status
docker compose down           # Stop containers
```

### Backend (FastAPI + UV)
```bash
cd backend
cp .env.example .env          # First-time setup only
uv sync                       # Install/sync dependencies
uv run uvicorn main:app --reload  # Start dev server on :8000
uv add <package>              # Add dependency
```

### Frontend (Next.js + Electron + pnpm)
```bash
cd frontend
pnpm install                  # Install dependencies
pnpm run dev                  # Next.js only on :3000
pnpm run dev:electron         # Next.js + Electron window
pnpm run build                # Production build
pnpm run lint                 # ESLint
```

### Verify stack is running
- Database: `docker compose ps`
- Backend: http://localhost:8000/health/db
- Frontend: http://localhost:3000

## Architecture

### Monorepo structure
- `backend/` — Python FastAPI app, managed by UV
- `frontend/` — Next.js 15 (App Router) + Electron, managed by pnpm
- `docker-compose.yml` — PostgreSQL 16 + pgAdmin

### Backend (`backend/`)
- **Entry point**: `main.py` — FastAPI app with lifespan handler that auto-creates tables and seeds roles on startup
- **Database layer**: `db/database.py` (SQLAlchemy engine/session from `DATABASE_URL` env var), `db/base.py` (declarative Base), `db/deps.py` (`get_db` dependency)
- **Models** (`models/`): SQLAlchemy ORM models — `user`, `game`, `role`, `follows`, `user_roles`, `users_game_list`, `developer_profile`. All models use UUID primary keys.
- **Schemas** (`schemas/`): Pydantic v2 request/response schemas mirroring the models
- **Routers** (`routers/`): FastAPI routers — `users` (CRUD), `profiles` (developer profiles). Routers use `db/deps.py:get_db` for DB sessions.
- All models must be imported in `main.py` to register with `Base.metadata` for auto-creation

### Frontend (`frontend/`)
- **Next.js App Router**: pages in `app/` directory, uses `@/*` path alias
- **Styling**: Tailwind CSS v4 via `@tailwindcss/postcss`, plus CSS custom properties in `globals.css` for the dark theme design system (`--bg-primary`, `--accent-primary`, etc.). Uses `.btn`, `.btn-primary`, `.btn-secondary`, `.card` utility classes defined in globals.css.
- **Electron**: `electron/main.js` loads `localhost:3000` in dev mode. `dev:electron` script uses `concurrently` + `wait-on`.
- **Pages**: `/` (landing), `/feed` (game video feed), `/dev/create` (developer profile creation), `/dev/[username]` (developer profile view)
- **Components**: `app/components/` — `video-card.tsx`, `game-details-modal.tsx`, `AgentationProvider.tsx`

## Git Conventions

- Feature branches, never commit directly to main
- PRs require at least one review
- Commit message prefixes: `feat:`, `fix:`, `docs:`, `chore:`
