# Cloud deployment and SES plan

This plan follows the A5 target: **Next.js on ECS Fargate behind an ALB, RDS PostgreSQL 16, S3 + CloudFront, SES for email, scheduled workers, GitHub Actions CI/CD.** It is parameterised so we can start in a low-cost demo configuration and grow into the full A5 topology.

## Target architecture

```text
Browser
  │ HTTPS
  ▼
ALB (public subnets, ACM certificate)
  │
  ▼
ECS Fargate web service (private subnets, 0.5 vCPU / 1 GB)
  ├── Next.js standalone server :3000
  ├── /api/health  → ALB health check
  └── task role → SES, S3, Secrets Manager, CloudWatch
        │
        ├── RDS PostgreSQL 16 (private subnets, pg_trgm/citext/btree_gist)
        ├── S3 bucket for covers (private; CloudFront OAC)
        ├── CloudFront distribution for covers
        └── SES (verified domain or verified sender, sandbox or production)

ECS Fargate worker service (same image, different command)
  ├── email outbox delivery
  ├── hold-expiry sweep
  ├── overdue sweep
  └── analytics rollups (later)
```

## Why this shape

- A5 explicitly names ECS Fargate behind ALB, RDS, S3/CloudFront, SES and scheduled jobs.
- One image is the deployable unit; the web service and worker service use the same image with different commands.
- No AWS keys in the image or repository: ECS task roles and Secrets Manager inject credentials.
- RDS stays private; only the ALB is public.
- SES is called by the worker, not inside the request transaction.

## SES email design

### Required SES setup

1. Choose an AWS region (for example `ap-south-1`) and use it consistently for SES, ECS, RDS and S3.
2. Verify a sending identity:
   - production-quality: verify the `ashoka.edu.in` domain and publish the DKIM CNAMEs;
   - quick demo: verify a single sender address you control.
3. If the account is in the **SES sandbox**, verify every recipient address too. Request production access if the demo must email arbitrary Ashoka addresses.
4. Create a configuration set (optional but useful) for bounce/complaint event destinations.
5. Grant the ECS task role `ses:SendEmail` and `ses:SendRawEmail` on the verified identity.

### Application design: transactional outbox

Email must not be sent inside the database transaction that promotes a hold or closes a loan. Use an outbox:

```text
hold/loan transaction
  ├── update holds/copies/loans
  ├── insert notifications row
  └── insert email_outbox row (PENDING)

email worker
  ├── SELECT ... FOR UPDATE SKIP LOCKED
  ├── render subject/text/html
  ├── SES SendEmail
  ├── mark SENT + ses_message_id
  └── on failure: attempts++, next_attempt_at = now() + backoff, last_error
```

This gives retries and preserves the circulation transaction even when SES is unavailable or rate-limited.

### Proposed environment variables

```text
EMAIL_DELIVERY=console|ses|disabled
AWS_REGION=ap-south-1
SES_FROM_EMAIL=library@your-verified-domain
SES_FROM_NAME=Ashoka Library
SES_CONFIGURATION_SET=ashoka-library
EMAIL_WORKER_INTERVAL_MS=15000
EMAIL_WORKER_BATCH_SIZE=25
```

Local development keeps `EMAIL_DELIVERY=console` and logs rendered emails. Production sets `EMAIL_DELIVERY=ses` and uses the ECS task role.

### Why the worker is separate

- ALB request timeouts and Lambda limits are a poor fit for retries.
- A worker can use `SKIP LOCKED` so two tasks never send the same row.
- The same worker can run the hold-expiry and overdue sweeps on a schedule.
- SES throttling or sandbox errors cannot roll back a circulation transaction.

## Container and runtime work

### `next.config.ts`

- Set `output: "standalone"`.
- Keep `poweredByHeader: false`.
- Ensure server actions body limit is intentional.

### Dockerfile

Multi-stage:

