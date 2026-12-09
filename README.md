# MusicCollab

**A shared queue for your group’s next listening session.** Create a room, invite friends, add tracks, and vote together while the queue updates live.

MusicCollab is a collaborative DJ booth built with React, Express, MongoDB, and Socket.IO. It coordinates the queue while playback stays in each listener’s music app.

## What you can do

- Create public or password-protected rooms with a join code and vibe tag.
- Join as a guest or sign in with email and password; connect Spotify when you want Spotify features.
- Search tracks, add them to a room, and vote to move favorites up the queue.
- See queue changes, member presence, votes, and the host’s “now playing” selection update live.
- Let room owners advance or skip tracks, clear the queue, remove members, or close a room.
- Export a room queue to Spotify and view session analytics.
- Transfer playlists between Spotify and YouTube when the corresponding integrations are configured.

> **Demo mode:** The app works without Spotify credentials and uses a built-in sample track library. MusicCollab does not stream audio; the host plays music in their Spotify client.

## Tech stack

| Area | Tools |
| --- | --- |
| Frontend | React 19, Vite, Tailwind CSS, Socket.IO Client |
| Backend | Node.js 20+, Express 5, Socket.IO |
| Data | MongoDB with Mongoose; optional Redis for shared presence and caching |
| Integrations | Spotify Web API; optional YouTube Data API |

## Run locally

### Requirements

- Node.js 20 or newer and npm
- MongoDB, running locally or available through MongoDB Atlas
- Redis is optional; without it, the app uses an in-memory fallback suitable for a single server

### 1. Configure and start the backend

```bash
cd backend
cp .env.example .env
```

Open `backend/.env` and set `JWT_SECRET` to a long random value. The example file has a local MongoDB URI; change `MONGODB_URI` if you use Atlas or another MongoDB server. Then install and start:

```bash
npm ci
npm run dev
```

The API starts at `http://localhost:3000`. Its health endpoint is `http://localhost:3000/ping`.

### 2. Start the frontend

In a second terminal:

```bash
cd frontend
cp .env.example .env
npm ci
npm run dev
```

Open `http://localhost:5173`. The frontend example points to the local API and Socket.IO server. If you use a different backend address, update `VITE_API_URL` and `VITE_WS_URL` in `frontend/.env`.

## Integrations

The integrations are optional. Keep credentials in the appropriate `.env` file or hosting provider’s environment settings. **Do not commit `.env` files or paste credentials into GitHub.**

| Integration | Backend variables | What it enables |
| --- | --- | --- |
| Spotify | `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`, `SPOTIFY_REDIRECT_URI` | Spotify sign-in, catalog search, and playlist export |
| Google / YouTube | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` | YouTube sign-in and playlist transfer |
| Redis | `REDIS_URL` | Shared presence and cache across server instances |

For local OAuth, register these exact callback URLs in the provider dashboards:

- Spotify: `http://localhost:3000/auth/spotify/callback`
- Google: `http://localhost:3000/auth/youtube/callback`

Without Spotify credentials, demo search remains available. YouTube transfer requires Google OAuth and YouTube Data API access.

## Useful commands

| Folder | Command | Purpose |
| --- | --- | --- |
| `backend/` | `npm run dev` | Start the API with auto-reload |
| `backend/` | `npm start` | Start the API normally |
| `backend/` | `npm run test:e2e` | Run end-to-end checks against a running API and test database |
| `frontend/` | `npm run dev` | Start the Vite development server |
| `frontend/` | `npm run build` | Build the frontend for production |
| `frontend/` | `npm run preview` | Preview the production build locally |

## Deploy

The repository includes a Render Blueprint in [`render.yaml`](render.yaml) for deploying the API and frontend together. It expects a MongoDB URI, frontend URL, and frontend API URL; Redis and provider credentials are optional. The frontend also includes [`vercel.json`](frontend/vercel.json) for single-page app routing on Vercel.

For production, set the OAuth callback URLs to your deployed API host and add those URLs in the Spotify or Google developer dashboard. Set secrets in the hosting provider’s environment settings, never in source files.

## Project structure

```text
backend/
  src/                  Express API, models, services, routes, and sockets
  test/                 End-to-end checks
  API.md                HTTP and Socket.IO reference
frontend/
  src/                  React app, pages, components, and API clients
docs/                   Project documentation site
render.yaml             Render deployment blueprint
```

See the [API reference](backend/API.md), [backend setup notes](backend/README.md), and [project documentation](docs/index.html) for more detail.
