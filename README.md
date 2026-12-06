# Ashoka Library

**Ashoka's Library Management and Book Discovery System** — a working implementation of the CS-3810 Project 4 specification (Assignments 4 and 5).

A member-facing catalogue and a librarian console over one PostgreSQL database. Search a seeded academic catalogue, see exact copy-level availability, join a fair FIFO queue for a book that is out, build reading lists with graded visibility, and get explainable recommendations.

![Home page](docs/screenshot-home.png)

---

## What is implemented

| Area | Status | Notes |
|---|---|---|
| Identity & access | ✅ | Auth.js / Google OAuth, development demo accounts, five roles, server-side authorisation |
| Catalogue | ✅ | 109 curated works from Open Library, 245 copies, editions, ISBN validation, FTS + trigram fallback, facets |
| Circulation | ✅ | Issue, renew, return, fines, overdue sweep, role-based loan policies, linked copies only |
| Holds | ✅ | Monotone `queue_seq`, visible position, cancellation, 72-hour reservations, promotion, expiry sweep |
| Reading lists | ✅ | Personal/course/thematic, four visibility levels, collaborators (viewer/editor), fractional ordering |
| Discovery | ✅ | Deterministic content + popularity recommendations with a stated reason; graceful cold start |
| Analytics | ◐ | Daily rollups for loans, popular titles, and subject trends; live inventory and hold pressure queries |
| Audit trail | ✅ | Privileged mutations record actor, action, target and detail; librarian-only viewer |
| Theme & layout | ✅ | Warm academic light theme and a persistent dark theme; system-preference fallback; responsive header, mobile search, scrollable data tables |
| Media / S3 | ✅ | Librarians can upload JPEG/PNG/WebP covers (5 MB max) through a signed S3-compatible upload; Open Library URLs and the designed fallback remain available. Cloudflare R2 or S3 + CloudFront can serve the objects. |
| Email / Resend | ✅ | Transactional `email_outbox` with Resend or optional SES delivery, retries, and a console provider for local development. The recommended deployment is in `docs/NO_AWS_DEPLOYMENT.md`. |

### Demo accounts

With `DEMO_AUTH=true` (the default in local development), the login page offers a typed Ashoka-email path plus five seeded accounts. Any address ending in `@ashoka.edu.in` is accepted in this local demo mode; new addresses are created as **students**. Roles come from the database, not from the shape of the email address.

| Role | Email | What to try |
|---|---|---|
| Student | `student@ashoka.edu.in` | Search, place a hold, wishlist, create a list |
| Professor | `professor@ashoka.edu.in` | Authoritative course list, collaborator controls |
| Researcher | `researcher@ashoka.edu.in` | Long loan policy, private/unlisted collections |
| Staff | `staff@ashoka.edu.in` | Staff borrowing rules |
| Librarian | `papaa.morindat_ug2024@ashoka.edu.in` | Issue, renew, return, sweeps, catalogue edit/merge/withdraw, fine settlement, reports, audit |

`librarian@ashoka.edu.in` is also seeded as a librarian for convenience. The console is at **`/librarian`**; it also appears in the top navigation when the signed-in account has the librarian role. Ashoka addresses in real life look like `firstname.lastname_ug2024@ashoka.edu.in` for students and `firstname.lastname@ashoka.edu.in` for staff/faculty; the demo does not infer a role from either pattern.

