# Minecraft Server Starter

Minimal Vite + React UI for starting a Play Hosting server via a Supabase Edge Function. The UI displays server status, IP, and join instructions.
This project intentionally has no user authentication—anyone can press Start.

## Requirements

- Supabase project (URL, anon key, service role key)
- Supabase Edge Function named start-server
- PostgreSQL table server_status with a single row (id = 1)
- Vercel project connected to this repository

## Local setup

1. Copy .env.example to .env.local and fill in:
   - VITE_SUPABASE_URL
   - VITE_SUPABASE_ANON_KEY

2. Install dependencies:
   - npm install

3. Run the dev server:
   - npm run dev

## Supabase schema

Create a table named server_status:

- id (int, primary key)
- status (text)
- last_start (timestamptz)
- ip (text)

Suggested RLS policies:

- Enable RLS
- Allow public read on server_status
- Restrict updates/inserts to service role or Edge Functions only

## Edge Function expectations

The function start-server should:

- Read secrets: PLAY_USERNAME, PLAY_PASSWORD, PLAY_SERVER_URL
- Use the fixed Play Hosting account stored in Supabase secrets (do not expose credentials in the frontend)
- Automate Play Hosting login and click Start
- Update server_status with status and ip
- Return JSON: { status, ip }

## Deployment notes

- Vercel: import the repo and set VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY as environment variables.
- Supabase: deploy the Edge Function and set the secrets in Supabase project settings.

## Security considerations (no auth)

Because there is no authentication, add server-side protections:

- Rate-limit by IP (e.g. one start per 5–10 minutes).
- Enforce a cooldown based on server_status.last_start.
- Reject concurrent start requests while status is starting.
- Log IP + user agent for abuse monitoring.
