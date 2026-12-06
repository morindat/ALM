# No-AWS deployment: Vercel + Supabase + Resend + Cloudflare R2

This is the simplest way to run the project in the cloud without an AWS account, phone verification or IAM.

It is still a real cloud deployment, but it is **not** the A5 AWS architecture. Confirm with your instructor if the grading requires AWS specifically.

## Architecture

| Need | Service |
|---|---|
| Next.js app | Vercel |
| PostgreSQL | Supabase |
| Email | Resend |
| Cover images | Cloudflare R2 |
| Scheduled jobs | GitHub Actions (or Vercel Cron) |

## 1. Supabase database

1. Create a project at **https://supabase.com/**.
2. Open **Project Settings → Database** and copy the connection string.
3. Use the **direct** or **session pooler** connection (port `5432`) for migrations and seed. For the Vercel app, use the **transaction pooler** (port `6543`) so serverless instances do not exhaust session connections. Append:

```text
?sslmode=require
```

4. In the Supabase SQL editor, enable the extensions:

```sql
create extension if not exists citext;
create extension if not exists pg_trgm;
create extension if not exists btree_gist;
```

5. From the project root, run the migrations and initial seed against Supabase:

```bash
DATABASE_URL='postgresql://...:...@.../postgres?sslmode=require' npm run db:migrate
DATABASE_URL='postgresql://...:...@.../postgres?sslmode=require' npm run db:seed
```

Do not run `db:reset` against a database that already contains data.

## 2. Resend email

1. Create an account at **https://resend.com/**.
2. Create an API key.
3. For a quick test, use:

```text
RESEND_FROM=Ashoka Library <onboarding@resend.dev>
```

`onboarding@resend.dev` is suitable for testing to the Resend account owner. To email arbitrary Ashoka addresses, verify a domain in Resend and use an address on that domain.

For a demo without a domain, redirect all outgoing mail to the Resend account owner and keep the librarian as Reply-To:

```env
EMAIL_DELIVERY=resend
RESEND_API_KEY=re_...
RESEND_FROM=Ashoka Library <onboarding@resend.dev>
RESEND_REPLY_TO=librarian@ashoka.edu.in
EMAIL_TEST_REDIRECT=you@example.com
```

With that configuration every message is delivered to the test mailbox and the subject is prefixed with `[DEMO]`. Remove `EMAIL_TEST_REDIRECT` after verifying a domain.

Set:

```env
EMAIL_DELIVERY=resend
RESEND_API_KEY=re_...
RESEND_FROM=Ashoka Library <onboarding@resend.dev>
```

## 3. Cloudflare R2 cover storage

1. Create an R2 bucket, for example `ashoka-library-covers`.
2. Create an R2 API token with object read/write access.
3. Enable public access or attach a custom domain; the public URL is used by `S3_PUBLIC_BASE_URL`.
4. Add a CORS rule allowing:

```text
Allowed origins: https://<your-vercel-app>.vercel.app
Allowed methods: GET, HEAD, PUT
Allowed headers: *
Expose headers: ETag
```

Environment:

```env
S3_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com
S3_BUCKET=ashoka-library-covers
S3_REGION=auto
S3_ACCESS_KEY_ID=...
S3_SECRET_ACCESS_KEY=...
S3_FORCE_PATH_STYLE=true
S3_PUBLIC_BASE_URL=https://pub-xxxxxxxx.r2.dev
```

The existing cover upload route uses the AWS S3 SDK, so it works with R2 through these values.

## 4. Vercel app

1. Push this repository to GitHub.
2. Import the repository at **https://vercel.com/new**.
3. Add these environment variables for Production, Preview and Development:

```env
DATABASE_URL=postgresql://...?sslmode=require
AUTH_SECRET=<openssl rand -base64 32>
AUTH_TRUST_HOST=true
AUTH_URL=https://<your-app>.vercel.app
NEXTAUTH_URL=https://<your-app>.vercel.app
NEXT_PUBLIC_SITE_URL=https://<your-app>.vercel.app
ALLOWED_EMAIL_DOMAIN=ashoka.edu.in
DEMO_AUTH=true
EMAIL_DELIVERY=resend
RESEND_API_KEY=re_...
RESEND_FROM=Ashoka Library <onboarding@resend.dev>
CRON_SECRET=<long random value>
S3_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com
S3_BUCKET=ashoka-library-covers
S3_REGION=auto
S3_ACCESS_KEY_ID=...
S3_SECRET_ACCESS_KEY=...
S3_FORCE_PATH_STYLE=true
S3_PUBLIC_BASE_URL=https://pub-xxxxxxxx.r2.dev
```

Set `DEMO_AUTH=false` once Google OAuth is configured and you no longer need the demo accounts.

Deploy. Vercel gives you an HTTPS `*.vercel.app` URL.

## 5. Google OAuth

In Google Cloud Console → Credentials → your OAuth client, add:

```text
https://<your-app>.vercel.app/api/auth/callback/google
```

Keep the localhost callback for local development. Add `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET` in Vercel.

## 6. Scheduled jobs

The app exposes:

- `POST /api/cron/holds`
- `POST /api/cron/analytics`
- `POST /api/cron/notifications`

Each requires:

```text
Authorization: Bearer <CRON_SECRET>
```

This repository includes `.github/workflows/cron.yml`. In GitHub → Settings → Secrets and variables → Actions, add:

- `SITE_URL` — your Vercel URL
- `CRON_SECRET` — the same value as Vercel

The workflow calls the endpoints every 15 minutes and runs analytics daily. You can also trigger it manually.

If you use Vercel Cron instead, Vercel automatically sends `Authorization: Bearer $CRON_SECRET` when that environment variable exists. Keep the schedule within your Vercel plan limits.

## 7. Smoke tests

```bash
curl -fsS https://<your-app>.vercel.app/api/health
curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" \
  https://<your-app>.vercel.app/api/cron/analytics
```

Then verify:

1. Login with the demo librarian account.
2. Search the catalogue and open a book.
3. Place a hold and promote it by returning the reserved copy.
4. Run the notification cron and confirm a Resend email is sent.
5. Upload a cover from the librarian work editor and confirm it appears through the R2 public URL.
6. Run the Google OAuth login with the production callback.

## Free-tier caveats

- Vercel Hobby is for non-commercial projects and may have function/cron limits.
- Supabase free projects can pause after inactivity.
- Resend’s free tier is limited; arbitrary recipients require a verified domain.
- R2 has a free storage/operation allowance, but public access must be configured deliberately.
- This stack is not ECS/RDS/S3/SES, so it is not an exact A5 implementation.
