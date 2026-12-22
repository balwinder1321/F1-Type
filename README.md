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

## Production Configuration & Vercel Deployment

> **Why split Frontend (Vercel) + WebSocket Server (Render / Railway / Fly.io)?**
> Vercel serves the React + Phaser 3 frontend (`client/dist`) globally over CDN, while persistent 20Hz WebSocket race rooms (`server/`) require a stateful Node.js process (Render/Railway/Fly/Docker).

### 1. Deploy the Authoritative WebSocket Server (Render / Railway / Docker)
1. Apply `supabase/migrations/001_initial_schema.sql` and `002_credentials_auth.sql` in your Supabase SQL Editor.
2. Deploy this repo to Render using the included `render.yaml` (or Docker using `Dockerfile`) and set:
   - `NODE_ENV=production`
   - `CROSS_SITE_COOKIES=true` (required for `HttpOnly` session cookies between your Vercel domain and WebSocket server)
   - `ALLOW_VERCEL_PREVIEWS=true`
   - `CORS_ORIGIN=https://your-app.vercel.app`
   - `SESSION_SECRET` (random 32+ char secret)
   - `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`
   - `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`
   - Optional: `REDIS_URL`, `OPENROUTER_API_KEY`

### 2. Deploy the Frontend to Vercel
1. Push your repo to GitHub and import it into Vercel (Root Directory: `.` — configured via `vercel.json`).
2. Add these **Environment Variables** in Vercel Project Settings:
   - `VITE_API_URL=https://your-server-url.onrender.com`
   - `VITE_WS_URL=wss://your-server-url.onrender.com/ws`
   - `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`
3. Deploy! Vercel automatically builds `@formula-typing/shared` and `@formula-typing/client` into `client/dist`.

## Load Testing

Verify real concurrency capacity against your running server before making scaling claims:
```bash
WS_URL=ws://localhost:3001/ws CONCURRENT_ROOMS=25 PLAYERS_PER_ROOM=4 npm run loadtest
```
