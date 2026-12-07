# SDTV LIVE Extractor Studio

A dark, responsive channel and playlist dashboard deployed as a single Cloudflare Worker with static assets. Channel and playlist records are stored as JSON values in Cloudflare Workers KV.

## Included

- Dashboard with channel, active-source and playlist counts
- Channel CRUD (add, edit, delete, enable/disable)
- Category, language and text filtering
- JSON import/export and downloadable backup
- M3U generation from enabled records with URLs
- Playlist collection creation/deletion
- MPD URL metadata inspector (does not fetch protected manifests or extract DRM material)
- Admin API protected by a Cloudflare Worker secret

## Requirements

- Cloudflare account
- Node.js and npm on a computer, or Termux on Android
- Wrangler CLI

## 1. Install Wrangler

```bash
npm install -g wrangler
wrangler login
```

## 2. Create KV namespace

```bash
npx wrangler kv namespace create DATA
npx wrangler kv namespace create DATA --preview
```

Copy the two namespace IDs into `wrangler.toml`, replacing:
- `REPLACE_WITH_YOUR_KV_NAMESPACE_ID`
- `REPLACE_WITH_YOUR_PREVIEW_KV_NAMESPACE_ID`

## 3. Set admin token

Create a long random password/token and set it as a Worker secret:

```bash
npx wrangler secret put ADMIN_TOKEN
```

Paste the secret when Wrangler asks. Do not put this secret in source code or commit it to GitHub.

## 4. Deploy

From the project root:

```bash
npx wrangler deploy
```

Wrangler prints your `workers.dev` URL. Open it in a browser. Press **Admin Login** and enter the same `ADMIN_TOKEN` to manage records.

## 5. Optional local development

```bash
npx wrangler dev
```

## API

- `GET /api/health` — service health
- `GET /api/channels` — public channel metadata
- `POST /api/channels` — admin add/update one or more channel records
- `DELETE /api/channels/:id` — admin delete a channel
- `GET /api/playlists` — playlist metadata
- `POST /api/playlists` — admin create/update a playlist
- `DELETE /api/playlists/:id` — admin delete a playlist
- `GET /api/export` — admin full JSON export
- `POST /api/import` — admin full JSON import/replace

All `/api/*` routes other than health and public GET routes require `Authorization: Bearer <ADMIN_TOKEN>`.

## JSON channel format

```json
{
  "id": "unique-id",
  "name": "My Channel",
  "category": "Entertainment",
  "language": "Hindi",
  "quality": "HD",
  "logo": "https://example.com/logo.png",
  "url": "https://example.com/authorized-stream.m3u8",
  "type": "HLS",
  "enabled": true
}
```

## Notes

- The starter includes one disabled demo record in `data/sample-library.json`; it is not automatically imported.
- Cloudflare KV is eventually consistent. It is suitable for a small library and read-heavy dashboard, but it is not a transactional database.
- Only add stream URLs you own or are authorized to use. This project intentionally does not extract private tokens, session cookies, or DRM keys.
- For production, consider Cloudflare Access in front of the dashboard and enable a restrictive account-level deployment policy.


## Deploy from Android without Termux Wrangler

This repository includes `.github/workflows/deploy.yml`. Upload the project to a GitHub repository named `main`, then add these GitHub repository Actions secrets:
- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`

Create a Cloudflare KV namespace named `DATA` in the Cloudflare dashboard and replace the placeholder `id` in `wrangler.toml` with its namespace ID. Set the Worker secret `ADMIN_TOKEN` in Cloudflare (or with Wrangler from a supported computer). Push to `main` or run the workflow manually from the Actions tab. GitHub-hosted Ubuntu runners run Wrangler; do not run Wrangler directly inside Android Termux.
