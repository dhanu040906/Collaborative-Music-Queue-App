# MusicCollab

**A shared queue for your group’s next listening session.** Create a room, invite friends, add tracks, and vote together while the queue updates live.

MusicCollab is a collaborative DJ booth built with React, Express, MongoDB, and Socket.IO. Room members can search audio files served from `frontend/public/audio`; the room host controls shared playback while each listener hears the file in their own browser.

## What you can do

- Create public or password-protected rooms with a join code and vibe tag.
- Join as a guest or sign in with email and password; connect Spotify when you want Spotify features.
- Search local audio files, add them to a room, and vote to move favorites up the queue.
- Play, pause, seek, and sync the current local song on the room page.
- See queue changes, member presence, votes, and the host’s “now playing” selection update live.
- Let room owners advance or skip tracks, clear the queue, remove members, or close a room.
- Export a room queue to Spotify and view session analytics.
- Transfer playlists between Spotify and YouTube when the corresponding integrations are configured.

> **Local playback:** Put supported audio files (`.mp3`, `.wav`, `.ogg`, `.m4a`, `.aac`, or `.flac`) in `frontend/public/audio`. They appear in the room's song search; no Spotify or YouTube connection is needed. Each listener must click **Enable sound** once in their browser. Everyone must be able to access the frontend server that serves those files. For local testing, use the app on the same computer; the audio folder is ignored by Git, so those files are not uploaded with your code or available on a separate deployment automatically.

> Spotify and YouTube integrations remain optional and are used only for their separate sign-in, transfer, and playlist features.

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

## Connect Spotify and YouTube Music

There are three separate sign-ins here: the user’s **MusicCollab account**, their **Spotify account**, and their **Google account used for YouTube Music**. The Spotify and Google accounts can belong to different people/emails; they do not need to match each other or the MusicCollab email. First sign in to a registered MusicCollab account, then use **Profile → Connect** for each music service. Each button opens that provider’s official sign-in and approval page. Enter the provider password only on that official page; MusicCollab never displays or collects it. A guest MusicCollab account cannot link services or transfer playlists.

### After cloning: where the app owner adds provider credentials

These are one-time **app developer credentials**, added by whoever runs the MusicCollab backend. They are not each user's Spotify/Google username and password. Users do not need to edit `.env` or configure a developer app; they sign in through Spotify/Google after the app is configured.

1. In a terminal, go to the cloned repository’s root folder (the folder containing `README.md`). Create the local environment files:

   ```bash
   cp backend/.env.example backend/.env
   cp frontend/.env.example frontend/.env
   ```

2. Open **`backend/.env`** in a text editor. Add the provider Client ID and Client Secret on the matching lines shown below. Replace the example values; do not add these secrets to `frontend/.env`, React code, or a message to users.

   ```env
   SPOTIFY_CLIENT_ID=paste_spotify_client_id_here
   SPOTIFY_CLIENT_SECRET=paste_spotify_client_secret_here
   SPOTIFY_REDIRECT_URI=http://localhost:3000/auth/spotify/callback

   GOOGLE_CLIENT_ID=paste_google_client_id_here
   GOOGLE_CLIENT_SECRET=paste_google_client_secret_here
   GOOGLE_REDIRECT_URI=http://localhost:3000/auth/youtube/callback
   ```

   You can configure just one provider at first; leave the other provider’s values as the `FILL_IN_...` placeholders in the example file. The app will keep that provider’s connect button disabled until its ID and secret are set.

3. Save `backend/.env`, then start or restart the backend from the repository root:

   ```bash
   cd backend
   npm ci
   npm run dev
   ```

