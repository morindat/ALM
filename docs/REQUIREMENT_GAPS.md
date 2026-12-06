# Requirement gap analysis

Status legend: **Done** = implemented in the current code; **Partial** = useful implementation but missing a stated behaviour; **Missing** = no implementation yet.

Source of truth: `ProjectResorces/Project4/A4_Main.tex` (FR-01 to FR-26, NFR-01 to NFR-12) and `ProjectResorces/Project4/A5_PY.tex` (component architecture, deployment target, test plan).

## Functional requirements

| ID | Requirement | Status | What exists | What is left |
|---|---|---|---|---|
| FR-01 | Registration and sign-in | Partial | Google OAuth, typed Ashoka-email demo login, server-side account creation, JWT sessions | Login rate limiting / 429 after repeated failures. Argon2id is not relevant while using SSO/demo only; document that explicitly. |
| FR-02 | Profile management | Partial | Profile page shows name, email, department, role, avatar, loans, holds, wishlist, history and lists | No edit form for name, department, contact or avatar. No email-change re-verification flow. |
| FR-03 | Role-based authorisation | Done | Domain-layer checks, `requireLibrarian`, list access matrix, server actions | Add a consolidated authorisation test matrix if CI is added. |
| FR-04 | Catalogue search | Partial | Weighted FTS, trigram fallback, one-character guard, suggestions | 200-character maximum is not enforced with `400`; suggestions are basic. |
| FR-05 | Faceted filtering and sorting | Partial | Facets combine with the text query; sorting exists | `yearFrom > yearTo` is not rejected with `400`; empty-result explanation does not identify the responsible filter. |
| FR-06 | Book detail and availability | Done | Editions, per-copy counts, available count, queue length and member position | None for the demo scope. |
| FR-07 | Create catalogue entry | Partial | ISBN-13 checksum, year bounds, author validation, duplicate ISBN conflict | Conflict response should link directly to the existing record in the UI. |
| FR-08 | Edit, merge, withdraw | Done | Work edit, merge duplicate works, soft copy withdrawal, audit entries | “Versioned” edits currently mean audit before/after, not a separate revision table. Document or add revisions. |
| FR-09 | Issue loan | Done | Copy/member scan, policy due date, limits, dues, reservation checks, conflict reasons | None for the demo scope. |
| FR-10 | Return and fine | Done | Idempotent return, availability/reservation transition, fine recording | Fine payment audit exists; no payment provider. |
| FR-11 | Renewal | Done | Hold/overdue/renewal-limit checks with reasons | None for the demo scope. |
| FR-12 | Place hold | Done | Monotone queue sequence, position, duplicate-hold and available-copy conflicts | None for the demo scope. |
| FR-13 | Cancel hold | Done | Owner cancellation, queue shift, idempotent terminal cancellation | Librarian cancellation is possible in the service layer; UI only exposes member cancellation. |
| FR-14 | Promotion and notification | Done | Promotion, reserved copy, in-app row, transactional email outbox, SES worker with retry/backoff | Verify the real SES identity, sandbox recipients and ECS worker in the target account. |
| FR-15 | Hold expiry | Done | Idempotent 72-hour sweep and promotion | Needs a scheduler in cloud (ECS worker / cron), not only a librarian button. |
| FR-16 | Create and edit list | Done | Personal/course/thematic lists, title validation, course code and term | Verify 500-item cap if it is part of the expected demo. |
| FR-17 | Manage list items | Done | Fractional positions, add/remove/reorder, duplicate handling | None for the demo scope. |
| FR-18 | Collaboration | Partial | Collaborators with viewer/editor permissions, owner controls | Invitations are added directly; there is no pending/accepted invitation lifecycle. |
| FR-19 | List visibility | Done | Private/unlisted/institution/public matrix, shared access function, 404 for private ids | Add tests if CI is introduced. |
| FR-20 | Discover lists | Done | Visibility-filtered discovery and recency ordering | None for the demo scope. |
| FR-21 | Personal profile | Done | Loans, holds, wishlist, history, lists, notifications | Profile editing is FR-02, not this row. |
| FR-22 | Wishlist | Done | Per-member idempotent add/remove, feeds recommendations | None for the demo scope. |
| FR-23 | Recommendations | Partial | Subject/author/popularity scoring, reasons, cold start, diversification | No co-borrow signal or cosine similarity; default k is 8, not 10. Decide whether to implement or label as a simplification. |
| FR-24 | Analytics dashboard | Partial | Daily loan/popular-title/subject rollups plus live inventory, hold pressure and overdue metrics | Scheduled refresh and post-seed refresh are implemented; inventory/hold pressure intentionally remain live. |
| FR-25 | Cover images | Done | Librarian upload UI, signed S3 PUT, server-side MIME/size/signature validation, `media_objects`, CloudFront URL | Verify against the real bucket and CORS/CloudFront setup. |
| FR-26 | Audit trail | Done | Actor/action/target/detail, librarian-only viewer | Add retention/export if required by the report. |

