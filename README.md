# SIGMA Society website (Next.js + TypeScript + Supabase)

## Setup
1. Install Node.js 18+ from nodejs.org.
2. Open this folder in VS Code -> Terminal -> New Terminal.
3. `npm install`
4. Create a project at supabase.com. In SQL Editor, paste and run `supabase/schema.sql`.
5. Copy `.env.local.example` to `.env.local` and fill in:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (server-only, never expose publicly)
   - `NEXT_PUBLIC_TURNSTILE_SITE_KEY`
   - `TURNSTILE_SECRET_KEY` (server-only)
6. Cloudflare Turnstile: create a widget in Cloudflare Dashboard -> Turnstile, add your local/dev/prod domains, then copy the site key + secret key into `.env.local`.
7. Supabase -> Authentication -> Users -> Add user (email + password). This is your admin login.
   Turn OFF "Allow new users to sign up" (Authentication -> Sign In / Providers) so only you have admin access.
8. `npm run dev` -> open http://localhost:3000

## Registration security
- Membership registration submits to `POST /api/register` (server-side).
- Server validates required fields + photo, verifies Cloudflare Turnstile, applies basic IP rate limiting, and enforces a honeypot.
- Photo upload is required and is uploaded server-side to Supabase Storage using the service role key.
- Public direct member inserts and direct anonymous `member-photos` uploads are blocked by the SQL policies in `supabase/schema.sql`.

## Customize
- Logo: replace `public/logo.svg` (or change the path in `lib/config.ts`).
- Text, goals, 13 officers, adviser: `lib/config.ts`. Officer photos: put files in `public/officers/`.
- Color: `--maroon` in `app/globals.css` (Pantone 202 C ~ #862633).
- Events: open the Events page -> Admin -> sign in -> add/edit/delete.

## Deploy
Push to GitHub, import on vercel.com, add the env variables above (including server-only keys).
