# Roastify

Roastify connects to Spotify, reads your listening profile, and uses it to
generate a personalized comedy roast. It uses your top artists, top tracks,
and genres from the last six months. Users without Spotify Premium fall back
to recently played tracks.

The app does not persist Spotify data in a database. A browser cookie limits
each browser to one roast every 30 days.

## Stack

- Next.js 16 with the App Router
- React 19 and TypeScript
- Spotify Web API and OAuth
- Cohere Command R+ for roast generation
- pnpm workspaces and Turborepo

## Requirements

- Node.js 24 or later
- pnpm 11 or later
- A Spotify Developer application
- A Cohere API key

## Getting started

Install dependencies from the repository root:

```bash
pnpm install
```

Create `apps/web/.env.local` from the example file:

```bash
cp apps/web/.env.local.example apps/web/.env.local
```

Set the following values:

```env
SPOTIFY_CLIENT_ID=your_spotify_client_id
SPOTIFY_CLIENT_SECRET=your_spotify_client_secret
NEXT_PUBLIC_BASE_URL=http://127.0.0.1:3000
COHERE_API_KEY=your_cohere_api_key (or any LLM of your choice)
SESSION_SECRET=your_random_secret
```

Generate a session secret with:

```bash
openssl rand -hex 32
```

In the Spotify Developer Dashboard, register this redirect URI exactly:

```text
http://127.0.0.1:3000/api/auth/callback
```

Start the development server:

```bash
pnpm dev
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000) in your browser.

## Available commands

Run these commands from the repository root:

| Command                   | Description                                    |
| ------------------------- | ---------------------------------------------- |
| `pnpm dev`                | Start the web app in development mode          |
| `pnpm build`              | Build all apps and packages                    |
| `pnpm --filter web start` | Start the production web server after building |
| `pnpm lint`               | Run ESLint across the workspace                |
| `pnpm check-types`        | Run TypeScript checks across the workspace     |
| `pnpm format`             | Format TypeScript and Markdown files           |

To run a command only for the web app, use the workspace filter:

```bash
pnpm --filter web build
pnpm --filter web lint
pnpm --filter web check-types
```

## Project structure

```text
apps/
  web/
    app/             Next.js pages, components, and API routes
    lib/             Spotify, Cohere, session, and prompt helpers
packages/
  ui/                Shared UI package
  eslint-config/     Shared ESLint configuration
  typescript-config/ Shared TypeScript configuration
```

The main flow is:

1. The user starts Spotify OAuth from the home page.
2. The callback exchanges the authorization code and stores an encrypted
   Spotify token in an HTTP-only session cookie.
3. The roast route fetches Spotify data, builds a prompt, and asks Cohere for
   the roast.
4. The result page displays the roast and can export it as an image.

## Deployment

Set the same environment variables in the deployment environment, using the
production URL for `NEXT_PUBLIC_BASE_URL`. Add the matching production
`/api/auth/callback` URL to the Spotify application before deploying.