## Non-functional and operational gaps

| Area | Current state | Needed for cloud |
|---|---|---|
| Deployment | Local Next.js + Podman Postgres only | Multi-stage Dockerfile, standalone output, ECS Fargate service, ALB, RDS PostgreSQL 16, health checks |
| Secrets | `.env.local` only | AWS Secrets Manager / SSM parameters, ECS task role, no long-lived AWS keys |
| Email | In-app notification rows only | SES identity, async outbox/queue, retries/backoff, delivery status, sandbox/production decision |
| Object storage | Open Library URLs only | S3 bucket, presigned upload, CloudFront distribution |
| Background jobs | Librarian-triggered sweeps | Scheduled worker for hold expiry, overdue sweep, email delivery and rollups |
| Observability | Console logs | CloudWatch logs, ALB health checks, basic alarms, request IDs |
| CI/CD | None | GitHub Actions: install, typecheck, lint, build, migration check, image build/push, ECS deploy |
| Tests | Manual browser checks | Vitest unit tests, Testcontainers integration tests, Playwright E2E, optional k6 |
| Security | Auth.js JWT, domain restriction | HTTPS, secure cookies, rate limiting, least-privilege IAM, RDS private subnets |
| Backups | Podman volume | RDS automated backups and deletion protection for the demo window |
| Scale | Single local database | ECS autoscaling or fixed task count; RDS connection limits; read replica only if budget allows |

## Recommended priority

### P0 — required for the cloud demo

1. SES email integration with an outbox and retry worker.
2. Production container build and ECS Fargate deployment.
3. RDS PostgreSQL 16 with extensions `citext`, `pg_trgm`, `btree_gist`.
4. Secrets injection and HTTPS callback URLs for Google OAuth.
5. Scheduled hold-expiry and overdue sweeps.
6. Cloud health check and logs.

### P1 — requirement completeness

1. Profile edit (FR-02).
2. Search and year-range validation (FR-04/05).
3. Verify cover upload against the real S3/CloudFront bucket (FR-25).
4. Schedule and verify analytics rollup refresh (FR-24).
5. Collaborator invitation lifecycle (FR-18).
6. Recommendation algorithm alignment or explicit simplification note (FR-23).
7. Rate limiting (FR-01 / NFR-05).

### P2 — quality and evidence

1. CI pipeline and automated tests.
2. k6 load test against the deployed environment.
3. CloudWatch alarms and backup verification.
4. Accessibility pass and keyboard checks.
5. Deployment/runbook documentation.

## Immediate blockers for the teammate

- **SES sandbox:** new SES accounts can only send to verified recipients. Either verify the demo recipients or request production access. The sender identity must also be verified.
- **Network:** ECS tasks need outbound HTTPS to SES; RDS must be in private subnets reachable from the ECS security group.
- **OAuth redirect:** Google OAuth must add the cloud callback URL, e.g. `https://<domain>/api/auth/callback/google`.
- **Auth.js:** production needs a stable `AUTH_SECRET`, `AUTH_URL`/trusted host configuration and the public site URL.
- **Migrations:** schema creation must run once against RDS before the web service starts; do not run `db:reset` in production.
- **Build:** the current `next.config.ts` does not emit standalone output; a container needs that plus static assets copied into the runtime image.