4. Start the frontend in a second terminal using the [local setup steps](#2-start-the-frontend). Sign in to MusicCollab with a registered account, choose **Profile → Connect Spotify** or **Profile → Connect YouTube Music**, and click **Continue**. The browser opens the provider’s official sign-in page; each user enters their own Spotify or Google credentials there. Users can connect different accounts to each other and to their MusicCollab account.

The repository ignores `.env` files, so these local secrets are not committed when you push your changes. For a hosted app, set the same backend variables in the hosting provider’s environment settings instead. The callback URL must match exactly in the provider dashboard and `backend/.env`.

The app owner must configure provider credentials on the backend before these buttons work. Creating credentials does not require a separate paid “developer subscription,” but Spotify currently requires the **developer/app owner** to have Spotify Premium to create and use a Web API app. Spotify Personal apps are limited to the owner and up to five users added to the app’s User Management list. YouTube uses Google Cloud credentials and the YouTube Data API quota; YouTube Music does not provide a separate public playlist API, so this app uses YouTube Data API v3 to read and create YouTube playlists. A Google/YouTube Premium subscription is not required for API credentials. Review current provider requirements before setup: [Spotify Web API app access](https://developer.spotify.com/documentation/web-api/concepts/apps), [Spotify access tiers](https://developer.spotify.com/documentation/web-api/concepts/access-tiers), and [YouTube Data API setup](https://developers.google.com/youtube/data/getting-started).

### 1. Create a Spotify app (optional)

1. Sign in to the [Spotify Developer Dashboard](https://developer.spotify.com/dashboard) with the app owner’s Spotify account and create an app with Web API access.
2. In the app settings, add this exact Redirect URI: `http://localhost:3000/auth/spotify/callback`.
3. In the app’s settings, copy its Client ID and Client Secret. For Spotify Personal access, add each person testing the app in **User Management**; current Spotify limits apply.
4. Put these values in `backend/.env` (the secret stays on the backend):

   ```env
   SPOTIFY_CLIENT_ID=your_client_id
   SPOTIFY_CLIENT_SECRET=your_client_secret
   SPOTIFY_REDIRECT_URI=http://localhost:3000/auth/spotify/callback
   ```

5. Restart the backend. In MusicCollab, register/sign in with email and password, then open **Profile → Connect Spotify**. Click **Continue to Spotify** to open Spotify’s official page, sign in to the Spotify account whose playlists you want to use, and approve the request. The Spotify account can use a different email from your MusicCollab account. If Spotify signs into the wrong account automatically, log out of Spotify in that browser and retry, or use a separate browser profile.

### 2. Create Google OAuth credentials for YouTube Music (optional)

1. Open the [Google Cloud Console](https://console.cloud.google.com/), create/select a project, and enable **YouTube Data API v3**.
2. Configure the OAuth consent screen. For development, choose **External** and add the Google accounts that will test the app as test users. Google may show an unverified-app warning while the app is in testing; only continue if you trust the app you configured.
3. Create an OAuth Client ID of type **Web application**. Add `http://localhost:3000` as an authorized JavaScript origin if requested, and add this exact authorized redirect URI: `http://localhost:3000/auth/youtube/callback`.
4. Copy the Client ID and Client Secret into `backend/.env`:

   ```env
   GOOGLE_CLIENT_ID=your_client_id
   GOOGLE_CLIENT_SECRET=your_client_secret
   GOOGLE_REDIRECT_URI=http://localhost:3000/auth/youtube/callback
   ```

5. Restart the backend. In MusicCollab, register/sign in with email and password, then open **Profile → Connect YouTube Music**. Click **Continue to YouTube Music** to open Google’s official account chooser. Select or sign in to the Google account that owns the YouTube channel/playlists, then approve access. This Google account may be different from both your MusicCollab and Spotify accounts.

Google OAuth consent screen publishing and verification requirements can change depending on the scopes and audience. Testing-mode apps are limited to configured test users. The YouTube Data API has daily quota limits; playlist searches and writes use quota, so a large transfer can run out of the project’s daily allowance. See [Google OAuth app verification](https://support.google.com/cloud/answer/13461325) and [YouTube API quota](https://developers.google.com/youtube/data/getting-started#quota).

### 3. Transfer a playlist

1. Connect Spotify and Google separately from **Profile → Connected Accounts**. Confirm the connected statuses on your profile; these can be accounts with different email addresses. You can transfer either direction: Spotify → YouTube Music or YouTube Music → Spotify.
2. Open **Transfer Playlist** and choose the source platform.
3. Select one of the playlists listed from that connected account.
4. Choose the destination platform and enter a name for the new playlist.
5. Review the transfer and start it. MusicCollab searches the destination catalog for each track, creates a **private** destination playlist, and adds the tracks it can match. Review the progress and unmatched tracks when it finishes; catalog differences mean not every song is guaranteed to match.

If a provider is not configured, the connect page explains that the app owner needs to add credentials. Spotify catalog search and local room playback can still work in their supported modes without linking an account; playlist transfers require both provider integrations configured and both user accounts connected. Keep provider secrets in `backend/.env` or your hosting provider’s secret settings. **Never commit `.env` files or expose client secrets in frontend variables.**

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
