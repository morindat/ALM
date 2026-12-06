output "alb_dns_name" {
  description = "Public ALB DNS name. Use this before a custom domain is configured."
  value       = aws_lb.web.dns_name
}

output "public_base_url" {
  description = "URL the app currently advertises (custom site_url or ALB DNS)."
  value       = local.public_base_url
}

output "ecr_repository_url" {
  description = "Push the application image here."
  value       = aws_ecr_repository.app.repository_url
}

output "ecs_cluster_name" {
  value = aws_ecs_cluster.this.name
}

output "web_service_name" {
  value = aws_ecs_service.web.name
}

output "worker_service_name" {
  value = aws_ecs_service.worker.name
}

output "migration_task_definition_arn" {
  description = "Run this one-off task before the first web deployment."
  value       = aws_ecs_task_definition.migrate.arn
}

output "rds_endpoint" {
  value = aws_db_instance.this.endpoint
}

output "ses_identity_arn" {
  value = aws_sesv2_email_identity.this.arn
}

output "ses_dkim_tokens" {
  description = "Publish these as the three DKIM CNAME records when verifying a domain."
  value       = aws_sesv2_email_identity.this.dkim_signing_attributes
}

output "cover_bucket_name" {
  value = aws_s3_bucket.covers.bucket
}

output "cloudfront_domain_name" {
  value = aws_cloudfront_distribution.covers.domain_name
}

output "database_secret_arn" {
  value = aws_secretsmanager_secret.database_url.arn
}

output "auth_secret_arn" {
  value = aws_secretsmanager_secret.auth_secret.arn
}

output "cron_secret_arn" {
  value = aws_secretsmanager_secret.cron_secret.arn
}