1. `deps`: `npm ci`.
2. `builder`: `npm run build`.
3. `runner`: Node 22 Alpine, non-root user, copy `.next/standalone`, `.next/static`, `public`, `db/migrations` and the worker script.
4. `CMD ["node", "server.js"]`; the worker service overrides the command.

### Required runtime settings

- `DATABASE_URL` from Secrets Manager (RDS endpoint, SSL mode as required).
- `AUTH_SECRET` from Secrets Manager.
- `AUTH_URL=https://<public-host>` and `AUTH_TRUST_HOST=true`.
- `NEXT_PUBLIC_SITE_URL=https://<public-host>`.
- Google OAuth callback: `https://<public-host>/api/auth/callback/google`.
- `DEMO_AUTH=false` in production unless intentionally demonstrating the demo login.

## Database work

- RDS PostgreSQL 16 with `citext`, `pg_trgm`, `btree_gist`.
- Run migrations once from a one-off ECS task or a deploy step, never from the web task on every boot.
- Do not run `db:reset` in production.
- Seed only the demo environment, with a separate one-off task.
- Enable automated backups and deletion protection for the demo window.
- For the smallest budget, start with a single-AZ `db.t4g.micro`/`db.t4g.small`; add a replica only if the performance section needs it.

## Infrastructure as code

Recommended layout:

```text
deploy/
  aws/
    main.tf
    network.tf
    ecr.tf
    ecs.tf
    rds.tf
    ses.tf
    s3.tf
    cloudfront.tf
    iam.tf
    secrets.tf
    observability.tf
    variables.tf
    outputs.tf
```

Terraform resources:

- VPC, two public subnets, two private subnets, NAT gateway (or VPC endpoints for cost control).
- ALB, target group, listener, ACM certificate (or HTTP for a quick demo).
- ECR repository.
- ECS cluster, web service, worker service, task definitions, CloudWatch log groups.
- RDS PostgreSQL 16, DB subnet group, security group.
- SES domain/email identity and DKIM records; configuration set.
- S3 bucket, bucket policy, CloudFront distribution with OAC.
- Secrets Manager entries for database and auth secrets.
- IAM task execution role and task role with least privilege.
- CloudWatch alarms for ALB 5xx, ECS CPU/memory, RDS CPU/storage and worker failures.

## CI/CD

GitHub Actions:

1. `npm ci`
2. `npm run typecheck`
3. `npm run lint`
4. `npm run build`
5. Migration check against a temporary PostgreSQL service.
6. Docker build and push to ECR using GitHub OIDC (no long-lived AWS keys).
7. Force new ECS deployment.
8. Run a smoke test against `/api/health` and the login page.

A5 requires a PR to merge only when CI is green and no secrets committed.

## Deployment sequence

1. Create the AWS account/project and choose the region.
2. Apply Terraform for network, ECR, RDS and secrets.
3. Run migrations and seed from a one-off task.
4. Build and push the image.
5. Deploy the web service; confirm `/api/health`.
6. Verify SES identity and send a test email to a verified recipient.
7. Deploy the worker service; confirm outbox rows transition to `SENT`.
8. Add the cloud callback URL to Google OAuth.
9. Configure the custom domain and HTTPS.
10. Run the smoke tests and capture evidence for A5.

## Cost warning

The full A5 topology is not free. ALB, NAT Gateway, RDS and Fargate all bill hourly. For a course demo, use the smallest RDS instance, one NAT gateway or VPC endpoints, one Fargate task per service, and tear down after the demo. SES itself is inexpensive; the infrastructure around it is the cost.

## Decisions needed before implementation

1. AWS region and whether an AWS account with administrator access is available.
2. Whether we deploy the full A5 ECS/ALB topology or a smaller temporary variant.
3. Whether SES is still in sandbox and which sender/recipient addresses can be verified.
4. Whether a custom domain/ACM certificate is available, or the ALB DNS name is acceptable.
5. Whether the teammate has already changed notification/email code; we should merge that before editing the same files.