The seeded catalogue and covers come from the public [Open Library API](https://openlibrary.org/developers/api). Members, loans, holds and lists are synthetic.

---

## Quick start

### Prerequisites

- Node.js 20+ (developed on Node 26)
- npm
- Rootless **Podman** (or Docker) for PostgreSQL 16

### 1. Install

```bash
npm install
```

### 2. Configure the environment

```bash
cp .env.example .env.local
```

The defaults target a local PostgreSQL on port **5433**:

```env
DATABASE_URL=postgresql://ashoka:ashoka@127.0.0.1:5433/ashoka_library
AUTH_SECRET=...        # use a long random value
AUTH_TRUST_HOST=true
DEMO_AUTH=true
```

### 3. Start PostgreSQL and create the schema

```bash
npm run db:start        # starts postgres:16-alpine in rootless Podman
npm run db:reset        # drops/recreates the schema, then seeds data
```

`db:reset` fetches catalogue metadata from Open Library once, caches responses in `.cache/`, and falls back to `db/seed-books.fallback.json` if the API is unreachable. Subsequent seeds reuse the cache.

### 4. Run

```bash
npm run dev
```

Open <http://localhost:3000>.

### Useful scripts

```bash
npm run db:start     # start the local container
npm run db:stop      # stop it (data stays in the podman volume)
npm run db:migrate   # apply pending SQL migrations
npm run db:seed      # clear and reseed demo data
npm run db:reset     # migrations from empty + seed
npm run typecheck    # tsc --noEmit
npm run lint         # next lint
npm run build        # production build
npm run email:worker # poll the email outbox (loops)
npm run email:worker:once # one worker pass, useful for testing
```

### Email and deployment

- `docs/NO_AWS_DEPLOYMENT.md` — recommended Vercel + Supabase + Resend + Cloudflare R2 deployment.
- `docs/CLOUD_DEPLOYMENT_PLAN.md` — optional AWS architecture, SES sandbox steps and ECS/RDS/ALB/S3 design.
- `docs/REQUIREMENT_GAPS.md` — FR/NFR status against the current code.
- `deploy/aws/` — optional Terraform for VPC, ECS Fargate web + worker, RDS, ALB, SES, S3/CloudFront, Secrets Manager and ECR.
- `Dockerfile` — multi-stage image used by the optional AWS deployment.

Local email smoke test:

```bash
DATABASE_URL=postgresql://ashoka:ashoka@127.0.0.1:5433/ashoka_library \
  EMAIL_DELIVERY=console EMAIL_WORKER_ONCE=1 npm run email:worker:once
```

Production can use either:

- **Resend** — recommended for Vercel/no-AWS: set `EMAIL_DELIVERY=resend`, `RESEND_API_KEY` and `RESEND_FROM`.
- **AWS SES** — optional: set `EMAIL_DELIVERY=ses` and use the ECS task role; no AWS access keys belong in the repository or image.


### If the UI suddenly renders unstyled

If the browser console shows a **400** for `/_next/static/css/...`, the running production server is serving a page manifest from an older build while `.next` has been replaced underneath it. Stop the server, remove the build directory, rebuild and start once:

```bash
# stop the current next start process first
rm -rf .next
npm run build
npx next start -p 3000
```

Do not rebuild `.next` while a server is running, and do not run multiple `next start` processes on the same port; either can leave the browser pointing at a stale content-hashed asset.

A redacted conversation/handoff export is included as `CONVERSATION.json`.

---

## Google sign-in — setup, activation and cost

Google OAuth is optional; the typed Ashoka-email demo path works without it. This is the part most people get stuck on, so here is the current 2026 flow.

### Cost

**Google Sign-In itself is free.** Creating a Google Cloud project, configuring the OAuth consent screen, and creating an OAuth 2.0 Web client ID do **not** require a billing account and do **not** consume Google Cloud credits. The `$300 / 90-day` Google Cloud trial is for compute, databases and other infrastructure — not for basic OAuth sign-in.

You only pay if you later use paid Google Cloud services (Cloud Run, Cloud SQL, etc.), or if you request sensitive/restricted scopes such as Gmail or Drive. This project requests only:

```
openid
https://www.googleapis.com/auth/userinfo.email
https://www.googleapis.com/auth/userinfo.profile
```

These are **non-sensitive** scopes, so no sensitive-scope verification or paid security assessment is needed. For local development, staying in **Testing** with your own account as a test user is enough and costs nothing.

### Step-by-step (new Google Auth Platform UI)

1. **Create a project** at <https://console.cloud.google.com/projectcreate>. Skip the billing prompt. Select the new project in the top project picker.
2. Open **Google Auth Platform → Branding** (<https://console.cloud.google.com/auth/branding>). If it says “not configured yet”, click **Get started**.
3. Fill the wizard:
   - **App name**: `Ashoka Library`
   - **User support email**: your Google address
   - **Audience**: **External** (Internal only works if every user is in one Google Workspace organization)
   - **Contact email**: your address
   - Accept the Google API Services User Data Policy.
4. Open **Audience** (<https://console.cloud.google.com/auth/audience>) and add your own Google account under **Test users**. While the app is in Testing, only these accounts can sign in (up to 100).
5. Open **Data Access → Add or remove scopes** and add only `openid`, `email`, `profile`. Save.
6. Open **Clients** (<https://console.cloud.google.com/auth/clients>) → **Create client** → **Web application**.
   - **Authorized JavaScript origins**: `http://localhost:3000`
   - **Authorized redirect URIs**: `http://localhost:3000/api/auth/callback/google`
   - The redirect URI must match exactly — no trailing slash.
7. Copy the **Client ID** and **Client secret** into `.env.local`:

```env
AUTH_GOOGLE_ID=your-client-id.apps.googleusercontent.com
AUTH_GOOGLE_SECRET=your-client-secret
ALLOWED_EMAIL_DOMAIN=ashoka.edu.in
```

8. Restart `npm run dev`. The login page now shows **Continue with Google**.

### Testing vs production

- **Testing** is perfectly fine for a course demo. Only the test users you list can sign in. No verification is required for basic sign-in scopes.
- **Publishing to production** lets any Google account use the button. With only `openid/email/profile`, you can publish without a sensitive-scope review. Brand verification (app name/logo) may still be requested; it is free.
- If you add Gmail/Drive/Calendar scopes later, the rules change: sensitive scopes need review, restricted scopes need an annual third-party security assessment (potentially paid, arranged with an assessor — Google itself does not charge for it).

### If you accidentally chose Internal instead of External

The **user type cannot be changed on an existing Google Cloud project**. If the consent screen is **Internal**:

- Only Google accounts in the same Google Workspace organization (for example Ashoka) can sign in. For this app that is often exactly the desired restriction, and it needs no test-user list.
- Accounts outside that organization will be blocked, so you cannot test with a personal Gmail account.
- To support external accounts, create a **new Google Cloud project**, configure the consent screen as **External**, create a new OAuth client, and replace `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` in `.env.local`. The application's domain check still restricts access to `@ashoka.edu.in`.
- The OAuth client secret is shown only once when created; if you lose it, create a new client or rotate the secret.

If Google shows the app name as “ALM” rather than “Ashoka Library”, update it under **Google Auth Platform → Branding**. Changing branding may trigger a verification review, but it does not change the user type.

### What the app does with the Google account

Any successful Google account is checked against `ALLOWED_EMAIL_DOMAIN` (default `ashoka.edu.in`). It is then looked up in `users` by email:

- The seeded address `papaa.morindat_ug2024@ashoka.edu.in` exists as a **Librarian**, so signing in with that Google account lands in the librarian console.
- A new Ashoka Google address is created as a **Student**.
- Roles are never inferred from the `_ug2024` suffix or the absence of one. That distinction is intentionally ignored for now.

> The real Google callback path was not exercised in this environment because no OAuth client was available. The Auth.js wiring, conditional provider registration, domain check and role/session callbacks are implemented; the demo credentials path and the typed Ashoka-email path are tested.

---

## How the design is implemented

### Three-level catalogue

```
books (work) 1 ── * editions 1 ── * catalogue_entries (physical copy)
   │                                     │
   ├── book_authors ── authors           └── loans (copy-level)
   ├── book_subjects ── subjects
   └── holds (work-level queue)
```

- **Holds attach to a work** because any copy satisfies the reader.
- **Loans attach to a copy** because “which one is in my hand” only makes sense at copy level.
- A returned copy is either `AVAILABLE` or `RESERVED` for the queue head (`catalogue_entries.reserved_hold_id`). A copy reserved for someone is neither available nor on loan.

### Availability is derived and cached

`catalogue_entries.status` is the source of truth. A database trigger maintains `books.available_count` in the same transaction as every copy transition. A seed-time reconciliation query checks that the counter equals a fresh count of `AVAILABLE` copies.

### Holds and the queue

- `queue_seq` is monotone per book and allocated while holding the book row lock.
- Position = `COUNT` of live holds with `queue_seq <= mine`.
- Cancellation marks the row `CANCELLED`; later positions improve with no renumbering.
- On return, `promoteNext()` locks the book, finds the smallest live queued hold, marks it `READY`, reserves a specific copy and writes an in-app notification.
- Expiry runs as a re-checked, idempotent sweep. A second run changes nothing.

### Reading-list visibility

One pure function, `evaluateListAccess` in `src/lib/authz.ts`, defines the matrix:

| Visibility | Who can read | Discovery |
|---|---|---|
| `PRIVATE` | owner + invited collaborators | never |
| `UNLISTED` | anyone with the link | never |
| `INSTITUTION` | any signed-in member | listed |
| `PUBLIC` | anyone | listed |

The list page calls the function; every list mutation calls the function again in the service layer; discovery uses a SQL predicate that mirrors it. Private list IDs return **404**, not 403, so existence is not disclosed.

### Recommendations

The recommender is deterministic and in-house:

1. Build a profile from closed loans, open loans, wishlist, ratings and list contributions.
2. If fewer than three subject dimensions exist, fall back to popular titles (cold start).
3. Otherwise score candidates from subject overlap, author affinity and 90-day popularity.
4. Diversify so no single author dominates.
5. Every result carries a reason derived from the dominant signal (“Because you have been reading History”, “More from …”, “Popular at Ashoka Library this term”).

There is no external model in the request path.

### Concurrency and transactions

- Every write is one transaction (`withTransaction`).
- Write paths take the book row lock first, then the copy, then the loan/hold rows. This avoids the return-vs-promotion deadlock the A5 design calls out.
- A partial unique index prevents a member holding the same book twice.
- An `EXCLUDE USING gist` constraint prevents two open loans on one copy.
- A `CHECK` constraint enforces that a `RESERVED` copy names its hold.

### Theme and responsive layout

- All colour utilities resolve CSS custom properties declared and overridden in `src/app/globals.css`, so the whole interface re-themes without duplicating every class or component.
- The header toggle persists `light`/`dark` in `localStorage` under `ashoka-theme`. First visits follow `prefers-color-scheme`.
- A tiny inline boot script in the root layout applies the stored class before paint, avoiding a light flash on reload.
- Editorial panels that are permanently dark (login, list header, home CTA) use `.ink-panel`, which locally restores the light palette so their light text and translucent borders remain correct in both themes.
- Data tables use explicit `overflow-x-auto` containers and minimum widths; the mobile header adds a full-width search field and a scrollable navigation row.

### Librarian authority

The console is not read-only. From `/librarian` and `/librarian/catalogue` a librarian can:

- Issue, renew and return loans; run hold-expiry and overdue sweeps.
- Look up a member, see unpaid fines and active loans, record a fine payment, and renew that member’s loans from the desk.
- Create a work with editions and copies; edit work-level metadata, authors, subjects and description; withdraw individual copies; archive a work.
- Merge a duplicate work into a primary one. Editions, authors, subjects, list items, wishlist entries and ratings move to the primary; availability is recomputed and the duplicate is archived. Live holds or open loans on the duplicate block the merge.
- View circulation analytics and the audit trail.

### Search

- Weighted `tsvector` (title A, authors B, subjects C), maintained by triggers.
- GIN index for full-text; `pg_trgm` index and a similarity fallback when fewer than three results survive.
- Facets (subject, author, year range, language, availability) are predicates in the same query, not post-filters.
- Sorting: relevance, title, newest, most available.
- Pagination uses a sort-aware cursor from the last result, so each request resumes after that row instead of using `OFFSET`. The interface provides next-page navigation.

---

## Project structure

```
db/
  migrations/001_init.sql        schema, constraints, indexes, triggers
  migrations/002_fine_payments.sql  fine settlement timestamp + partial index
  seed-books.fallback.json       offline catalogue fallback
scripts/
  migrate.ts                     forward-only migration runner
  seed.ts                        Open Library import + synthetic activity
  db-start.sh / db-stop.sh       rootless Podman helpers
src/
  app/                           App Router pages and route handlers
    catalogue/ books/[id]/ lists/ me/ login/ librarian/
    api/auth/[...nextauth]/ api/health/
  actions/                      server actions with uniform ActionResult
  components/                   shared UI (book cover, cards, forms, panels)
  lib/                          db pool, auth, authz matrix, formatting, errors
  server/                       domain services
    catalogue.ts  holds.ts  circulation.ts  lists.ts
    discovery.ts  analytics.ts  profile.ts  librarian.ts  audit.ts
  types/next-auth.d.ts
```

---

## Verification performed in this environment

The following checks were run against the real PostgreSQL instance, not mocks:

- `npm run typecheck` — clean.
- `npm run build` — succeeds; all routes server-rendered on demand.
- Browser walkthrough (Chromium): login, catalogue search, book detail, place/cancel hold, profile, list creation, add/reorder items, invite collaborator, visibility change, private-list 404 for a stranger, viewer access for an invited collaborator.
- Librarian walkthrough: issue, renew, return, wrong-member issue blocked on a reserved copy, correct-member issue fulfilled the hold, catalogue record creation, duplicate ISBN conflict, archive, reports, audit trail.
- Librarian authority walkthrough: edit work metadata, create two test works and merge the duplicate (editions reparented, duplicate archived), record a fine payment, renew a member loan from the desk, and confirm each write in the audit trail.
- Theme walkthrough (Chromium): toggle to dark, reload and confirm persistence, inspect computed colours on home/catalogue/list/login, and confirm no horizontal page overflow at 390 px on public and librarian pages.
- Concurrent last-copy issue: two simultaneous issue calls → exactly one loan, one `COPY_NOT_AVAILABLE`, availability restored after return.
- Expiry sweep: run twice on the same data → first run expires/promotes, second run reports `0 expired, 0 promoted`.
- Availability counter reconciliation after seed: zero drift.

### Known limitations

- **Covers** are external Open Library URLs; they depend on that service being reachable. A deterministic typographic cover is always rendered underneath, so a missing image never breaks layout.
- **Catalogue pagination** uses sort-aware keyset cursors and a next-results link; previous-page navigation is not included.
- **Analytics** precompute daily loan, popularity, and subject totals. Live inventory, overdue, and hold-pressure metrics remain direct queries; refresh the rollups after seeding or on a schedule.
- **Email delivery** uses the SES outbox worker. The SES identity, sandbox recipients and ECS deployment remain environment-specific; see `docs/CLOUD_DEPLOYMENT_PLAN.md`.
- **Cover upload** requires S3-compatible storage, a public/CloudFront base URL, and bucket CORS allowing browser `PUT` from the app origin. On ECS, credentials come from the task role, not static keys.
- **Merging** is intentionally blocked while the duplicate has live holds or open loans; resolve those first so queue and loan history are not silently reassigned.
- **Reservations** last 72 hours. `POST /api/cron/holds` can now run the expiry sweep when called by an external scheduler with `Authorization: Bearer $CRON_SECRET`; the hosting provider still needs to schedule that request.
- **Google OAuth** requires your own credentials; the demo path is fully tested.
- The seed uses a curated list of public works; the API is used for metadata, not for wholesale corpus ingestion.

### Scheduling hold expiry

The app exposes `POST /api/cron/holds`. It uses the same idempotent expiry service as the librarian console and writes its audit entry under an active librarian account. Add a long random `CRON_SECRET` to `.env.local` (and to the deployment host's secret settings), then configure a scheduler to send a POST request to `/api/cron/holds` with `Authorization: Bearer <your-secret>`. The endpoint returns the number of expired holds and promoted readers. Do not put the secret in browser code or commit `.env.local`.

### Sending notification emails

Migration `003_email_outbox.sql` adds a durable email outbox. Hold-ready and overdue notices are inserted in the same database transaction as the in-app notification. Run `npm run email:worker` (locally with `EMAIL_DELIVERY=console`) or deploy the ECS worker with `EMAIL_DELIVERY=ses`. The worker uses `FOR UPDATE SKIP LOCKED`, verifies the SES sender identity, retries failures with exponential backoff and records the SES message id. In the SES sandbox, verify every recipient address; request production access for arbitrary Ashoka addresses. `POST /api/cron/notifications` is an optional HTTP trigger for the same outbox.

### Refreshing analytics rollups

Migration `004_analytics_rollups.sql` creates and initially backfills daily loan totals for the prior 400 days. Schedule `POST /api/cron/analytics` daily with `Authorization: Bearer <CRON_SECRET>` to rebuild the latest week and keep loan, popular-title, and subject-trend reports current. Inventory and hold-pressure figures still come from live tables. `npm run db:reset` runs migrations before seeding, so run the analytics refresh once after a reset to populate the demo rollups.

### Uploading cover images

Librarians can upload JPEG, PNG, or WebP covers (up to 5 MB) from the work editor. Configure `S3_BUCKET`, `S3_REGION` and `S3_PUBLIC_BASE_URL` (the CloudFront domain). On ECS, the task role supplies credentials through the AWS SDK default chain; for local S3-compatible storage, optionally set `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_ENDPOINT` and `S3_FORCE_PATH_STYLE`. Configure bucket CORS to allow `PUT` from the app origin. The app issues a short-lived signed URL, verifies the uploaded bytes and MIME type on the server, records `media_objects`, and updates the work cover.

---

## Demo script (about 8 minutes)

1. **Home** — point out the live counts, subject chips and “In demand” card.
2. **Sign in** as `student@ashoka.edu.in`.
3. **Catalogue** — search `darkness`; open *The Left Hand of Darkness*; show per-edition counts.
4. Open *Things Fall Apart* (all copies out) → **Place hold** → the panel becomes “You are 4th of 4 waiting”; cancel it from the same panel or from **My library**.
5. **My library** — current loans, queue positions, wishlist, history, recommendations with reasons.
6. **Reading lists** — open *Modern Political Thought* (institution course list); show that a viewer cannot edit; open *Books that rewired how I think*; as its owner, open the editor, add a book, reorder, change visibility, invite a collaborator.
7. **Sign out**, sign in as `papaa.morindat_ug2024@ashoka.edu.in` (or type it into the Ashoka-email field), then open **Librarian console** in the top navigation (or go to `/librarian`).
8. **Circulation** — issue `ASH-00002-02` to the student, then return it; show the fine/promotion message.
9. **Catalogue** — add a work, show duplicate-ISBN rejection, archive it.
10. **Reports** — switch periods, show hold pressure and the caution notes.
11. **Audit trail** — show the actions just performed.

---

## Attribution

Catalogue metadata and cover references: [Open Library](https://openlibrary.org/) (Internet Archive). This is a course project and is not an official Ashoka University service. No confidential university data is included.
