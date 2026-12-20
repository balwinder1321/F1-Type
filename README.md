# FORMULA TYPING

A 2D online multiplayer Formula-style typing racing game built with **React + TypeScript + Phaser 3**, an **authoritative Node.js WebSocket server**, **Firebase Google Authentication**, **Supabase PostgreSQL**, **Redis** horizontal scaling coordination, and optional **OpenRouter** AI sentence generation.

## Architecture Overview

- `shared/`: Shared deterministic car physics (`stepRacerPhysics`), balanced upgrade multipliers, 7 international city configs, curated multi-tier sentence bank, and WebSocket protocol types.
- `server/`: Authoritative 20Hz Node.js + WebSocket (`ws`) racing engine with anti-cheat validation (single-char enforcement, cursor sync, burst/paste rejection), private rooms & public matchmaking, 30s reconnect recovery, Firebase Admin verification, Supabase PostgreSQL persistence (with local JSON fallback for zero-config dev), Redis Pub/Sub & room directory, and Express security middleware (`helmet`, `cors`, `express-rate-limit`).
- `client/`: React 19 + TypeScript + Tailwind CSS + Phaser 3 WebGL/Canvas track engine, custom 2D Formula car silhouette renderer (`CarRenderer.ts`), Web Audio API synthesized SFX, Garage & Livery Customizer, World Tour Cities, Leaderboard, and full Offline AI Practice mode (Easy, Medium, Hard, Adaptive bots).
- `supabase/migrations/`: PostgreSQL schema, indexes, `public_leaderboard` view (strips all PII/UIDs), and Row Level Security (RLS) policies.

## Quick Start (Local Development)

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Build shared package & run tests:**
   ```bash
   npm run build
   npm test
   ```

3. **Start dev server + Vite frontend:**
   ```bash
   npm run dev
   ```
   - Frontend: `http://localhost:5173`
   - Backend API & WebSocket: `http://localhost:3001`

> Without `.env` credentials configured, the server runs in development mode with instant anonymous racer sign-in and local JSON persistence (`server/data/players.json`), and the client also supports pure **Offline AI Practice** without any server connection.

## Production Configuration (Firebase, Supabase, Redis, OpenRouter)

1. Copy `.env.example` to `.env` in the project root and populate server secrets (never expose service-role or API keys in `client/`):
   - `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`
   - `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`
   - `REDIS_URL` (e.g. `redis://localhost:6379`)
   - `OPENROUTER_API_KEY` (optional)
2. Create `client/.env` with only public `VITE_*` Firebase Web SDK keys (`VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`).
3. Apply `supabase/migrations/001_initial_schema.sql` in your Supabase SQL Editor.
4. Deploy with Docker Compose or behind a sticky-session WebSocket load balancer:
   ```bash
   docker compose up --build
   ```

## Load Testing

Verify real concurrency capacity against your running server before making scaling claims:
```bash
WS_URL=ws://localhost:3001/ws CONCURRENT_ROOMS=25 PLAYERS_PER_ROOM=4 npm run loadtest
```
