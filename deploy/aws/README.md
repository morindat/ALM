# AWS deployment

This directory provisions the A5 target: VPC, ALB, ECS Fargate web service, ECS Fargate email/jobs worker, RDS PostgreSQL 16, S3 + CloudFront for covers, SES, Secrets Manager, CloudWatch logs and ECR.

There is no Terraform installed in the local workspace by default. Install Terraform 1.7+ and the AWS CLI before running these steps, or run them from a machine/CI runner that has both.

## What gets created

- VPC with two public and two private subnets, one NAT gateway.
- Application Load Balancer with an HTTP listener, and an optional HTTPS listener when `certificate_arn` is set.
- ECS cluster, web service, worker service, migration task definition and CloudWatch log groups.
- RDS PostgreSQL 16 in private subnets, encrypted storage and one-day backups.
- S3 bucket with private access, OAC and CloudFront distribution.
- SES email identity and configuration set.
- Secrets Manager entries for database URL, Auth.js secret and Google OAuth credentials.
- ECR repository with image scanning and a 10-image lifecycle policy.

## First deployment sequence

```bash
cd deploy/aws
cp terraform.tfvars.example terraform.tfvars
# edit terraform.tfvars

terraform init
terraform fmt -recursive
terraform validate
terraform plan -out=tfplan
terraform apply tfplan
```

Build and push the image:

```bash
aws ecr get-login-password --region ap-south-1 \
  | podman login --username AWS --password-stdin "$(terraform output -raw ecr_repository_url | cut -d/ -f1)"

IMAGE_URI="$(terraform output -raw ecr_repository_url):latest"
podman build -t "$IMAGE_URI" ../..
podman push "$IMAGE_URI"
```

Run migrations once (replace the subnet and security-group ids with the Terraform outputs/state values):

```bash
aws ecs run-task \
  --cluster "$(terraform output -raw ecs_cluster_name)" \
  --task-definition "$(terraform output -raw migration_task_definition_arn)" \
  --launch-type FARGATE \
  --network-configuration 'awsvpcConfiguration={subnets=[subnet-REPLACE,subnet-REPLACE],securityGroups=[sg-REPLACE],assignPublicIp=DISABLED}'
```

Then force a new web deployment:

```bash
aws ecs update-service \
  --cluster "$(terraform output -raw ecs_cluster_name)" \
  --service "$(terraform output -raw web_service_name)" \
  --force-new-deployment
```

Health check:

```bash
curl "http://$(terraform output -raw alb_dns_name)/api/health"
```

## SES checklist

1. Verify `ses_from_email`, or set `ses_domain` and publish the DKIM CNAMEs printed by `terraform output ses_dkim_tokens`.
2. If the account is in the SES sandbox, verify every recipient address used in the demo.
3. Request production access if the app must email arbitrary Ashoka addresses.
4. Confirm the sender is in the same region as `aws_region`.
5. Check the worker logs for `template=hold.ready` and `status=SENT`.

The worker uses the ECS task role; no AWS access keys belong in the image or repository.

## Secrets and OAuth

- `DATABASE_URL` and `AUTH_SECRET` are generated and stored in Secrets Manager.
- Google OAuth values are read from Secrets Manager as well. Add the cloud callback URL to the Google OAuth client:
  `https://<public-host>/api/auth/callback/google`.
- Set `site_url` to the public HTTPS URL once the certificate/domain is ready.
- `DEMO_AUTH` defaults to false in the Terraform example.

## Cost control

For a class demo:

- one web task and one worker task;
- `db.t4g.micro`;
- one NAT gateway;
- `PriceClass_100` CloudFront;
- delete the stack after collecting evidence unless the course requires a persistent deployment.

ALB, NAT Gateway, RDS and Fargate are the main hourly costs. SES itself is inexpensive.

## Known constraints

- RDS `db.t4g.micro` is a demo size; production sizing and a read replica are not included.
- The migration task must be run manually before the first deployment. A full GitHub Actions release pipeline is a separate follow-up.
- The worker currently handles the email outbox. Adding hold-expiry/overdue schedules to the same worker is the next step.
- The S3/CloudFront resources are ready for cover upload, but the upload UI/API is still to be implemented (FR-25).

## Cover uploads and scheduled jobs

- The ECS task role already has `s3:GetObject`, `s3:PutObject`, `s3:DeleteObject` and `s3:ListBucket` on the cover bucket.
- `S3_BUCKET`, `S3_REGION` and `S3_PUBLIC_BASE_URL` are injected into the web task. `S3_PUBLIC_BASE_URL` is the CloudFront distribution.
- The cover route uses `@aws-sdk/client-s3` and the task role; no static AWS keys are required.
- `CRON_SECRET` is generated in Secrets Manager and injected into the web/worker tasks. External schedulers call:
  - `POST /api/cron/holds` hourly
  - `POST /api/cron/analytics` daily
  - `POST /api/cron/notifications` optionally, if you prefer HTTP-triggered email batches instead of the long-running worker
  with `Authorization: Bearer <CRON_SECRET>`.
- The ECS worker runs the email outbox continuously. The cron endpoints are idempotent and safe to retry.
